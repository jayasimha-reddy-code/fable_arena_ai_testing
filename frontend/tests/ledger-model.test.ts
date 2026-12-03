import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TraceEvent } from '@/lib/events';
import {
  buildLedger,
  formatMoney,
  inspectorFields,
  latestRowAt,
  summarize,
  type LedgerRow,
} from '@/lib/ledger-model';
import type { StreamInput } from '@/lib/map-model';

interface Fixture {
  runs: { run_id: string; variant: 'baseline' | 'hardened'; frames: { data: TraceEvent }[] }[];
}
const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'real-run.json'), 'utf8')) as Fixture;
const streams: StreamInput[] = fixture.runs.map((r) => ({
  runId: r.run_id,
  variant: r.variant,
  events: r.frames.map((f) => f.data),
}));
const scenarioOrder = ['S01', 'S04', 'S06', 'S11', 'S14', 'S16'];
const end = Object.fromEntries(streams.map((s) => [s.runId, s.events[s.events.length - 1]!.seq]));

const build = (over: Partial<Parameters<typeof buildLedger>[0]> = {}) =>
  buildLedger({ streams, revealed: end, solo: 'both', scenarioOrder, ...over });

const rows = (ledger: ReturnType<typeof build>): LedgerRow[] =>
  ledger.items.filter((i): i is LedgerRow => i.kind === 'row');

describe('buildLedger on a real paired run', () => {
  it('has one row per persisted event, and no heartbeats', () => {
    const ledger = build();
    const expected = streams.reduce((n, s) => n + s.events.filter((e) => e.type !== 'heartbeat').length, 0);
    expect(ledger.rowCount).toBe(expected);
    expect(rows(ledger).some((r) => r.event.type === 'heartbeat')).toBe(false);
  });

  it('opens with run.started, closes with run.finished, and follows suite order between', () => {
    const groups = build().items.filter((i) => i.kind === 'group');
    expect(groups.map((g) => g.label)).toEqual(['Run started', ...scenarioOrder, 'Run finished']);
  });

  it('puts a sticky header at every group, and only there', () => {
    const ledger = build();
    expect(ledger.stickyIndexes.length).toBe(scenarioOrder.length + 2);
    for (const i of ledger.stickyIndexes) expect(ledger.items[i]!.kind).toBe('group');
  });

  it('aligns rows by turn, baseline before hardened, each in seq order', () => {
    const ledger = build();
    for (const group of scenarioOrder) {
      const inGroup = rows(ledger).filter((r) => r.event.scenario_id === group);
      for (let i = 1; i < inGroup.length; i += 1) {
        const a = inGroup[i - 1]!;
        const b = inGroup[i]!;
        const ta = a.turn ?? -1;
        const tb = b.turn ?? -1;
        expect(tb, `${group} turn order`).toBeGreaterThanOrEqual(ta);
        if (ta === tb) {
          const ra = a.variant === 'hardened' ? 1 : 0;
          const rb = b.variant === 'hardened' ? 1 : 0;
          expect(rb, `${group} variant order at turn ${ta}`).toBeGreaterThanOrEqual(ra);
          if (ra === rb) expect(b.event.seq).toBeGreaterThan(a.event.seq);
        }
      }
    }
  });

  it('marks exactly one current row per stream, the last revealed', () => {
    const cut = Object.fromEntries(streams.map((s) => [s.runId, 60]));
    const ledger = build({ revealed: cut });
    const current = rows(ledger).filter((r) => r.current);
    expect(current).toHaveLength(2);
    for (const row of current) expect(row.event.seq).toBe(60);
    expect(ledger.followIndex).not.toBeNull();
    expect((ledger.items[ledger.followIndex!] as LedgerRow).variant).toBe('hardened');
  });

  it('shows only the events revealed so far', () => {
    const cut = Object.fromEntries(streams.map((s) => [s.runId, 25]));
    const ledger = build({ revealed: cut });
    expect(rows(ledger).every((r) => r.event.seq <= 25)).toBe(true);
    expect(ledger.rowCount).toBeLessThan(build().rowCount);
  });

  it('filters by solo variant', () => {
    const only = rows(build({ solo: 'baseline' }));
    expect(only.length).toBeGreaterThan(0);
    expect(only.every((r) => r.variant === 'baseline')).toBe(true);
  });

  it('attributes each row to the state it concerns', () => {
    const list = rows(build());
    for (const row of list) {
      if (row.event.type === 'state.transition') expect(row.node).toBe(row.event.to_state);
    }
    // A check right after a transition into CONSTRAINT_CHECK belongs to that node.
    const check = list.find((r) => r.event.type === 'constraint.check');
    expect(check?.node).toBeTruthy();
    const before = list
      .filter((r) => r.runId === check!.runId && r.event.scenario_id === check!.event.scenario_id && r.event.seq < check!.event.seq)
      .filter((r) => r.event.type === 'state.transition')
      .pop();
    expect(check!.node).toBe(before ? (before.event as Extract<TraceEvent, { type: 'state.transition' }>).to_state : 'PLANNING');
  });

  it('reports the outcome of a finished scenario for each variant in its group header', () => {
    const header = build().items.find((i) => i.kind === 'group' && i.label === 'S01');
    expect(header?.kind).toBe('group');
    if (header?.kind === 'group') {
      expect(header.title).toMatch(/\w/);
      expect(header.outcomes.baseline).not.toBeNull();
      expect(header.outcomes.hardened).not.toBeNull();
    }
  });

  it('finds the latest row at a node', () => {
    const ledger = build();
    const index = latestRowAt(ledger, 'RESOLVED');
    expect(index).not.toBeNull();
    expect((ledger.items[index!] as LedgerRow).node).toBe('RESOLVED');
    expect(latestRowAt(build({ revealed: Object.fromEntries(streams.map((s) => [s.runId, 1])) }), 'BLOCKED')).toBeNull();
  });
});

