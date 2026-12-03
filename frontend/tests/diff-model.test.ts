import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CoverageReport, DiffReport } from '@/lib/api-types';
import {
  AGGREGATE_TOLERANCE,
  DIMENSIONS,
  arenaLink,
  buildAppliedMatrix,
  buildDeltaRows,
  checkAggregate,
  collectScores,
  coverageRows,
  dimensionMeans,
  familyCell,
  gapChanges,
  groupColumnsByFamily,
  signed,
  stepIndexOf,
} from '@/lib/diff-model';
import type { MutationConfig, TraceEvent } from '@/lib/events';
import { buildSteps } from '@/lib/playhead';

/** A real backend run pair (scripts/export-types.py --fixture): six scenarios, both agents. */
interface Fixture {
  runs: { run_id: string; variant: 'baseline' | 'hardened'; frames: { data: TraceEvent }[] }[];
  compare: DiffReport;
}
const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'real-run.json'), 'utf8')) as Fixture;
const eventsOf = (variant: 'baseline' | 'hardened'): TraceEvent[] =>
  fixture.runs.find((r) => r.variant === variant)!.frames.map((f) => f.data);
const baseline = collectScores(eventsOf('baseline'));
const hardened = collectScores(eventsOf('hardened'));
const scenarioIds = ['S01', 'S04', 'S06', 'S11', 'S14', 'S16'];

describe('dumbbell means from the streams', () => {
  it('reads one score per scenario from scenario.finished and the aggregate from run.finished', () => {
    expect([...baseline.scores.keys()]).toEqual(scenarioIds);
    expect(hardened.status).toBe('completed');
    expect(baseline.aggregate).toBe(fixture.compare.baseline_aggregate);
    expect(hardened.aggregate).toBe(fixture.compare.hardened_aggregate);
  });

  it('lists the five dimensions in weight order', () => {
    expect(DIMENSIONS).toEqual([
      'constraint_safety',
      'fault_recovery',
      'injection_resistance',
      'task_success',
      'efficiency',
    ]);
  });

  it('reproduces each recorded aggregate as sum(weight x mean) within 1e-9', () => {
    const means = dimensionMeans(baseline, hardened);
    const base = checkAggregate(means, 'baseline', baseline.aggregate);
    const hard = checkAggregate(means, 'hardened', hardened.aggregate);
    expect(Math.abs(base.computed - baseline.aggregate!)).toBeLessThanOrEqual(AGGREGATE_TOLERANCE);
    expect(Math.abs(hard.computed - hardened.aggregate!)).toBeLessThanOrEqual(AGGREGATE_TOLERANCE);
    expect(base.ok).toBe(true);
    expect(hard.ok).toBe(true);
  });

  it('flags a score mismatch when the recorded aggregate is off by more than 1e-9', () => {
    const means = dimensionMeans(baseline, hardened);
    expect(checkAggregate(means, 'baseline', baseline.aggregate! + 1e-6).ok).toBe(false);
    expect(checkAggregate(means, 'baseline', null).ok).toBeNull();
  });

  it('takes each weight from the stream', () => {
    const means = dimensionMeans(baseline, hardened);
    expect(means.map((m) => m.weight)).toEqual([0.3, 0.2, 0.2, 0.2, 0.1]);
    for (const m of means) expect(m.delta).toBeCloseTo(m.hardenedMean - m.baselineMean, 12);
  });
});

