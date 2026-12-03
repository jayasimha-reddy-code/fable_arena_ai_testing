'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { DiffReport, MutationGenerateResponse, StartRunRequest } from '@/lib/api-types';
import { compareRuns, generateMutations, probeStream, startRun, streamUrl } from '@/lib/api';
import {
  p5Chip,
  p6Chip,
  p7Chip,
  p8Chip,
  type IntegrityChip,
  type P6Input,
  type P8Input,
} from '@/lib/chips';
import {
  FableApiError,
  HASH_MISMATCH_MESSAGE,
  invariantBreachMessage,
  runFailedMessage,
  streamGapMessage,
  streamNotFoundMessage,
} from '@/lib/errors';
import type { RunFinished, RunStarted, TraceEvent } from '@/lib/events';
import { isListedTransition } from '@/lib/fsm';
import { entriesFromStart, readHistory, recordRuns, updateRun, type RunHistoryEntry } from '@/lib/history';
import {
  acceptsMutationResponse,
  computeTraceHash,
  evaluateP5,
  hashAvailable,
  mutationConfigsEqual,
  p6RecoveryRequests,
  summarizeApplied,
  type SeqGap,
} from '@/lib/integrity';
import {
  deriveLifecycle,
  pillTone,
  statusCopy,
  type Lifecycle,
  type PillTone,
  type StreamPhase,
} from '@/lib/lifecycle';
import {
  DEFAULT_SPEED,
  STEP_MS,
  buildSteps,
  clampStep,
  firstStepOfScenario,
  nextScenarioStart,
  onStepElapsed,
  previousScenarioStart,
  revealedSeqs,
  staggerDelay,
  type PlayStep,
  type Speed,
} from '@/lib/playhead';
import { RunStream } from '@/lib/stream';
import { selectStrain, type AgentVariant, type ScenarioStrain } from '@/lib/strain';
import { usePrefersReducedMotion } from './useMediaQuery';
import { useRunHistory } from './useRunHistory';

/* ------------------------------------------------------------------ buffers (immutable) */

export type HashState = 'pending' | 'ok' | 'mismatch' | 'unavailable';

export interface StreamState {
  runId: string;
  variant: AgentVariant | null;
  /** Append-only. Every update replaces the array; nothing is ever mutated. */
  events: readonly TraceEvent[];
  phase: StreamPhase;
  attempt: number;
  resumeSeq: number;
  finished: RunFinished | null;
  gap: SeqGap | null;
  hash: HashState;
}

type StreamsAction =
  | { type: 'reset'; runIds: readonly string[] }
  | { type: 'append'; batches: Readonly<Record<string, readonly TraceEvent[]>> }
  | { type: 'phase'; runId: string; phase: StreamPhase; attempt?: number; resumeSeq?: number }
  | { type: 'gap'; runId: string; gap: SeqGap }
  | { type: 'hash'; runId: string; hash: HashState };

const freshStream = (runId: string): StreamState => ({
  runId,
  variant: null,
  events: [],
  phase: 'connecting',
  attempt: 0,
  resumeSeq: 0,
  finished: null,
  gap: null,
  hash: 'pending',
});

export function streamsReducer(state: readonly StreamState[], action: StreamsAction): StreamState[] {
  const map = (runId: string, fn: (s: StreamState) => StreamState) =>
    state.map((s) => (s.runId === runId ? fn(s) : s));
  switch (action.type) {
    case 'reset':
      return action.runIds.map(freshStream);
    case 'append':
      return state.map((s) => {
        const batch = action.batches[s.runId];
        if (!batch || batch.length === 0) return s;
        const events = [...s.events, ...batch];
        const first = events[0];
        const last = batch[batch.length - 1]!;
        const finished = batch.find((e): e is RunFinished => e.type === 'run.finished') ?? s.finished;
        return {
          ...s,
          events,
          variant: first?.type === 'run.started' ? first.agent_variant : s.variant,
          finished,
          phase: finished ? 'finished' : 'receiving',
          attempt: 0,
          resumeSeq: last.seq,
        };
      });
    case 'phase':
      return map(action.runId, (s) =>
        s.phase === 'finished'
          ? s
          : {
              ...s,
              phase: action.phase,
              attempt: action.attempt ?? s.attempt,
              resumeSeq: action.resumeSeq ?? s.resumeSeq,
            },
      );
    case 'gap':
      return map(action.runId, (s) => ({ ...s, gap: action.gap }));
    case 'hash':
      return map(action.runId, (s) => ({ ...s, hash: action.hash }));
  }
}

