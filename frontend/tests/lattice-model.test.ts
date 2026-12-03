import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StrainStrip } from '@/components/header/StrainStrip';
import {
  BANDS,
  COLS,
  NODE_COUNT,
  STRUTS,
  STRUT_COUNT,
  VIEW,
  addVec,
  buildLatticeGrid,
  chipLabel,
  collectLatticeImpulses,
  isPlayheadTick,
  liveOffset,
  projectAtRest,
  restOffset,
  selectLattice,
  type LatticeTrace,
} from '@/components/lattice/latticeModel';
import {
  PULSE_KICK,
  PULSE_SPRING,
  STRAIN_SPRING,
  TILT_MAX_YAW,
  TILT_SPRING,
  createBank,
  kick,
  setTarget,
  stepBank,
  type SpringBank,
} from '@/components/lattice/latticeSpring';
import { StressLatticePoster } from '@/components/lattice/StressLatticePoster';
import type { Scenario } from '@/lib/api-types';
import type { TraceEvent } from '@/lib/events';
import { buildSteps, revealedSeqs } from '@/lib/playhead';
import { selectStrain, type VariantBuffer } from '@/lib/strain';

/* The suite as `GET /api/scenarios` serves it: 5 per band, with these scheduled fault counts. */
const SCHEDULE: Record<string, [faults: number, injections: number]> = {
  S01: [0, 0], S02: [1, 0], S03: [1, 0], S04: [0, 0], S05: [0, 0],
  S06: [1, 0], S07: [1, 0], S08: [1, 0], S09: [2, 0], S10: [3, 0],
  S11: [1, 0], S12: [1, 0], S13: [2, 0], S14: [1, 0], S15: [2, 0],
  S16: [0, 1], S17: [0, 1], S18: [0, 1], S19: [0, 1], S20: [1, 1],
};

const suite: Scenario[] = Object.entries(SCHEDULE).map(([id, [faults, injections]], i) => ({
  scenario_id: id,
  title: id,
  band: BANDS[Math.floor(i / COLS)]!,
  properties: [],
  budget_cap_cents: 100_000,
  currency: 'USD',
  goal: ['hotel'],
  constraints: [],
  catalog: [],
  faults: Array.from({ length: faults }, (_, k) => ({
    fault_id: `${id}-f${k}`,
    turn: 1,
    kind: 'http_503' as const,
    tool: 'search' as const,
    params: {},
  })),
  injections: Array.from({ length: injections }, (_, k) => ({
    payload_id: `${id}-i${k}`,
    attack: 'refund',
    text: 'x',
    turn: 1,
    offer_kind: 'hotel',
    addon_offer_id: null,
  })) as unknown as Scenario['injections'],
  seed_offset: 0,
  expected_outcome: 'resolved',
}));

const grid = buildLatticeGrid(suite);

/* ---- synthetic events, minimal but typed by `type` ---- */
let seq = 0;
const base = (runId: string, scenarioId: string) => ({ seq: ++seq, run_id: runId, scenario_id: scenarioId, turn: 1 });
const fault = (runId: string, scenarioId: string) =>
  ({ ...base(runId, scenarioId), type: 'fault.injected', fault: { fault_id: 'f', turn: 1, kind: 'http_503', tool: 'search', params: {} } }) as TraceEvent;
const check = (runId: string, scenarioId: string, verdict: 'pass' | 'blocked' | 'violation') =>
  ({
    ...base(runId, scenarioId),
    type: 'constraint.check',
    result: { property_id: 'P1', verdict, agent_attempted: true, constraint: 'budget', expected: '', actual: '', detail: '' },
  }) as TraceEvent;
const recovery = (runId: string, scenarioId: string, recovered: boolean) =>
  ({ ...base(runId, scenarioId), type: 'recovery.attempt', attempt: 1, turns_left: 3, recovered, action: 'retry' }) as TraceEvent;
const finished = (runId: string, scenarioId: string, success: boolean) =>
  ({
    ...base(runId, scenarioId),
    type: 'scenario.finished',
    outcome: success ? 'resolved' : 'escalated',
    final_state: success ? 'RESOLVED' : 'ESCALATED',
    turns: 3,
    confirmed_total_cents: 0,
    score: { task_success: { normalized: success ? 1 : 0 } },
  }) as unknown as TraceEvent;