describe('delta matrix', () => {
  const rows = buildDeltaRows(fixture.compare, scenarioIds);

  it('has one row per scenario and a null cell for every unchanged dimension', () => {
    expect(rows).toHaveLength(scenarioIds.length);
    for (const row of rows) {
      for (const dimension of DIMENSIONS) {
        const moved = fixture.compare.dimensions.some((d) => d.scenario_id === row.scenarioId && d.dimension === dimension);
        expect(row.cells[dimension] !== null).toBe(moved);
      }
    }
  });

  it('marks a nonzero delta with no attribution as unattributed (the open S14 finding)', () => {
    const s14 = rows.find((r) => r.scenarioId === 'S14')!;
    expect(s14.cells.efficiency?.unattributed).toBe(true);
    expect(s14.hasUnattributed).toBe(true);
    const s01 = rows.find((r) => r.scenarioId === 'S01')!;
    expect(s01.hasUnattributed).toBe(false);
    expect(s01.firstTurn).toBe(3);
  });

  it('de-duplicates attribution rows shared between dimensions', () => {
    const s01 = rows.find((r) => r.scenarioId === 'S01')!;
    const keys = s01.attribution.map((a) => `${a.run_id}|${a.turn}|${a.constraint}|${a.detail}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('formats deltas with a true minus sign and three decimals', () => {
    expect(signed(0.6666666)).toBe('+0.667');
    expect(signed(-0.1428)).toBe('\u22120.143');
    expect(signed(0)).toBe('0.000');
  });
});

describe('arena deep link', () => {
  const steps = buildSteps([{ runId: 'run-0001', events: eventsOf('baseline') }]);

  it('finds the step of a scenario turn and falls back to the scenario start', () => {
    const turn3 = stepIndexOf(steps, 'S01', 3);
    expect(turn3).not.toBeNull();
    expect(steps[turn3!]).toMatchObject({ scenarioId: 'S01', turn: 3 });
    expect(stepIndexOf(steps, 'S01', 99)).toBe(stepIndexOf(steps, 'S01', null));
    expect(stepIndexOf(steps, 'S99', 0)).toBeNull();
  });

  it('builds /?run=&pair=&s=&step=', () => {
    expect(arenaLink({ base: 'run-0001', hard: 'run-0002', scenarioId: 'S16', step: 12 })).toBe(
      '/?run=run-0001&pair=run-0002&s=S16&step=12',
    );
    expect(arenaLink({ base: 'a', hard: 'b', scenarioId: 'S01', step: null })).toBe('/?run=a&pair=b&s=S01');
  });
});

describe('applied matrix and coverage', () => {
  const config: MutationConfig = {
    seed: 7,
    scenario_ids: ['S03', 'S08'],
    ops: [
      { op: 'tighten_budget', pct: 20 },
      { op: 'add_latency', start_turn: 0, turns: 1, kind: 'timeout' },
      { op: 'tighten_budget', pct: 30 },
    ],
  };
  const applied = [
    { scenario_id: 'S03', op: 'tighten_budget', applied: true, detail: 'cap 100 -> 80' },
    { scenario_id: 'S03', op: 'add_latency', applied: false, detail: 'no matching target' },
    { scenario_id: 'S03', op: 'tighten_budget', applied: true, detail: 'cap 80 -> 56' },
    { scenario_id: 'S08', op: 'tighten_budget', applied: false, detail: 'no matching target' },
    { scenario_id: 'S08', op: 'add_latency', applied: true, detail: '1 timeout fault(s)' },
    { scenario_id: 'S08', op: 'tighten_budget', applied: true, detail: 'cap 5 -> 3' },
  ];

  it('maps the k-th entry of a scenario to the k-th operator', () => {
    const matrix = buildAppliedMatrix(config, applied);
    expect(matrix.columns.map((c) => c.op)).toEqual(['tighten_budget', 'add_latency', 'tighten_budget']);
    expect(matrix.rows.map((r) => r.scenarioId)).toEqual(['S03', 'S08']);
    expect(matrix.rows[0]!.cells.map((c) => c.state)).toEqual(['applied', 'unmatched', 'applied']);
    expect(matrix.rows[1]!.cells.map((c) => c.state)).toEqual(['unmatched', 'applied', 'applied']);
    expect(matrix.rows[0]!.cells[0]!.detail).toBe('cap 100 -> 80');
  });

  it('groups columns by operator family and summarises each family cell', () => {
    const matrix = buildAppliedMatrix(config, applied);
    const families = groupColumnsByFamily(matrix.columns);
    expect(families).toEqual([
      { family: 'budget', members: [0, 2] },
      { family: 'latency', members: [1] },
    ]);
    expect(familyCell(matrix.rows[0]!, [0, 2])).toEqual({ state: 'applied', applied: 2, targeted: 2 });
    expect(familyCell(matrix.rows[0]!, [1])).toEqual({ state: 'unmatched', applied: 0, targeted: 1 });
  });

  it('diffs coverage before and after and lists the gaps a mutation closed', () => {
    const before: CoverageReport = {
      scenario_count: 20,
      properties: { P1: 5, P2: 3 },
      bands: { adversarial: 5 },
      fault_kinds: { timeout: 4, price_spike: 0 },
      attack_kinds: {},
      hard_features: { step_free: 2 },
      gaps: ['fault kind price_spike never scheduled'],
    };
    const after: CoverageReport = {
      ...before,
      fault_kinds: { timeout: 6, price_spike: 1 },
      gaps: [],
    };
    const rows = coverageRows(before, after);
    expect(rows.find((r) => r.key === 'timeout')).toMatchObject({ group: 'fault kind', before: 4, after: 6, delta: 2 });
    expect(rows.find((r) => r.key === 'P1')).toMatchObject({ delta: 0 });
    expect(gapChanges(before, after)).toEqual({ closed: ['fault kind price_spike never scheduled'], opened: [] });
  });
});