/* ------------------------------------------------------------------ playhead */

interface PlayheadState {
  step: number;
  /** Events of the current step already revealed. `Infinity` means all of them. */
  reveal: number;
  playing: boolean;
  speed: Speed;
  /** Stay on the last buffered step as it grows (reduced motion default, and End while receiving). */
  followEnd: boolean;
}

export interface Notice {
  id: string;
  tone: 'warn' | 'fail';
  message: string;
}

export interface UseFableArenaOptions {
  runId: string;
  pairId: string | null;
  /** From the URL. When present the playhead opens paused on this step. */
  initialStep: number | null;
  /** From the URL s. With no step, the playhead starts at this scenario's first step once it exists. */
  initialScenario?: string | null;
  initialSpeed: Speed;
}

export type VerifyState =
  | { status: 'idle' }
  | { status: 'starting' }
  | { status: 'running'; runIds: string[] }
  | { status: 'error'; message: string };

const FLUSH_MS = 16;
const COMPARE_RETRY_MS = 500;
const COMPARE_RETRY_MAX = 6;

/**
 * The arena engine: one `EventSource` per run, immutable per-run buffers, the browser's P5-P8
 * checks, and the shared (scenario, turn) playhead. Components never see EventSource; they read
 * `state` and call `actions`.
 */
