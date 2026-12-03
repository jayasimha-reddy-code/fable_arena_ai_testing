import type { MutationGenerateResponse, StartRunRequest, StartRunResponse } from './api-types';
import type { MutationConfig } from './events';

/**
 * Local run history. There is no server endpoint that lists runs, so this is the only record of
 * what this browser launched. It is always presented as "on this device".
 */
export const HISTORY_KEY = 'fable.runs.v1';
export const HISTORY_MAX = 50;
export const HISTORY_LABEL = 'on this device';

export interface RunHistoryEntry {
  run_id: string;
  paired_run_id: string | null;
  variant: 'baseline' | 'hardened';
  seed: number;
  mode: 'deterministic' | 'live_llm';
  chaos_rate: number;
  scenario_ids: string[] | null;
  mutation: MutationConfig | null;
  generate_response?: MutationGenerateResponse;
  trace_hash?: string;
  aggregate?: number;
  /** Client clock, for display only. */
  launched_at: string;
}

const EMPTY: readonly RunHistoryEntry[] = Object.freeze([]);
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedValue: readonly RunHistoryEntry[] = EMPTY;

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function isEntry(value: unknown): value is RunHistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.run_id === 'string' &&
    (v.variant === 'baseline' || v.variant === 'hardened') &&
    typeof v.seed === 'number' &&
    typeof v.launched_at === 'string'
  );
}

/** Newest first. Returns a stable reference until the stored value changes. */
export function readHistory(): readonly RunHistoryEntry[] {
  const store = storage();
  if (!store) return EMPTY;
  let raw: string | null;
  try {
    raw = store.getItem(HISTORY_KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cachedValue = Array.isArray(parsed) ? parsed.filter(isEntry).slice(0, HISTORY_MAX) : EMPTY;
  } catch {
    cachedValue = EMPTY;
  }
  return cachedValue;
}

function write(entries: readonly RunHistoryEntry[]): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, HISTORY_MAX)));
  } catch {
    // Quota or private mode: history is a convenience, so the run itself is unaffected.
  }
  listeners.forEach((listener) => listener());
}

/** Prepends `entries` (kept in the order given), drops duplicates by run id, caps at 50. */
export function recordRuns(entries: readonly RunHistoryEntry[]): void {
  const fresh = new Set(entries.map((e) => e.run_id));
  write([...entries, ...readHistory().filter((e) => !fresh.has(e.run_id))]);
}

export function updateRun(runId: string, patch: Partial<Omit<RunHistoryEntry, 'run_id'>>): void {
  const current = readHistory();
  const index = current.findIndex((e) => e.run_id === runId);
  const existing = current[index];
  if (!existing) return;
  const changed = (Object.keys(patch) as (keyof typeof patch)[]).some(
    (key) => JSON.stringify(existing[key]) !== JSON.stringify(patch[key]),
  );
  if (!changed) return;
  write(current.map((e, i) => (i === index ? { ...e, ...patch } : e)));
}

export function clearHistory(): void {
  write([]);
}

export function subscribeHistory(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === HISTORY_KEY || event.key === null) listener();
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}

export const getHistorySnapshot = readHistory;
export const getServerHistorySnapshot = (): readonly RunHistoryEntry[] => EMPTY;

/** One entry per started run, baseline before hardened, from a launch request and its response. */
export function entriesFromStart(
  request: StartRunRequest,
  response: StartRunResponse,
  now: Date = new Date(),
): RunHistoryEntry[] {
  return response.runs.map((run) => ({
    run_id: run.run_id,
    paired_run_id:
      response.paired_run_id === null
        ? null
        : run.run_id === response.run_id
          ? response.paired_run_id
          : response.run_id,
    variant: run.variant,
    seed: response.seed,
    mode: request.mode ?? 'deterministic',
    chaos_rate: request.chaos_rate ?? 0,
    scenario_ids: request.scenario_ids ?? null,
    mutation: request.mutation ?? null,
    launched_at: now.toISOString(),
  }));
}

export interface Launch {
  primary: RunHistoryEntry;
  partner: RunHistoryEntry | null;
}

/** Collapses a run pair into one row for the "Recent runs" list, newest first. */
export function groupLaunches(entries: readonly RunHistoryEntry[]): Launch[] {
  const byId = new Map(entries.map((e) => [e.run_id, e]));
  const consumed = new Set<string>();
  const launches: Launch[] = [];
  for (const entry of entries) {
    if (consumed.has(entry.run_id)) continue;
    consumed.add(entry.run_id);
    const partner = entry.paired_run_id ? (byId.get(entry.paired_run_id) ?? null) : null;
    if (partner) consumed.add(partner.run_id);
    const [primary, second] =
      partner && entry.variant === 'hardened' ? [partner, entry] : [entry, partner];
    launches.push({ primary, partner: second });
  }
  return launches;
}

/** The URL that reopens a stored launch in the arena. */
export function arenaHref(launch: Launch): string {
  const params = new URLSearchParams({ run: launch.primary.run_id });
  if (launch.partner) params.set('pair', launch.partner.run_id);
  return `/?${params.toString()}`;
}
