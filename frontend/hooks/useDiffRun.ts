'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { DiffReport, MutationGenerateResponse } from '@/lib/api-types';
import { compareRuns, generateMutations, probeStream, streamUrl } from '@/lib/api';
import type { RunFinished, RunStarted, TraceEvent } from '@/lib/events';
import { FableApiError, compareNotFoundMessage } from '@/lib/errors';
import { acceptsMutationResponse, mutationConfigsEqual, p6RecoveryRequests } from '@/lib/integrity';
import { readHistory, updateRun } from '@/lib/history';
import type { StreamInput } from '@/lib/map-model';
import { RunStream } from '@/lib/stream';

export interface DiffStream extends StreamInput {
  finished: RunFinished | null;
  /** The stream could not be read: unknown run, or the API is down. */
  failed: string | null;
}

export type CompareState =
  | { status: 'loading' }
  | { status: 'waiting' }
  | { status: 'ready'; report: DiffReport }
  | { status: 'error'; error: FableApiError };

export type MutationSource =
  | { state: 'pending' }
  | { state: 'none' }
  | { state: 'unknown' }
  | { state: 'applied'; response: MutationGenerateResponse };

const FLUSH_MS = 60;
const RETRY_MS = 1500;
const RETRY_MAX = 40;

const emptyStream = (runId: string): DiffStream => ({ runId, variant: null, events: [], finished: null, failed: null });

/**
 * Everything the Diff Theater reads for one run pair: both streams (a completed run backfills in
 * full, which is where the per-dimension means come from), `GET /api/runs/{id}/compare`, and the
 * applied flags of the run's mutation. `compare` retries on each `run.finished` while the server
 * answers 409 "not completed".
 */
export function useDiffRun(baseId: string | null, hardId: string | null) {
  const ids = useMemo(() => (baseId && hardId ? [baseId, hardId] : []), [baseId, hardId]);
  const [streams, setStreams] = useState<DiffStream[]>(() => ids.map(emptyStream));
  const [compare, setCompare] = useState<CompareState>({ status: 'loading' });
  const [mutation, setMutation] = useState<MutationSource>({ state: 'pending' });
  const [tick, setTick] = useState(0);
  const pending = useRef(new Map<string, TraceEvent[]>());

  /* ---- streams ---- */
  useEffect(() => {
    setStreams(ids.map(emptyStream));
    setCompare({ status: 'loading' });
    setMutation({ state: 'pending' });
    if (ids.length === 0) return;
    const queue = pending.current;
    queue.clear();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      if (queue.size === 0) return;
      const batches = new Map(queue);
      queue.clear();
      setStreams((current) =>
        current.map((stream) => {
          const batch = batches.get(stream.runId);
          if (!batch) return stream;
          const first = batch[0];
          return {
            ...stream,
            variant: stream.variant ?? (first?.type === 'run.started' ? first.agent_variant : null),
            events: [...stream.events, ...batch],
          };
        }),
      );
    };
    const sources = ids.map((id) => {
      const source = new RunStream(streamUrl(id), {
        onEvent: (event) => {
          queue.set(id, [...(queue.get(id) ?? []), event]);
          timer ??= setTimeout(flush, FLUSH_MS);
        },
        onFinished: (finished) => {
          flush();
          setStreams((current) => current.map((s) => (s.runId === id ? { ...s, finished } : s)));
        },
        onUnknownRun: () =>
          setStreams((current) => current.map((s) => (s.runId === id ? { ...s, failed: compareNotFoundMessage(id) } : s))),
        onDisconnected: () =>
          setStreams((current) => current.map((s) => (s.runId === id ? { ...s, failed: 'The stream disconnected.' } : s))),
        onClosedEarly: async () => ((await probeStream(id))?.code === 'run_not_found' ? 'unknown_run' : 'down'),
      });
      source.start();
      return source;
    });
    return () => {
      if (timer) clearTimeout(timer);
      queue.clear();
      for (const source of sources) source.close();
    };
  }, [ids]);

  /* ---- compare ---- */
  const finishedCount = streams.filter((s) => s.finished).length;
  const retries = useRef(0);
  useEffect(() => {
    retries.current = 0;
  }, [ids]);
  useEffect(() => {
    if (!baseId || !hardId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    compareRuns(baseId, hardId, controller.signal).then(
      (report) => setCompare({ status: 'ready', report }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof FableApiError && error.code === 'not_completed') {
          setCompare({ status: 'waiting' });
          if (retries.current < RETRY_MAX) {
            retries.current += 1;
            timer = setTimeout(() => setTick((n) => n + 1), RETRY_MS);
          }
          return;
        }
        setCompare({ status: 'error', error: error instanceof FableApiError ? error : new FableApiError('unexpected', String(error)) });
      },
    );
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
    // `finishedCount` and `tick` re-run the request on every run.finished and on the retry timer.
  }, [baseId, hardId, finishedCount, tick]);

  /* ---- the run's mutation: stored response, or an exact-match re-derivation ---- */
  const runStarted: RunStarted | null = useMemo(() => {
    for (const stream of streams) {
      const first = stream.events[0];
      if (first?.type === 'run.started') return first;
    }
    return null;
  }, [streams]);
  const mutationKey = runStarted ? JSON.stringify([runStarted.mutation, runStarted.scenario_ids]) : null;

  useEffect(() => {
    if (!runStarted) return;
    const config = runStarted.mutation;
    if (config === null) {
      setMutation({ state: 'none' });
      return;
    }
    const stored = readHistory().find(
      (entry) => ids.includes(entry.run_id) && entry.generate_response && acceptsMutationResponse(config, entry.generate_response),
    )?.generate_response;
    if (stored) {
      setMutation({ state: 'applied', response: stored });
      return;
    }
    const controller = new AbortController();
    void (async () => {
      const candidates = p6RecoveryRequests(config, runStarted.scenario_ids);
      try {
        for (const request of candidates) {
          const response = await generateMutations(request, controller.signal);
          if (mutationConfigsEqual(config, response.config)) {
            for (const id of ids) updateRun(id, { generate_response: response });
            setMutation({ state: 'applied', response });
            return;
          }
        }
        setMutation({ state: 'unknown' });
      } catch {
        if (!controller.signal.aborted) setMutation({ state: 'unknown' });
      }
    })();
    return () => controller.abort();
    // `mutationKey` captures the config and scenario list this effect reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mutationKey, ids]);

  return { ids, streams, compare, runStarted, mutation, finishedCount };
}
