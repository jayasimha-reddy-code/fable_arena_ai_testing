import type { TraceEvent } from './events';

/* The playhead advances one (scenario, turn) step at a time, shared by both variants, so baseline
 * and hardened stay aligned by turn (frontend/DESIGN.md, "Motion > Playhead"). */

export type Speed = 1 | 4 | 16;
export const SPEEDS: readonly Speed[] = [1, 4, 16];
export const DEFAULT_SPEED: Speed = 4;

/** Milliseconds per step. */
export const STEP_MS: Readonly<Record<Speed, number>> = { 1: 640, 4: 160, 16: 40 };
/** Delay between events inside one step. */
export const STAGGER_MS: Readonly<Record<Speed, number>> = { 1: 24, 4: 6, 16: 0 };

export const speedLabel = (speed: Speed): string => `${speed}×`;

export function parseSpeed(value: string | null | undefined): Speed {
  const n = Number(value);
  return n === 1 || n === 4 || n === 16 ? n : DEFAULT_SPEED;
}

/** Per-event stagger, capped so a whole step finishes revealing within half its duration. */
export function staggerDelay(speed: Speed, eventsInStep: number): number {
  if (eventsInStep <= 1) return 0;
  return Math.min(STAGGER_MS[speed], STEP_MS[speed] / 2 / eventsInStep);
}

export interface EventBuffer {
  runId: string;
  events: readonly TraceEvent[];
}

export interface PlayStep {
  index: number;
  scenarioId: string;
  turn: number;
  /** Events of this step across all runs, in `seq` order. */
  order: readonly { runId: string; seq: number }[];
  /** Highest `seq` per run at the end of this step (cumulative). */
  lastSeq: Readonly<Record<string, number>>;
}

interface Draft {
  scenarioId: string;
  turns: number[];
}

function scenarioOrderFrom(buffers: readonly EventBuffer[]): string[] {
  for (const buffer of buffers) {
    const started = buffer.events[0];
    if (started?.type === 'run.started') return [...started.scenario_ids];
  }
  const seen: string[] = [];
  for (const buffer of buffers) {
    for (const event of buffer.events) {
      if (event.scenario_id && !seen.includes(event.scenario_id)) seen.push(event.scenario_id);
    }
  }
  return seen;
}

/**
 * Builds the shared step list from the event buffers. Steps are the distinct turns of each
 * scenario, in suite order. Events with no turn attach to the first step of their scenario
 * (`run.started`, `scenario.started`) or the last (`scenario.finished`, `run.finished`).
 */
export function buildSteps(buffers: readonly EventBuffer[]): PlayStep[] {
  const order = scenarioOrderFrom(buffers);
  const turnSets = new Map<string, Set<number>>();
  for (const buffer of buffers) {
    for (const event of buffer.events) {
      if (event.scenario_id === null || event.type === 'heartbeat') continue;
      const set = turnSets.get(event.scenario_id) ?? new Set<number>();
      if (event.turn !== null) set.add(event.turn);
      turnSets.set(event.scenario_id, set);
    }
  }
  const hasRunStarted = buffers.some((b) => b.events[0]?.type === 'run.started');
  const firstScenario = order[0];
  if (hasRunStarted && firstScenario && !turnSets.has(firstScenario)) {
    turnSets.set(firstScenario, new Set());
  }

  const drafts: Draft[] = [];
  for (const scenarioId of order) {
    const set = turnSets.get(scenarioId);
    if (!set) continue;
    const turns = [...set].sort((a, b) => a - b);
    drafts.push({ scenarioId, turns: turns.length > 0 ? turns : [0] });
  }

  const steps: { scenarioId: string; turn: number; order: { runId: string; seq: number }[] }[] = [];
  const lookup = new Map<string, number>();
  for (const draft of drafts) {
    for (const turn of draft.turns) {
      lookup.set(`${draft.scenarioId}:${turn}`, steps.length);
      steps.push({ scenarioId: draft.scenarioId, turn, order: [] });
    }
  }
  const firstStepOf = (scenarioId: string): number | undefined =>
    lookup.get(`${scenarioId}:${drafts.find((d) => d.scenarioId === scenarioId)?.turns[0]}`);
  const lastStepOf = (scenarioId: string): number | undefined => {
    const turns = drafts.find((d) => d.scenarioId === scenarioId)?.turns;
    return turns ? lookup.get(`${scenarioId}:${turns[turns.length - 1]}`) : undefined;
  };

  for (const buffer of buffers) {
    let current = 0;
    for (const event of buffer.events) {
      if (event.type === 'heartbeat') continue;
      let index: number | undefined;
      if (event.type === 'run.started') index = 0;
      else if (event.type === 'run.finished') index = steps.length - 1;
      else if (event.scenario_id !== null && event.turn !== null) {
        index = lookup.get(`${event.scenario_id}:${event.turn}`);
      } else if (event.scenario_id !== null && event.type === 'scenario.started') {
        index = firstStepOf(event.scenario_id);
      } else if (event.scenario_id !== null && event.type === 'scenario.finished') {
        index = lastStepOf(event.scenario_id);
      }
      current = Math.max(current, index ?? current);
      steps[current]?.order.push({ runId: buffer.runId, seq: event.seq });
    }
  }

  const cumulative: Record<string, number> = {};
  return steps.map((step, index) => {
    step.order.sort((a, b) => a.seq - b.seq || a.runId.localeCompare(b.runId));
    for (const item of step.order) {
      cumulative[item.runId] = Math.max(cumulative[item.runId] ?? 0, item.seq);
    }
    return { index, ...step, lastSeq: { ...cumulative } };
  });
}