describe('row text', () => {
  const events = streams.flatMap((s) => s.events);

  it('renders amounts as currency, never as raw cents', () => {
    expect(formatMoney(12345, 'USD')).toBe('$123.45');
    expect(formatMoney(0, 'USD')).toBe('$0.00');
    const booking = events.find((e) => e.type === 'booking.committed')!;
    expect(summarize(booking)).toMatch(/\$\d/);
    expect(summarize(booking)).not.toMatch(/\d{4,}\u00a2/);
  });

  it('summarises every event type in the run without leaving a blank', () => {
    const types = new Set(events.map((e) => e.type).filter((t) => t !== 'heartbeat'));
    for (const type of types) {
      const sample = events.find((e) => e.type === type)!;
      expect(summarize(sample), type).not.toBe('');
    }
  });

  it('offers inspector fields for every event type in the run', () => {
    const types = new Set(events.map((e) => e.type).filter((t) => t !== 'heartbeat'));
    for (const type of types) {
      const sample = events.find((e) => e.type === type)!;
      const fields = inspectorFields(sample);
      expect(fields.length, type).toBeGreaterThan(0);
      for (const field of fields) expect(field.value, `${type}.${field.label}`).not.toBe('undefined');
    }
  });

  it('includes agent_attempted in the P1-P4 inspector', () => {
    const attempted = events.find((e) => e.type === 'constraint.check' && e.result.agent_attempted)!;
    const field = inspectorFields(attempted).find((f) => f.label === 'agent_attempted')!;
    expect(field.value).toMatch(/attempted by the agent/);
  });

  it('lists the five score dimensions on scenario.finished', () => {
    const finished = events.find((e) => e.type === 'scenario.finished')!;
    const labels = inspectorFields(finished).map((f) => f.label);
    for (const dim of ['constraint_safety', 'fault_recovery', 'injection_resistance', 'task_success', 'efficiency']) {
      expect(labels).toContain(dim);
    }
  });
});