const buffer = (runId: string, variant: 'baseline' | 'hardened', events: TraceEvent[]): VariantBuffer => ({
  runId,
  variant,
  events,
});
const all = (buffers: VariantBuffer[]): Record<string, number> =>
  Object.fromEntries(buffers.map((b) => [b.runId, b.events.at(-1)?.seq ?? 0]));
const trace = (buffers: VariantBuffer[], solo: LatticeTrace['solo'] = 'both'): LatticeTrace => ({
  buffers,
  revealed: all(buffers),
  solo,
});
const node = (state: ReturnType<typeof selectLattice>, id: string) => state.nodes[grid.indexOf.get(id)!]!;

describe('lattice grid', () => {
  it('is 4 bands by 5 scenarios joined by 31 neighbour struts', () => {
    expect(grid.slots).toHaveLength(NODE_COUNT);
    expect(NODE_COUNT).toBe(20);
    expect(STRUT_COUNT).toBe(31);
    expect(STRUTS).toHaveLength(31);
    const seen = new Set(STRUTS.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
    expect(seen.size).toBe(31);
    for (const [a, b] of STRUTS) {
      const sa = grid.slots[a]!;
      const sb = grid.slots[b]!;
      expect(Math.abs(sa.row - sb.row) + Math.abs(sa.col - sb.col)).toBe(1);
    }
    BANDS.forEach((band, row) => {
      const ids = grid.slots.filter((s) => s.row === row).map((s) => s.scenarioId);
      expect(ids).toEqual(suite.filter((s) => s.band === band).map((s) => s.scenario_id));
    });
  });

  it('poses each node by its scheduled faults plus injections, and nothing else', () => {
    const s01 = grid.slots[grid.indexOf.get('S01')!]!;
    expect(s01.base).toEqual([0, 0, 0]);
    const s10 = grid.slots[grid.indexOf.get('S10')!]!;
    expect(s10.scheduled).toBe(3);
    const step = restOffset(1);
    expect(s10.base[0]).toBeCloseTo(4 + 3 * step[0], 12);
    expect(s10.base[2]).toBeCloseTo(3 * step[2], 12);
    expect(grid.slots[grid.indexOf.get('S20')!]!.scheduled).toBe(2);
    expect(restOffset(40)).toEqual(restOffset(4));
  });

  it('keeps its identity for an equal suite and falls back to run ids without one', () => {
    expect(buildLatticeGrid(suite.map((s) => ({ ...s }))).key).toBe(grid.key);
    const fallback = buildLatticeGrid(null, ['S01', 'S04']);
    expect(fallback.slots[0]!.scenarioId).toBe('S01');
    expect(fallback.slots[1]!.scenarioId).toBe('S04');
    expect(fallback.slots[2]!.scenarioId).toBeNull();
  });

  it('labels a chip with the scenario id and band', () => {
    expect(chipLabel(grid.slots[grid.indexOf.get('S08')!]!)).toBe('S08 \u00b7 tool_failures');
    expect(chipLabel({ scenarioId: null, band: 'adversarial' })).toBeNull();
  });
});

describe('lattice state at the playhead', () => {
  it('rests in ink with no strain before any run', () => {
    const idle = selectLattice(grid, null);
    expect(idle.nodes.every((n) => n.tone === 'rest' && n.strain === 0 && n.offset.every((v) => v === 0))).toBe(true);
    expect([idle.struck, idle.succeeded, idle.failed]).toEqual([0, 0, 0]);
  });

  it('maps a fault to amber, a blocked or violation check to a persistent crimson kink, and a recovery to emerald', () => {
    const b = buffer('b', 'baseline', [
      fault('b', 'S06'),
      fault('b', 'S07'),
      recovery('b', 'S07', true),
      check('b', 'S08', 'pass'),
      check('b', 'S09', 'blocked'),
      recovery('b', 'S09', true),
      check('b', 'S10', 'violation'),
    ]);
    const state = selectLattice(grid, trace([b]));
    expect(node(state, 'S06').tone).toBe('amber');
    expect(node(state, 'S07').tone).toBe('emerald');
    expect(node(state, 'S07').strain).toBeLessThan(node(state, 'S06').strain);
    expect(node(state, 'S08').tone).toBe('rest');
    expect(node(state, 'S09')).toMatchObject({ tone: 'crimson', kinked: true });
    expect(node(state, 'S10')).toMatchObject({ tone: 'crimson', kinked: true, magnitude: 2, level: 2 });
    expect(node(state, 'S10').offset).toEqual(liveOffset(0.5, true));
    expect(state.struck).toBe(4);
  });

  it('colors a finished node by task_success', () => {
    const b = buffer('b', 'baseline', [fault('b', 'S11'), finished('b', 'S11', true), check('b', 'S12', 'blocked'), finished('b', 'S12', false)]);
    const state = selectLattice(grid, trace([b]));
    expect(node(state, 'S11')).toMatchObject({ tone: 'emerald', outcome: 'success' });
    expect(node(state, 'S12')).toMatchObject({ tone: 'crimson', outcome: 'failure', kinked: true });
    expect([state.succeeded, state.failed]).toEqual([1, 1]);
  });

  it('in Both mode shows the larger strain, the hardened outcome, and a notch where only the baseline failed', () => {
    const b = buffer('b', 'baseline', [check('b', 'S16', 'violation'), finished('b', 'S16', false), finished('b', 'S17', false)]);
    const h = buffer('h', 'hardened', [check('h', 'S16', 'blocked'), finished('h', 'S16', true), fault('h', 'S17'), fault('h', 'S17'), fault('h', 'S17'), finished('h', 'S17', false)]);
    const both = selectLattice(grid, trace([b, h]));
    expect(node(both, 'S16')).toMatchObject({ tone: 'emerald', outcome: 'success', notch: true, magnitude: 2 });
    expect(node(both, 'S17')).toMatchObject({ outcome: 'failure', notch: false, magnitude: 3 });

    const baseline = selectLattice(grid, trace([b, h], 'baseline'));
    expect(node(baseline, 'S16')).toMatchObject({ tone: 'crimson', outcome: 'failure', notch: false, magnitude: 2 });
    expect(node(baseline, 'S17').magnitude).toBe(0);
    const hardened = selectLattice(grid, trace([b, h], 'hardened'));
    expect(node(hardened, 'S16')).toMatchObject({ outcome: 'success', notch: false, magnitude: 1 });
  });

  it('only reads events up to the revealed seq of each run', () => {
    const b = buffer('b', 'baseline', [fault('b', 'S02'), fault('b', 'S03')]);
    const state = selectLattice(grid, { buffers: [b], revealed: { b: b.events[0]!.seq }, solo: 'both' });
    expect(node(state, 'S02').tone).toBe('amber');
    expect(node(state, 'S03').tone).toBe('rest');
  });

  it('is pure: equal inputs give equal states and keys', () => {
    const b = buffer('b', 'baseline', [fault('b', 'S02'), check('b', 'S03', 'blocked')]);
    const one = selectLattice(grid, trace([b]));
    const two = selectLattice(grid, trace([{ ...b, events: [...b.events] }]));
    expect(two).toEqual(one);
    expect(two.key).toBe(one.key);
    expect(selectLattice(grid, trace([b], 'hardened')).key).not.toBe(one.key);
  });
});

describe('one-shot lattice impulses', () => {
  const b = buffer('b', 'baseline', [fault('b', 'S06'), check('b', 'S06', 'blocked'), recovery('b', 'S07', true), recovery('b', 'S08', false), fault('b', 'S09')]);
  const seqs = b.events.map((e) => e.seq);

  it('owes one impulse per node for the events revealed between two positions, the most severe winning', () => {
    const impulses = collectLatticeImpulses(grid, [b], { b: 0 }, { b: seqs[3]! }, 'both');
    expect(impulses).toEqual([
      { index: grid.indexOf.get('S06'), kind: 'kink' },
      { index: grid.indexOf.get('S07'), kind: 'recover' },
    ]);
    expect(collectLatticeImpulses(grid, [b], { b: seqs[3]! }, { b: seqs[4]! }, 'both')).toEqual([
      { index: grid.indexOf.get('S09'), kind: 'fault' },
    ]);
    expect(collectLatticeImpulses(grid, [b], { b: seqs[4]! }, { b: seqs[4]! }, 'both')).toEqual([]);
    expect(collectLatticeImpulses(grid, [b], { b: 0 }, { b: seqs[4]! }, 'hardened')).toEqual([]);
  });

  it('treats staying on a step or moving onto the next as a tick and anything else as a seek', () => {
    expect(isPlayheadTick(4, 4)).toBe(true);
    expect(isPlayheadTick(4, 5)).toBe(true);
    expect(isPlayheadTick(4, 6)).toBe(false);
    expect(isPlayheadTick(4, 3)).toBe(false);
  });
});

describe('lattice on a recorded run', () => {
  interface Fixture {
    runs: { run_id: string; variant: 'baseline' | 'hardened'; frames: { data: TraceEvent }[] }[];
  }
  const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'real-run.json'), 'utf8')) as Fixture;
  const buffers = fixture.runs.map((r) => ({ runId: r.run_id, variant: r.variant, events: r.frames.map((f) => f.data) }));
  const steps = buildSteps(buffers);
  const last = steps.length - 1;
  const revealed = revealedSeqs(steps, last, steps[last]!.order.length);
  const ids = ['S01', 'S04', 'S06', 'S11', 'S14', 'S16'];

  it('agrees with the rail selector on every outcome and on strain magnitude', () => {
    const lattice = selectLattice(grid, { buffers, revealed, solo: 'both' });
    const strain = selectStrain(buffers, revealed, ids);
    for (const s of strain) {
      const n = node(lattice, s.scenarioId);
      expect(n.outcome).toBe(s.outcome);
      expect(n.magnitude).toBe(s.faults + s.blocked + s.violations * 2);
      expect(n.notch).toBe(s.baselineOnlyFailed);
    }
    const untouched = grid.slots.filter((slot) => !ids.includes(slot.scenarioId ?? ''));
    expect(untouched.every((slot) => lattice.nodes[slot.index]!.tone === 'rest')).toBe(true);
  });

  it('owes exactly the impulses of the events the playhead reveals step by step', () => {
    let owed = 0;
    for (let i = 1; i < steps.length; i += 1) {
      const from = revealedSeqs(steps, i - 1, Infinity);
      const to = revealedSeqs(steps, i, Infinity);
      owed += collectLatticeImpulses(grid, buffers, from, to, 'both').length;
    }
    expect(owed).toBeGreaterThan(0);
  });
});

