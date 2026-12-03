import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HISTORY_KEY,
  HISTORY_LABEL,
  HISTORY_MAX,
  arenaHref,
  entriesFromStart,
  groupLaunches,
  readHistory,
  recordRuns,
  updateRun,
  type RunHistoryEntry,
} from '@/lib/history';

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('window', {
    localStorage: storage,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  });
});

function entry(n: number, extra: Partial<RunHistoryEntry> = {}): RunHistoryEntry {
  return {
    run_id: `run-${n}`,
    paired_run_id: null,
    variant: 'baseline',
    seed: 1337,
    mode: 'deterministic',
    chaos_rate: 0,
    scenario_ids: null,
    mutation: null,
    launched_at: new Date(1_700_000_000_000 + n).toISOString(),
    ...extra,
  };
}

describe('local run history', () => {
  it('uses the documented key and label', () => {
    expect(HISTORY_KEY).toBe('fable.runs.v1');
    expect(HISTORY_LABEL).toBe('on this device');
  });

  it('stores newest first and de-duplicates by run id', () => {
    recordRuns([entry(1)]);
    recordRuns([entry(2)]);
    recordRuns([entry(1, { seed: 5 })]);
    expect(readHistory().map((e) => e.run_id)).toEqual(['run-1', 'run-2']);
    expect(readHistory()[0]?.seed).toBe(5);
  });

  it('caps at 50 entries, dropping the oldest', () => {
    for (let i = 0; i < 60; i += 1) recordRuns([entry(i)]);
    const history = readHistory();
    expect(history).toHaveLength(HISTORY_MAX);
    expect(history[0]?.run_id).toBe('run-59');
    expect(history.at(-1)?.run_id).toBe('run-10');
  });

  it('returns a stable reference until the stored value changes', () => {
    recordRuns([entry(1)]);
    expect(readHistory()).toBe(readHistory());
  });

  it('updateRun patches in place and ignores unknown runs', () => {
    recordRuns([entry(1)]);
    updateRun('run-1', { trace_hash: 'abc', aggregate: 0.5 });
    updateRun('run-404', { trace_hash: 'zzz' });
    expect(readHistory()).toHaveLength(1);
    expect(readHistory()[0]).toMatchObject({ trace_hash: 'abc', aggregate: 0.5 });
  });

  it('survives corrupt storage', () => {
    storage.setItem(HISTORY_KEY, '{not json');
    expect(readHistory()).toEqual([]);
    storage.setItem(HISTORY_KEY, JSON.stringify([{ nope: true }, entry(3)]));
    expect(readHistory().map((e) => e.run_id)).toEqual(['run-3']);
  });

  it('builds paired entries from a launch and groups them into one recent run', () => {
    const entries = entriesFromStart(
      {},
      {
        seed: 1337,
        run_id: 'run-1',
        paired_run_id: 'run-2',
        runs: [
          { variant: 'baseline', run_id: 'run-1', stream_url: '/api/runs/run-1/stream' },
          { variant: 'hardened', run_id: 'run-2', stream_url: '/api/runs/run-2/stream' },
        ],
      },
      new Date(0),
    );
    expect(entries.map((e) => [e.run_id, e.paired_run_id, e.variant])).toEqual([
      ['run-1', 'run-2', 'baseline'],
      ['run-2', 'run-1', 'hardened'],
    ]);
    recordRuns(entries);
    const launches = groupLaunches(readHistory());
    expect(launches).toHaveLength(1);
    expect(arenaHref(launches[0]!)).toBe('/?run=run-1&pair=run-2');
  });
});