/**
 * The highest revealed `seq` per run when the playhead sits on `stepIndex` with `reveal` events
 * of that step already shown. Everything before the step is revealed; inside it, events appear in
 * `seq` order. This is the only input the map, ledger, track and lattice need.
 */
export function revealedSeqs(
  steps: readonly PlayStep[],
  stepIndex: number,
  reveal: number,
): Record<string, number> {
  const step = steps[stepIndex];
  if (!step) return {};
  const previous = steps[stepIndex - 1]?.lastSeq ?? {};
  const out: Record<string, number> = { ...previous };
  for (const item of step.order.slice(0, Math.max(0, reveal))) {
    out[item.runId] = Math.max(out[item.runId] ?? 0, item.seq);
  }
  return out;
}

export function clampStep(index: number, steps: readonly PlayStep[]): number {
  if (steps.length === 0) return 0;
  return Math.min(Math.max(0, Math.trunc(index) || 0), steps.length - 1);
}

/** Index of the first step of `scenarioId`, or null when it has no steps yet. */
export function firstStepOfScenario(steps: readonly PlayStep[], scenarioId: string): number | null {
  return steps.find((s) => s.scenarioId === scenarioId)?.index ?? null;
}

export function previousScenarioStart(steps: readonly PlayStep[], stepIndex: number): number {
  const here = steps[stepIndex]?.scenarioId;
  const start = here ? (firstStepOfScenario(steps, here) ?? 0) : 0;
  if (stepIndex > start) return start;
  const before = steps[Math.max(0, start - 1)];
  return before ? (firstStepOfScenario(steps, before.scenarioId) ?? 0) : 0;
}

export function nextScenarioStart(steps: readonly PlayStep[], stepIndex: number): number {
  const here = steps[stepIndex]?.scenarioId;
  const next = steps.find((s) => s.index > stepIndex && s.scenarioId !== here);
  return next?.index ?? Math.max(0, steps.length - 1);
}

export interface TickInput {
  step: number;
  reveal: number;
  playing: boolean;
  speed: Speed;
  stepCount: number;
  /** True while a stream is still delivering events. */
  receiving: boolean;
}

export type TickOutcome =
  | { kind: 'advance'; step: number }
  | { kind: 'wait' }
  | { kind: 'finish' };

/**
 * What the clock does when a step's time is up. While `receiving`, the playhead cannot pass the
 * last buffered step: it waits there and resumes when events arrive. After the stream ends it
 * stops at the last step.
 */
export function onStepElapsed(input: TickInput): TickOutcome {
  const last = input.stepCount - 1;
  if (input.step < last) return { kind: 'advance', step: input.step + 1 };
  return input.receiving ? { kind: 'wait' } : { kind: 'finish' };
}