export function useFableArena({ runId, pairId, initialStep, initialSpeed, initialScenario = null }: UseFableArenaOptions) {
  const reducedMotion = usePrefersReducedMotion();
  const history = useRunHistory();
  const runIds = useMemo(() => (pairId ? [runId, pairId] : [runId]), [runId, pairId]);

  const [streams, dispatch] = useReducer(streamsReducer, runIds, (ids) => ids.map(freshStream));
  const streamRefs = useRef(new Map<string, RunStream>());
  const pending = useRef(new Map<string, TraceEvent[]>());
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ---- streams: one EventSource per run, batched into one immutable append per tick ---- */
  useEffect(() => {
    dispatch({ type: 'reset', runIds });
    const map = streamRefs.current;
    const queue = pending.current;

    const flush = () => {
      flushTimer.current = null;
      if (queue.size === 0) return;
      const batches = Object.fromEntries(queue);
      queue.clear();
      dispatch({ type: 'append', batches });
    };
    const schedule = () => {
      flushTimer.current ??= setTimeout(flush, FLUSH_MS);
    };

    for (const id of runIds) {
      const stream = new RunStream(streamUrl(id), {
        onEvent: (event) => {
          queue.set(id, [...(queue.get(id) ?? []), event]);
          schedule();
        },
        onReconnecting: (attempt, resumeSeq) => {
          flush();
          dispatch({ type: 'phase', runId: id, phase: 'reconnecting', attempt, resumeSeq });
        },
        onDisconnected: () => {
          flush();
          dispatch({ type: 'phase', runId: id, phase: 'disconnected' });
        },
        onUnknownRun: () => dispatch({ type: 'phase', runId: id, phase: 'unknown_run' }),
        onGap: (gap) => dispatch({ type: 'gap', runId: id, gap }),
        onClosedEarly: async () => ((await probeStream(id)) ?.code === 'run_not_found' ? 'unknown_run' : 'down'),
      });
      map.set(id, stream);
      stream.start();
    }
    return () => {
      if (flushTimer.current) clearTimeout(flushTimer.current);
      flushTimer.current = null;
      queue.clear();
      for (const stream of map.values()) stream.close();
      map.clear();
    };
  }, [runIds]);

  /* ---- steps and playhead ---- */
  const steps = useMemo(
    () => buildSteps(streams.map((s) => ({ runId: s.runId, events: s.events }))),
    [streams],
  );
  const stepsRef = useRef<readonly PlayStep[]>(steps);
  const waiting = useRef(false);
  useEffect(() => {
    stepsRef.current = steps;
  }, [steps]);

  const [playhead, setPlayhead] = useState<PlayheadState>(() => ({
    step: initialStep ?? 0,
    reveal: initialStep === null ? 0 : Infinity,
    playing: initialStep === null,
    speed: initialSpeed,
    followEnd: false,
  }));

  // `?s=S04` with no `step`: start at that scenario once its first step has arrived.
  // Read once: the URL sync rewrites `s` as the playhead moves, so the live prop is not the request.
  const wantedScenario = useRef(initialStep === null ? initialScenario : null);
  useEffect(() => {
    const wanted = wantedScenario.current;
    if (wanted === null) return;
    const step = firstStepOfScenario(steps, wanted);
    if (step === null) return;
    wantedScenario.current = null;
    setPlayhead((p) => ({ ...p, step, reveal: p.playing ? 0 : Infinity }));
  }, [steps]);

  // Under prefers-reduced-motion the playhead opens at End with every state shown.
  useEffect(() => {
    if (reducedMotion && initialStep === null) {
      setPlayhead((p) => ({ ...p, playing: false, followEnd: true, reveal: Infinity }));
    }
  }, [reducedMotion, initialStep]);

  const stepCount = steps.length;
  const stepIndex = clampStep(playhead.step, steps);
  const lastIndex = Math.max(0, stepCount - 1);

  useEffect(() => {
    if (!playhead.followEnd || stepCount === 0) return;
    setPlayhead((p) =>
      p.step === lastIndex && p.reveal === Infinity ? p : { ...p, step: lastIndex, reveal: Infinity },
    );
  }, [playhead.followEnd, stepCount, lastIndex]);

  const summaries = useMemo(
    () => streams.map((s) => ({ phase: s.phase, status: s.finished?.status ?? null })),
    [streams],
  );
  const receiving = streams.some(
    (s) => s.phase === 'connecting' || s.phase === 'receiving' || s.phase === 'reconnecting',
  );

  // The clock: reveal a step's events with a small stagger, then move on after the step time.
  useEffect(() => {
    if (!playhead.playing || stepCount === 0) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const { speed, step } = playhead;
    const current = clampStep(step, stepsRef.current);
    const total = stepsRef.current[current]?.order.length ?? 0;
    const delay = reducedMotion ? 0 : staggerDelay(speed, total);

    if (playhead.reveal < total) {
      if (delay === 0) {
        setPlayhead((p) => ({ ...p, reveal: Infinity }));
      } else {
        for (let k = Math.max(0, playhead.reveal) + 1; k <= total; k += 1) {
          timers.push(
            setTimeout(
              () => setPlayhead((p) => (p.step === step ? { ...p, reveal: Math.max(p.reveal, k) } : p)),
              delay * (k - Math.max(0, playhead.reveal)),
            ),
          );
        }
      }
    }

    const wait = waiting.current && current < stepCount - 1 ? 0 : STEP_MS[speed];
    timers.push(
      setTimeout(() => {
        const outcome = onStepElapsed({
          step: current,
          reveal: playhead.reveal,
          playing: true,
          speed,
          stepCount,
          receiving,
        });
        if (outcome.kind === 'advance') {
          waiting.current = false;
          const nextTotal = stepsRef.current[outcome.step]?.order.length ?? 0;
          const nextDelay = reducedMotion ? 0 : staggerDelay(speed, nextTotal);
          setPlayhead((p) => ({ ...p, step: outcome.step, reveal: nextDelay === 0 ? Infinity : 0 }));
        } else if (outcome.kind === 'wait') {
          waiting.current = true;
        } else {
          waiting.current = false;
          setPlayhead((p) => ({ ...p, playing: false, reveal: Infinity }));
        }
      }, wait),
    );
    return () => timers.forEach(clearTimeout);
    // `reveal` is read from the closure on purpose: it only matters when the step changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playhead.playing, playhead.step, playhead.speed, stepCount, receiving, reducedMotion]);

  const revealed = useMemo(
    () => revealedSeqs(steps, stepIndex, playhead.reveal),
    [steps, stepIndex, playhead.reveal],
  );

  const lastStep = steps[lastIndex];
  const allFinished = streams.length > 0 && streams.every((s) => s.phase === 'finished');
  const atEnd =
    allFinished && stepCount > 0 && stepIndex === lastIndex && playhead.reveal >= (lastStep?.order.length ?? 0);
  const lifecycle: Lifecycle = deriveLifecycle(summaries, atEnd);
  const atBufferEdge = playhead.playing && receiving && stepIndex === lastIndex && stepCount > 0;
  const totalEvents = streams.reduce((n, s) => n + s.events.length, 0);
  const resumeSeq = Math.max(0, ...streams.filter((s) => s.phase === 'reconnecting').map((s) => s.resumeSeq));
  const statusText = statusCopy(lifecycle, {
    streams: streams.length,
    events: totalEvents,
    speed: playhead.speed,
    playing: playhead.playing,
    resumeSeq,
  });
  const tone: PillTone = pillTone(lifecycle);

  const runStarted = useMemo(() => {
    for (const s of streams) {
      const first = s.events[0];
      if (first?.type === 'run.started') return first as RunStarted;
    }
    return null;
  }, [streams]);
  const scenarioIds = runStarted?.scenario_ids ?? [];
  const focusedScenarioId = steps[stepIndex]?.scenarioId ?? scenarioIds[0] ?? null;

  /* ---- P7: client-side SHA-256 of the control graph against run.finished.trace_hash ---- */
  const hashing = useRef(new Set<string>());
  useEffect(() => {
    for (const s of streams) {
      if (!s.finished || s.hash !== 'pending' || hashing.current.has(s.runId)) continue;
      const recorded = s.finished.trace_hash;
      if (!hashAvailable()) {
        dispatch({ type: 'hash', runId: s.runId, hash: 'unavailable' });
        continue;
      }
      hashing.current.add(s.runId);
      void computeTraceHash(s.events).then((digest) => {
        dispatch({ type: 'hash', runId: s.runId, hash: digest === recorded ? 'ok' : 'mismatch' });
      });
    }
  }, [streams]);

  /* ---- history: remember each finished run's hash so replays can be compared (P5) ---- */
  useEffect(() => {
    for (const s of streams) {
      const first = s.events[0];
      if (!s.finished || first?.type !== 'run.started') continue;
      updateRun(s.runId, {
        trace_hash: s.finished.trace_hash,
        aggregate: s.finished.aggregate,
        scenario_ids: first.scenario_ids,
      });
    }
  }, [streams]);

  const p5Chips = useMemo(() => {
    const runs = streams.map((s) => {
      const first = s.events[0];
      const stored = history.find((e) => e.run_id === s.runId);
      const entry: RunHistoryEntry | undefined =
        stored ?? (first?.type === 'run.started' ? entryFromStarted(first, s.runId) : undefined);
      return {
        label: s.variant ?? s.runId,
        result: evaluateP5(entry, s.finished?.trace_hash ?? null, history),
      };
    });
    return p5Chip({ runs });
  }, [streams, history]);

  /* ---- P6: stored MutationGenerateResponse, or an exact-match recovery from the API ---- */
  const [p6, setP6] = useState<P6Input>({ state: 'pending' });
  const mutation = runStarted?.mutation ?? null;
  const mutationKey = runStarted ? JSON.stringify([mutation, runStarted.scenario_ids]) : null;
  useEffect(() => {
    if (!runStarted) return;
    if (runStarted.mutation === null) {
      setP6({ state: 'none' });
      return;
    }
    const config = runStarted.mutation;
    const stored = readHistory().find(
      (e) =>
        runIds.includes(e.run_id) &&
        e.generate_response !== undefined &&
        acceptsMutationResponse(config, e.generate_response),
    )?.generate_response;
    if (stored) {
      setP6({ state: 'applied', summary: summarizeApplied(stored.applied), response: stored });
      return;
    }
    const controller = new AbortController();
    void (async () => {
      const candidates = p6RecoveryRequests(config, runStarted.scenario_ids);
      if (candidates.length === 0) {
        setP6({ state: 'unknown', reason: 'This mutation config could not have come from the generator.' });
        return;
      }
      try {
        for (const request of candidates) {
          const response: MutationGenerateResponse = await generateMutations(request, controller.signal);
          if (mutationConfigsEqual(config, response.config)) {
            for (const id of runIds) updateRun(id, { generate_response: response });
            setP6({ state: 'applied', summary: summarizeApplied(response.applied), response });
            return;
          }
        }
        setP6({
          state: 'unknown',
          reason: 'No stored preview, and the generator did not reproduce this config exactly (it may be hand-edited).',
        });
      } catch (error) {
        if (!controller.signal.aborted) {
          setP6({ state: 'unknown', reason: error instanceof FableApiError ? error.message : String(error) });
        }
      }
    })();
    return () => controller.abort();
    // `mutationKey` captures the config and scenario list this effect reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mutationKey, runIds]);

  /* ---- P8: /compare attribution, retried on every run.finished while the server says 409 ---- */
  const [p8, setP8] = useState<P8Input>({ state: 'waiting' });
  const [report, setReport] = useState<DiffReport | null>(null);
  const finishedCount = streams.filter((s) => s.finished).length;
  const failedRun = streams.some((s) => s.finished?.status === 'failed');
  const baselineId = streams.find((s) => s.variant === 'baseline')?.runId ?? null;
  const hardenedId = streams.find((s) => s.variant === 'hardened')?.runId ?? null;
  const [retryTick, setRetryTick] = useState(0);
  const retriesLeft = useRef(COMPARE_RETRY_MAX);
  useEffect(() => {
    if (runIds.length < 2) {
      setP8({ state: 'na', reason: 'A single-variant run has nothing to diff.' });
      return;
    }
    if (failedRun) {
      setP8({ state: 'na', reason: 'A run failed, so the two runs cannot be diffed.' });
      return;
    }
    if (finishedCount < 2 || !baselineId || !hardenedId) {
      setP8({ state: 'waiting' });
      return;
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    compareRuns(baselineId, hardenedId, controller.signal).then(
      (diff) => {
        setReport(diff);
        setP8({ state: 'report', report: diff });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const err = error instanceof FableApiError ? error : new FableApiError('unexpected', String(error));
        setP8({ state: 'error', error: err });
        if (err.code === 'not_completed' && retriesLeft.current > 0) {
          retriesLeft.current -= 1;
          timer = setTimeout(() => setRetryTick((n) => n + 1), COMPARE_RETRY_MS);
        }
      },
    );
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [runIds.length, failedRun, finishedCount, baselineId, hardenedId, retryTick]);

  const chips: IntegrityChip[] = useMemo(
    () => [
      p5Chips,
      p6Chip(p6),
      p7Chip(
        streams.map((s) => ({
          label: s.variant ?? s.runId,
          events: s.events.length,
          finished: s.finished !== null,
          resuming: s.phase === 'reconnecting' ? s.resumeSeq : null,
          gap: s.gap,
          hash: s.hash,
        })),
      ),
      p8Chip(p8),
    ],
    [p5Chips, p6, streams, p8],
  );

  /* ---- notices from the error catalog ---- */
  const notices = useMemo(() => {
    const out: Notice[] = [];
    for (const s of streams) {
      if (s.phase === 'unknown_run') {
        out.push({ id: `unknown:${s.runId}`, tone: 'fail', message: streamNotFoundMessage(s.runId) });
      }
      if (s.finished?.status === 'failed') {
        out.push({ id: `failed:${s.runId}`, tone: 'fail', message: runFailedMessage(s.finished.error) });
      }
      if (s.gap) {
        out.push({ id: `gap:${s.runId}`, tone: 'warn', message: streamGapMessage(s.gap.from, s.gap.to) });
      }
      if (s.hash === 'mismatch') {
        out.push({ id: `hash:${s.runId}`, tone: 'fail', message: HASH_MISMATCH_MESSAGE });
      }
      for (const e of s.events) {
        if (e.type === 'scenario.finished' && e.outcome === 'invariant_breach' && e.scenario_id) {
          out.push({
            id: `breach:${s.runId}:${e.scenario_id}`,
            tone: 'fail',
            message: invariantBreachMessage(e.scenario_id),
          });
        }
      }
    }
    return out;
  }, [streams]);

  /** A transition the exported topology doesn't list means the type export is stale. */
  const unlistedTransitions = useMemo(
    () =>
      streams.flatMap((s) =>
        s.events.filter(
          (e) => e.type === 'state.transition' && !isListedTransition(e.from_state, e.to_state),
        ),
      ).length,
    [streams],
  );

  const strain: ScenarioStrain[] = useMemo(
    () => selectStrain(streams, revealed, scenarioIds),
    [streams, revealed, scenarioIds],
  );

  /* ---- verify replay: new runs with identical parameters, compared when they finish ---- */
  const [verify, setVerify] = useState<VerifyState>({ status: 'idle' });
  const watchers = useRef<RunStream[]>([]);
  useEffect(() => {
    const open = watchers.current;
    return () => {
      for (const w of open) w.close();
      open.length = 0;
    };
  }, []);

  const rerunRequest = useCallback((): StartRunRequest | null => {
    if (!runStarted) return null;
    return {
      seed: runStarted.seed,
      agent: runIds.length > 1 ? 'paired' : runStarted.agent_variant,
      mode: runStarted.mode,
      scenario_ids: runStarted.scenario_ids,
      mutation: runStarted.mutation,
      chaos_rate: runStarted.chaos_rate,
    };
  }, [runStarted, runIds.length]);

  const verifyReplay = useCallback(async () => {
    const request = rerunRequest();
    if (!request) return;
    setVerify({ status: 'starting' });
    try {
      const response = await startRun(request);
      recordRuns(entriesFromStart(request, response));
      const ids = response.runs.map((r) => r.run_id);
      setVerify({ status: 'running', runIds: ids });
      let remaining = ids.length;
      for (const run of response.runs) {
        const watcher = new RunStream(streamUrl(run.run_id), {
          onEvent: () => undefined,
          onFinished: (finished) => {
            updateRun(run.run_id, { trace_hash: finished.trace_hash, aggregate: finished.aggregate });
            remaining -= 1;
            if (remaining === 0) setVerify({ status: 'idle' });
          },
        });
        watchers.current.push(watcher);
        watcher.start();
      }
    } catch (error) {
      setVerify({
        status: 'error',
        message: error instanceof FableApiError ? error.message : String(error),
      });
    }
  }, [rerunRequest]);

  const receivingRef = useRef(receiving);
  useEffect(() => {
    receivingRef.current = receiving;
  }, [receiving]);

  /* ---- actions ---- */
  const actions = useMemo(
    () => ({
      play: () =>
        setPlayhead((p) => {
          waiting.current = false;
          const atLast = clampStep(p.step, stepsRef.current) === stepsRef.current.length - 1;
          return {
            ...p,
            playing: true,
            followEnd: false,
            step: atLast && !receivingRef.current ? 0 : p.step,
            reveal: atLast && !receivingRef.current ? 0 : p.reveal,
          };
        }),
      pause: () => setPlayhead((p) => ({ ...p, playing: false })),
      toggle: () =>
        setPlayhead((p) => {
          if (p.playing) return { ...p, playing: false };
          waiting.current = false;
          const atLast = clampStep(p.step, stepsRef.current) === stepsRef.current.length - 1;
          const restart = atLast && !receivingRef.current;
          return {
            ...p,
            playing: true,
            followEnd: false,
            step: restart ? 0 : p.step,
            reveal: restart ? 0 : p.reveal,
          };
        }),
      seek: (step: number) =>
        setPlayhead((p) => ({
          ...p,
          step: clampStep(step, stepsRef.current),
          reveal: Infinity,
          followEnd: false,
        })),
      stepBy: (delta: number) =>
        setPlayhead((p) => ({
          ...p,
          step: clampStep(clampStep(p.step, stepsRef.current) + delta, stepsRef.current),
          reveal: Infinity,
          playing: false,
          followEnd: false,
        })),
      seekHome: () => setPlayhead((p) => ({ ...p, step: 0, reveal: Infinity, followEnd: false })),
      seekEnd: () =>
        setPlayhead((p) => ({
          ...p,
          step: Math.max(0, stepsRef.current.length - 1),
          reveal: Infinity,
          playing: false,
          followEnd: receivingRef.current,
        })),
      setSpeed: (speed: Speed) => setPlayhead((p) => ({ ...p, speed })),
      selectScenario: (scenarioId: string) =>
        setPlayhead((p) => {
          const step = firstStepOfScenario(stepsRef.current, scenarioId);
          return step === null ? p : { ...p, step, reveal: Infinity, followEnd: false };
        }),
      previousScenario: () =>
        setPlayhead((p) => ({
          ...p,
          step: previousScenarioStart(stepsRef.current, clampStep(p.step, stepsRef.current)),
          reveal: Infinity,
          followEnd: false,
        })),
      nextScenario: () =>
        setPlayhead((p) => ({
          ...p,
          step: nextScenarioStart(stepsRef.current, clampStep(p.step, stepsRef.current)),
          reveal: Infinity,
          followEnd: false,
        })),
      retry: () => {
        for (const [id, stream] of streamRefs.current) {
          dispatch({ type: 'phase', runId: id, phase: 'connecting', attempt: 0 });
          stream.retry();
        }
      },
      verifyReplay,
      rerunRequest,
    }),
    [verifyReplay, rerunRequest],
  );

  const variantRunIds = {
    baseline: streams.find((s) => s.variant === 'baseline')?.runId ?? null,
    hardened: streams.find((s) => s.variant === 'hardened')?.runId ?? null,
  };

  return {
    state: {
      runIds,
      streams,
      paired: runIds.length > 1,
      variantRunIds,
      runStarted,
      scenarioIds,
      focusedScenarioId,
      steps,
      stepIndex,
      reveal: playhead.reveal,
      revealed,
      playing: playhead.playing,
      speed: playhead.speed,
      atBufferEdge,
      atEnd,
      lifecycle,
      statusText,
      tone,
      totalEvents,
      chips,
      notices,
      strain,
      report,
      unlistedTransitions,
      verify,
      canDiff: allFinished && !failedRun && runIds.length > 1,
      reducedMotion,
    },
    actions,
    meta: { defaultSpeed: DEFAULT_SPEED },
  };
}

export type FableArena = ReturnType<typeof useFableArena>;

/** A run opened by URL on a device that never launched it: derive its history row, unsaved. */
function entryFromStarted(started: RunStarted, runId: string): RunHistoryEntry {
  return {
    run_id: runId,
    paired_run_id: null,
    variant: started.agent_variant,
    seed: started.seed,
    mode: started.mode,
    chaos_rate: started.chaos_rate,
    scenario_ids: started.scenario_ids,
    mutation: started.mutation,
    launched_at: '',
  };
}
