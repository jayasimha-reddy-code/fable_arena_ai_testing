import type { DiffReport, MutationGenerateResponse } from './api-types';
import type { FableApiError } from './errors';
import { HASH_MISMATCH_MESSAGE, streamGapMessage } from './errors';
import type { AppliedSummary, AttributionSummary, P5Result, SeqGap } from './integrity';
import { summarizeApplied, summarizeAttribution } from './integrity';

export type ChipId = 'P5' | 'P6' | 'P7' | 'P8';
export type ChipTone = 'pending' | 'ok' | 'warn' | 'fail';

export interface IntegrityChip {
  id: ChipId;
  tone: ChipTone;
  /** Glyph that carries the state without colour: ✓ ! ✕ or an empty string. */
  glyph: '✓' | '!' | '✕' | '';
  /** Short value shown on the chip, for example a hash prefix or `k/n applied`. */
  value: string;
  /** Accessible name and the first line of the inline detail row. */
  summary: string;
  detail: string[];
}

const GLYPH: Record<ChipTone, IntegrityChip['glyph']> = { pending: '', ok: '✓', warn: '!', fail: '✕' };
const prefix = (hash: string | null): string => (hash ? hash.slice(0, 8) : '…');

/* ---------------------------------------------------------------- P5 */

export interface P5Input {
  /** One result per run, baseline first. */
  runs: { label: string; result: P5Result }[];
}

export function p5Chip({ runs }: P5Input): IntegrityChip {
  const detail = runs.map(
    ({ label, result }) =>
      `${label}: ${result.hash ?? 'pending'}${
        result.replays > 0 ? ` · ${result.agreeing}/${result.replays} local replays match` : ''
      }`,
  );
  const results = runs.map((r) => r.result);
  const first = results[0];
  let tone: ChipTone = 'pending';
  let summary = 'Replay hash pending until the run finishes.';
  if (results.some((r) => r.state === 'mismatch')) {
    tone = 'fail';
    summary = 'A local replay produced a different trace hash.';
  } else if (results.length > 0 && results.every((r) => r.state === 'verified')) {
    tone = 'ok';
    summary = 'Another local run with identical parameters produced the same trace hash.';
  } else if (results.length > 0 && results.every((r) => r.state !== 'pending')) {
    tone = 'pending';
    summary = 'Trace hash recorded. Verify replay starts new runs with the same parameters.';
  }
  const recorded = results.length > 0 && results.every((r) => r.state !== 'pending');
  const value =
    tone === 'fail' ? 'mismatch' : recorded || tone === 'ok' ? prefix(first?.hash ?? null) : '…';
  return { id: 'P5', tone, glyph: GLYPH[tone], value, summary, detail };
}

/* ---------------------------------------------------------------- P6 */

export type P6Input =
  | { state: 'pending' }
  | { state: 'none' }
  | { state: 'unknown'; reason: string }
  | { state: 'applied'; summary: AppliedSummary; response: MutationGenerateResponse };

export function p6Chip(input: P6Input): IntegrityChip {
  switch (input.state) {
    case 'pending':
      return chip('P6', 'pending', '…', 'Checking the run’s mutation.', []);
    case 'none':
      return chip('P6', 'pending', 'none', 'This run had no mutations.', []);
    case 'unknown':
      return chip('P6', 'pending', 'unknown', 'Mutation preview unavailable.', [input.reason]);
    case 'applied': {
      const { applied, total } = input.summary;
      const tone: ChipTone = applied === total ? 'ok' : 'warn';
      return chip(
        'P6',
        tone,
        `${applied}/${total} applied`,
        `${applied} of ${total} mutation operators changed a scenario.`,
        input.response.applied.map(
          (a) => `${a.scenario_id} · ${a.op} · ${a.applied ? 'applied' : 'no matching target'}`,
        ),
      );
    }
  }
}

/* ---------------------------------------------------------------- P7 */

export interface P7Stream {
  label: string;
  events: number;
  finished: boolean;
  resuming: number | null;
  gap: SeqGap | null;
  hash: 'pending' | 'ok' | 'mismatch' | 'unavailable';
}

export function p7Chip(streams: readonly P7Stream[]): IntegrityChip {
  const detail = streams.map(
    (s) => `${s.label}: ${s.events} events${s.finished ? ' · stream closed' : ''}`,
  );
  const gap = streams.find((s) => s.gap);
  if (streams.some((s) => s.hash === 'mismatch')) {
    return chip('P7', 'fail', 'hash mismatch', HASH_MISMATCH_MESSAGE, detail);
  }
  if (gap?.gap) {
    return chip('P7', 'warn', `gap ${gap.gap.from} → ${gap.gap.to}`, streamGapMessage(gap.gap.from, gap.gap.to), detail);
  }
  const resuming = streams.find((s) => s.resuming !== null);
  if (resuming) {
    return chip('P7', 'warn', `resuming from seq ${resuming.resuming}`, 'Reconnecting; the ledger backfills any missed events.', detail);
  }
  if (streams.length > 0 && streams.every((s) => s.finished && s.hash === 'ok')) {
    const total = streams.reduce((n, s) => n + s.events, 0);
    return chip('P7', 'ok', 'gapless', `Gapless seq and a matching recomputed trace hash across ${total} events.`, detail);
  }
  if (streams.length > 0 && streams.every((s) => s.finished && s.hash === 'unavailable')) {
    return chip('P7', 'warn', 'hash n/a', 'Gapless seq. SHA-256 needs a secure context (https or localhost), so the hash was not recomputed.', detail);
  }
  return chip('P7', 'pending', `counting ${streams.reduce((n, s) => n + s.events, 0)}`, 'Counting events and checking seq continuity.', detail);
}

/* ---------------------------------------------------------------- P8 */

export type P8Input =
  | { state: 'na'; reason: string }
  | { state: 'waiting' }
  | { state: 'error'; error: FableApiError }
  | { state: 'report'; report: DiffReport };

export function p8Chip(input: P8Input): IntegrityChip {
  switch (input.state) {
    case 'na':
      return chip('P8', 'pending', 'n/a', input.reason, []);
    case 'waiting':
      return chip('P8', 'pending', 'waiting', 'Waiting for both runs to finish…', []);
    case 'error':
      return chip('P8', input.error.code === 'not_completed' ? 'pending' : 'fail', input.error.code === 'not_completed' ? 'waiting' : 'no diff', input.error.message, []);
    case 'report': {
      const s: AttributionSummary = summarizeAttribution(input.report);
      const tone: ChipTone = s.unattributed.length > 0 ? 'warn' : 'ok';
      return chip(
        'P8',
        tone,
        `${s.attributed}/${s.nonzero} attributed`,
        `${s.attributed} of ${s.nonzero} nonzero deltas carry an attribution row.`,
        s.unattributed.map((u) => `${u.scenarioId} · ${u.dimension} · no attribution recorded`),
      );
    }
  }
}

function chip(
  id: ChipId,
  tone: ChipTone,
  value: string,
  summary: string,
  detail: string[],
): IntegrityChip {
  return { id, tone, glyph: GLYPH[tone], value, summary, detail };
}

export { summarizeApplied };
