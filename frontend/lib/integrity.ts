import type { AppliedMutation, DiffReport, MutationGenerateResponse } from './api-types';
import type { MutationConfig, TraceEvent } from './events';
import type { RunHistoryEntry } from './history';

/* ------------------------------------------------------------------ P7: trace hash */

/** Event types `trace_hash` excludes (backend/core/storage.py `trace_hash`). */
const UNHASHED: ReadonlySet<string> = new Set(['heartbeat', 'run.finished']);

export type ControlTuple = [
  seq: number,
  scenarioId: string | null,
  turn: number | null,
  fromState: string | null,
  toState: string | null,
  type: string,
  tool: string | null,
  verdict: string | null,
  property: string | null,
  fault: string | null,
  hasConfirmation: boolean | null,
];

/**
 * Prose-free projection of one event. Mirrors `control_tuple` in backend/core/storage.py field
 * for field and in the same order. If the backend projection changes, the contract test against
 * the recorded real run fails.
 */
export function controlTuple(event: TraceEvent): ControlTuple {
  return [
    event.seq,
    event.scenario_id,
    event.turn,
    event.type === 'state.transition' ? event.from_state : null,
    event.type === 'state.transition' ? event.to_state : null,
    event.type,
    event.type === 'tool.call' || event.type === 'tool.result' ? event.tool_name : null,
    event.type === 'constraint.check' ? event.result.verdict : null,
    event.type === 'constraint.check' ? event.result.property_id : null,
    event.type === 'fault.injected' ? event.fault.fault_id : null,
    event.type === 'booking.committed' ? event.booking.confirmation_id !== null : null,
  ];
}

/**
 * Serialises like Python's `json.dumps(x, separators=(",", ":"))`: compact, and ASCII-only because
 * Python escapes every non-ASCII character as `\uXXXX` by default while `JSON.stringify` does not.
 */
export function pyCompactJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[\u0080-\uffff]/g,
    (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** sha256 over the control graph of `events`, excluding heartbeats and `run.finished`. */
export function computeTraceHash(events: readonly TraceEvent[]): Promise<string> {
  const tuples = events.filter((e) => !UNHASHED.has(e.type)).map(controlTuple);
  return sha256Hex(pyCompactJson(tuples));
}

export function hashAvailable(): boolean {
  return typeof crypto !== 'undefined' && typeof crypto.subtle?.digest === 'function';
}

/* ------------------------------------------------------------------ P7: seq continuity */

export interface SeqGap {
  from: number;
  to: number;
}

/**
 * Each non-heartbeat `seq` must be the previous one plus one, starting at `after + 1`
 * (`after` is 0 for a fresh stream, or the `Last-Event-ID` of a resume).
 */
export function findSeqGap(events: readonly TraceEvent[], after = 0): SeqGap | null {
  let expected = after + 1;
  for (const event of events) {
    if (event.type === 'heartbeat') continue;
    if (event.seq !== expected) return { from: expected, to: event.seq };
    expected += 1;
  }
  return null;
}

/* ------------------------------------------------------------------ P5: replay hash */

/** Runs are replays of one another only when everything that feeds the hash is identical. */
export function replayKey(entry: RunHistoryEntry): string {
  return JSON.stringify([
    entry.seed,
    entry.mode,
    entry.chaos_rate,
    canonicalJson(entry.mutation),
    entry.variant,
    entry.scenario_ids === null ? null : [...entry.scenario_ids].sort(),
  ]);
}

export type P5State = 'pending' | 'recorded' | 'verified' | 'mismatch';

export interface P5Result {
  state: P5State;
  hash: string | null;
  /** Other local runs with identical parameters, and how many of them agree. */
  replays: number;
  agreeing: number;
}

export function evaluateP5(
  entry: RunHistoryEntry | undefined,
  hash: string | null,
  history: readonly RunHistoryEntry[],
): P5Result {
  if (!entry || !hash) return { state: 'pending', hash, replays: 0, agreeing: 0 };
  const key = replayKey(entry);
  const others = history.filter(
    (e) => e.run_id !== entry.run_id && e.trace_hash !== undefined && replayKey(e) === key,
  );
  const agreeing = others.filter((e) => e.trace_hash === hash).length;
  const state: P5State =
    others.length === 0 ? 'recorded' : agreeing === others.length ? 'verified' : 'mismatch';
  return { state, hash, replays: others.length, agreeing };
}

/* ------------------------------------------------------------------ P6: mutation */

/** Key-order-independent JSON, so two equal configs compare equal however they were built. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

export function mutationConfigsEqual(a: MutationConfig | null, b: MutationConfig | null): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

export interface AppliedSummary {
  applied: number;
  total: number;
}

export function summarizeApplied(applied: readonly AppliedMutation[]): AppliedSummary {
  return { applied: applied.filter((a) => a.applied).length, total: applied.length };
}

/**
 * Candidate requests for recovering a run's mutation preview when no response is stored: the
 * run's own seed and op count, first untargeted, then limited to the run's scenario list.
 * `count` must be 1..20; anything else cannot have come from `/api/mutations/generate`.
 */
export function p6RecoveryRequests(
  config: MutationConfig,
  runScenarioIds: readonly string[],
): { seed: number; count: number; scenario_ids: string[] | null }[] {
  const count = config.ops.length;
  if (count < 1 || count > 20) return [];
  return [
    { seed: config.seed, count, scenario_ids: null },
    { seed: config.seed, count, scenario_ids: [...runScenarioIds] },
  ];
}

/** Accepts a response only when its `config` is exactly the run's mutation. */
export function acceptsMutationResponse(
  config: MutationConfig,
  response: MutationGenerateResponse,
): boolean {
  return mutationConfigsEqual(config, response.config);
}

/* ------------------------------------------------------------------ P8: attribution */

export interface AttributionSummary {
  /** Nonzero deltas, and how many of them carry at least one attribution row. */
  nonzero: number;
  attributed: number;
  unattributed: { scenarioId: string; dimension: string }[];
}

export const DELTA_EPSILON = 1e-9;

export function summarizeAttribution(report: DiffReport): AttributionSummary {
  const nonzero = report.dimensions.filter((d) => Math.abs(d.delta) > DELTA_EPSILON);
  const missing = nonzero.filter((d) => d.attribution.length === 0);
  return {
    nonzero: nonzero.length,
    attributed: nonzero.length - missing.length,
    unattributed: missing.map((d) => ({ scenarioId: d.scenario_id, dimension: d.dimension })),
  };
}