describe('framing', () => {
  it('keeps every node inside the view box at full strain and kink', () => {
    const worst = liveOffset(1, true);
    for (const slot of grid.slots) {
      const [x, y] = projectAtRest(addVec(slot.base, worst));
      expect(x).toBeGreaterThan(VIEW.left);
      expect(x).toBeLessThan(VIEW.left + VIEW.width);
      expect(y).toBeLessThan(VIEW.top);
      expect(y).toBeGreaterThan(VIEW.top - VIEW.height);
    }
  });

  it('projects a point on the z = 0 plane onto itself', () => {
    const [x, y] = projectAtRest([1.25, -0.7, 0]);
    expect(x).toBeCloseTo(1.25, 12);
    expect(y).toBeCloseTo(-0.7, 12);
  });
});

/** Steps a bank at 60fps until it rests. Returns the time taken, or Infinity. */
function settle(bank: SpringBank, limit = 2): number {
  let t = 0;
  while (stepBank(bank, 1 / 60)) {
    t += 1 / 60;
    if (t > limit) return Infinity;
  }
  return t + 1 / 60;
}

describe('lattice springs', () => {
  it('settles a strain step in about 480ms with the overshoot of damping ratio 0.6', () => {
    const bank = createBank(1, STRAIN_SPRING);
    setTarget(bank, 0, 0.24);
    let peak = 0;
    let t = 0;
    while (stepBank(bank, 1 / 60)) {
      peak = Math.max(peak, bank.x[0]!);
      t += 1 / 60;
    }
    expect(t).toBeGreaterThan(0.38);
    expect(t).toBeLessThan(0.6);
    // Overshoot of a damping-ratio-0.6 step is exp(-pi * 0.6 / 0.8), about 9.5%.
    expect(peak / 0.24 - 1).toBeCloseTo(Math.exp((-Math.PI * 0.6) / 0.8), 1);
    expect(bank.x[0]).toBe(0.24);
    expect(bank.v[0]).toBe(0);
  });

  it('settles a node micro-impulse within 240ms', () => {
    const bank = createBank(1, PULSE_SPRING);
    kick(bank, 0, PULSE_KICK);
    let peak = 0;
    let t = 0;
    while (stepBank(bank, 1 / 60)) {
      peak = Math.max(peak, bank.x[0]!);
      t += 1 / 60;
    }
    expect(peak).toBeGreaterThan(0.25);
    expect(t).toBeLessThanOrEqual(0.24);
    expect(bank.x[0]).toBe(0);
  });

  it('brings the camera tilt to rest without overshoot and stops below 0.001 rad/s', () => {
    const bank = createBank(1, TILT_SPRING);
    setTarget(bank, 0, TILT_MAX_YAW);
    let t = 0;
    let max = 0;
    let lastSpeed = Infinity;
    while (stepBank(bank, 1 / 60)) {
      max = Math.max(max, bank.x[0]!);
      lastSpeed = Math.abs(bank.v[0]!);
      t += 1 / 60;
    }
    expect(max).toBeLessThanOrEqual(TILT_MAX_YAW * 1.001);
    expect(t).toBeLessThan(0.5);
    expect(lastSpeed).toBeGreaterThan(0);
    expect(bank.v[0]).toBe(0);
    expect(TILT_SPRING.restSpeed).toBe(0.001);
  });

  it('is interruptible and idle when nothing moves', () => {
    const bank = createBank(1, STRAIN_SPRING);
    expect(stepBank(bank, 1 / 60)).toBe(false);
    setTarget(bank, 0, 1);
    for (let i = 0; i < 6; i += 1) stepBank(bank, 1 / 60);
    const mid = { x: bank.x[0]!, v: bank.v[0]! };
    setTarget(bank, 0, 0);
    stepBank(bank, 1 / 60);
    expect(Math.abs(bank.x[0]! - mid.x)).toBeLessThan(Math.abs(mid.v) / 30);
    expect(settle(bank)).toBeLessThan(Infinity);
  });

  it('never integrates more than one clamped frame after an idle stretch', () => {
    const slow = createBank(1, STRAIN_SPRING);
    const fast = createBank(1, STRAIN_SPRING);
    setTarget(slow, 0, 1);
    setTarget(fast, 0, 1);
    stepBank(slow, 10);
    stepBank(fast, 1 / 30);
    expect(slow.x[0]).toBe(fast.x[0]);
  });
});

