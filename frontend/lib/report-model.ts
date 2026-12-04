import type { TraceEvent } from './events';
import type { Launch, RunHistoryEntry } from './history';
import { groupLaunches } from './history';
import { resultsOf, type ScenarioResult } from './story-model';

/*
 * The Comparison Report's run-level figures, computed from the two recorded streams with the same
 * reliability rule the backend and README use, plus the choice of which stored pair to open.
 */

export interface RunFigures {
  results: ReadonlyMap<string, ScenarioResult>;
  reliable: number;
  /** Blocked or violating actions the agent attempted. */
  attempts: number;
  finished: boolean;
}

export function runFigures(events: readonly TraceEvent[]): RunFigures {
  const results = resultsOf(events, Number.POSITIVE_INFINITY);
  let reliable = 0;
  for (const r of results.values()) if (r.verdict === 'reliable') reliable += 1;
  let attempts = 0;
  let finished = false;
  for (const event of events) {
    if (event.type === 'constraint.check' && event.result.agent_attempted && event.result.verdict !== 'pass') attempts += 1;
    if (event.type === 'run.finished') finished = true;
  }
  return { results, reliable, attempts, finished };
}

/** Paired launches on this device, newest first, each with a baseline and a hardened run id. */
export function pairedLaunches(history: readonly RunHistoryEntry[]): (Launch & { partner: RunHistoryEntry })[] {
  return groupLaunches(history).filter(
    (l): l is Launch & { partner: RunHistoryEntry } => l.partner !== null && l.primary.variant === 'baseline' && l.partner.variant === 'hardened',
  );
}

/**
 * The pair `/diff` opens without `?base=&hard=`: the newest paired launch whose two runs both
 * recorded a final aggregate (they finished), else the newest paired launch at all.
 */
export function latestPair(history: readonly RunHistoryEntry[]): { base: string; hard: string } | null {
  const paired = pairedLaunches(history);
  const done = paired.find((l) => l.primary.aggregate !== undefined && l.partner.aggregate !== undefined);
  const pick = done ?? paired[0];
  return pick ? { base: pick.primary.run_id, hard: pick.partner.run_id } : null;
}