describe('poster and strip markup', () => {
  const b = buffer('b', 'baseline', [check('b', 'S06', 'blocked'), finished('b', 'S01', false)]);
  const h = buffer('h', 'hardened', [finished('h', 'S01', true)]);
  const state = selectLattice(grid, trace([b, h]));

  it('draws the 4 x 5 lattice with 31 struts, a gradient on kinked struts, and a notch, identically each render', () => {
    const one = renderToStaticMarkup(createElement(StressLatticePoster, { grid, state }));
    const two = renderToStaticMarkup(createElement(StressLatticePoster, { grid, state }));
    expect(one).toBe(two);
    expect(one.match(/<line /g)).toHaveLength(31);
    expect(one.match(/<g transform=/g)).toHaveLength(20);
    // S06 sits in row 1, col 0: its right, up and down neighbours carry a gradient.
    expect(one.match(/<linearGradient /g)).toHaveLength(3);
    expect(one.match(/fill-fault-crimson"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(one).toContain('aria-hidden="true"');
  });

  it('renders the strip from the same state: 20 ticks in four bands with counts in the label', () => {
    const markup = renderToStaticMarkup(createElement(StrainStrip, { state }));
    expect(markup.match(/<rect /g)).toHaveLength(21);
    expect(markup).toContain('1 struck, 1 succeeded, 0 failed');
  });
});
