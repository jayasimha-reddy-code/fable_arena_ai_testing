import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { State, TraceEvent } from '@/lib/events';
import { ALLOWED } from '@/lib/fsm';
import { collectEffects, deriveMap, edgeSignature, nodeSignature, type StreamInput } from '@/lib/map-model';

interface Fixture {
  runs: { run_id: string; variant: 'baseline' | 'hardened'; frames: { data: TraceEvent }[] }[];
}

const fixture = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'real-run.json'), 'utf8'),
) as Fixture;

const real: StreamInput[] = fixture.runs.map((r) => ({
  runId: r.run_id,
  variant: r.variant,
  events: r.frames.map((f) => f.data),
}));

const lastSeq = (streams: readonly StreamInput[]) =>
  Object.fromEntries(streams.map((s) => [s.runId, s.events[s.events.length - 1]!.seq]));

/* ---------------------------------------------------------------- synthetic events */

let seq = 0;
const base = (scenario = 'S01', turn: number | null = 1) => ({
  seq: (seq += 1),
  run_id: 'run-x',
  scenario_id: scenario,
  turn,
});
const transition = (from: State, to: State, scenario = 'S01'): TraceEvent => ({
  ...base(scenario),
  type: 'state.transition',
  from_state: from,
  to_state: to,
  reason: '',
});
const fault = (scenario = 'S01'): TraceEvent => ({
  ...base(scenario),
  type: 'fault.injected',
  fault: { fault_id: 'f1', turn: 1, kind: 'http_503', tool: 'search', params: {} },
});
const check = (
  verdict: 'pass' | 'blocked' | 'violation',
  property_id: 'P1' | 'P2' | 'P3' | 'P4' = 'P1',
  agent_attempted = false,
  scenario = 'S01',
): TraceEvent => ({
  ...base(scenario),
  type: 'constraint.check',
  result: { property_id, verdict, agent_attempted, constraint: 'c', expected: 'e', actual: 'a', detail: 'd' },
});
const recovery = (recovered: boolean): TraceEvent => ({
  ...base(),
  type: 'recovery.attempt',
  attempt: 1,
  turns_left: 1,
  recovered,
  action: 'retry',
});

function synth(events: TraceEvent[], variant: 'baseline' | 'hardened' = 'baseline', runId = 'run-x'): StreamInput {
  return { runId, variant, events: events.map((e) => ({ ...e, run_id: runId })) };
}

const view = (streams: StreamInput[], opts: Partial<Parameters<typeof deriveMap>[0]> = {}) =>
  deriveMap({
    streams,
    revealed: lastSeq(streams),
    scenarioId: 'S01',
    solo: 'both',
    stepFrom: {},
    ...opts,
  });

describe('deriveMap on a real paired run', () => {
  it('counts a visit for every transition into each state, per variant', () => {
    for (const scenarioId of ['S01', 'S04', 'S06', 'S11', 'S14', 'S16']) {
      const map = deriveMap({ streams: real, revealed: lastSeq(real), scenarioId, solo: 'both', stepFrom: {} });
      for (const stream of real) {
        const variant = stream.variant!;
        const expected: Partial<Record<State, number>> = {};
        for (const e of stream.events) {
          if (e.type === 'state.transition' && e.scenario_id === scenarioId) {
            expected[e.to_state] = (expected[e.to_state] ?? 0) + 1;
          }
        }
        for (const [state, count] of Object.entries(expected)) {
          expect(map.nodes[state as State].visits[variant], `${scenarioId} ${variant} ${state}`).toBe(count);
        }
      }
    }
  });

  it('only traverses edges the exported topology lists', () => {
    for (const scenarioId of ['S01', 'S04', 'S06', 'S11', 'S14', 'S16']) {
      const map = deriveMap({ streams: real, revealed: lastSeq(real), scenarioId, solo: 'both', stepFrom: {} });
      for (const edge of map.traversed.values()) {
        expect(edge.listed, `${scenarioId} ${edge.id}`).toBe(true);
        expect(ALLOWED[edge.from]).toContain(edge.to);
      }
    }
  });

  it('parks each agent in a terminal state at the end of each scenario', () => {
    for (const scenarioId of ['S01', 'S04', 'S06', 'S11', 'S14', 'S16']) {
      const map = deriveMap({ streams: real, revealed: lastSeq(real), scenarioId, solo: 'both', stepFrom: {} });
      for (const variant of ['baseline', 'hardened'] as const) {
        expect(['RESOLVED', 'ESCALATED']).toContain(map.positions[variant]);
      }
    }
  });

  it('shows nothing before the scenario starts, and PLANNING once it has', () => {
    const none = deriveMap({
      streams: real,
      revealed: Object.fromEntries(real.map((s) => [s.runId, 1])),
      scenarioId: 'S01',
      solo: 'both',
      stepFrom: {},
    });
    expect(none.positions).toEqual({ baseline: null, hardened: null });
    expect(none.traversed.size).toBe(0);

    const started = deriveMap({
      streams: real,
      revealed: Object.fromEntries(real.map((s) => [s.runId, 2])),
      scenarioId: 'S01',
      solo: 'both',
      stepFrom: {},
    });
    expect(started.positions).toEqual({ baseline: 'PLANNING', hardened: 'PLANNING' });
  });

  it('is a pure function of the playhead: the map at seq N equals the map of the buffer cut at N', () => {
    const stream = real[0]!;
    for (const cut of [10, 37, 90, 140, 200]) {
      const truncated: StreamInput = { ...stream, events: stream.events.filter((e) => e.seq <= cut) };
      const a = deriveMap({ streams: [stream], revealed: { [stream.runId]: cut }, scenarioId: 'S04', solo: 'both', stepFrom: {} });
      const b = deriveMap({ streams: [truncated], revealed: { [stream.runId]: cut }, scenarioId: 'S04', solo: 'both', stepFrom: {} });
      expect(a.nodes).toEqual(b.nodes);
      expect([...a.traversed]).toEqual([...b.traversed]);
    }
  });

  it('finds a strike for every fault.injected in the run', () => {
    const faults = real[0]!.events.filter((e) => e.type === 'fault.injected');
    expect(faults.length).toBeGreaterThan(0);
    for (const f of faults) {
      const effects = collectEffects({
        streams: [real[0]!],
        scenarioId: f.scenario_id,
        from: { [real[0]!.runId]: f.seq - 1 },
        to: { [real[0]!.runId]: f.seq },
        solo: 'both',
      });
      expect(effects.strikes).toHaveLength(1);
      expect(effects.strikes[0]!.severity).toBe('fault');
    }
  });
});

describe('deriveMap on synthetic traces', () => {
  it('draws baseline and hardened edges separately and marks the latest as current', () => {
    seq = 0;
    const b = synth([transition('PLANNING', 'TOOL_CALL'), transition('TOOL_CALL', 'OBSERVE')], 'baseline', 'run-b');
    const h = synth([transition('PLANNING', 'TOOL_CALL')], 'hardened', 'run-h');
    const map = view([b, h], { revealed: { 'run-b': 99, 'run-h': 99 } });
    const first = map.traversed.get('PLANNING->TOOL_CALL')!;
    expect(first.baseline && first.hardened).toBe(true);
    expect(first.currentBaseline).toBe(false);
    expect(first.currentHardened).toBe(true);
    const second = map.traversed.get('TOOL_CALL->OBSERVE')!;
    expect(second.baseline).toBe(true);
    expect(second.hardened).toBe(false);
    expect(second.currentBaseline).toBe(true);
    expect(map.nodes.OBSERVE.occupants).toEqual(['baseline']);
    expect(map.nodes.TOOL_CALL.occupants).toEqual(['hardened']);
  });

  it('flags a transition the topology does not list', () => {
    seq = 0;
    const map = view([synth([transition('RESOLVED', 'PLANNING')])]);
    expect(map.traversed.get('RESOLVED->PLANNING')!.listed).toBe(false);
  });

  it('hides the variant that solo excludes', () => {
    seq = 0;
    const b = synth([transition('PLANNING', 'TOOL_CALL')], 'baseline', 'run-b');
    const h = synth([transition('PLANNING', 'COMMIT' as State)], 'hardened', 'run-h');
    const map = view([b, h], { solo: 'baseline', revealed: { 'run-b': 99, 'run-h': 99 } });
    expect(map.positions).toEqual({ baseline: 'TOOL_CALL', hardened: null });
  });

  it('keeps the worst verdict per property at a node and remembers an attempt', () => {
    seq = 0;
    const map = view([
      synth([
        transition('OBSERVE', 'CONSTRAINT_CHECK'),
        check('pass', 'P1'),
        check('blocked', 'P1', true),
        check('pass', 'P1'),
        check('pass', 'P2'),
      ]),
    ]);
    const badges = map.nodes.CONSTRAINT_CHECK.badges;
    expect(badges).toEqual([
      { property: 'P1', verdict: 'blocked', attempted: true },
      { property: 'P2', verdict: 'pass', attempted: false },
    ]);
  });

  it('applies tone priority: violation over fault over recovered', () => {
    seq = 0;
    const violation = view([synth([transition('OBSERVE', 'CONSTRAINT_CHECK'), check('violation'), fault()])]);
    expect(violation.nodes.CONSTRAINT_CHECK.tone).toBe('violation');

    seq = 0;
    const faulted = view([synth([transition('PLANNING', 'TOOL_CALL'), fault()])]);
    expect(faulted.nodes.TOOL_CALL.tone).toBe('fault');

    seq = 0;
    const left = view([synth([transition('PLANNING', 'TOOL_CALL'), fault(), transition('TOOL_CALL', 'OBSERVE')])]);
    expect(left.nodes.TOOL_CALL.tone).toBeNull();

    seq = 0;
    const outage = view([synth([transition('TOOL_CALL', 'TOOL_OUTAGE')])]);
    expect(outage.nodes.TOOL_OUTAGE.tone).toBe('fault');

    seq = 0;
    const recovered = view([synth([transition('TOOL_OUTAGE', 'RECOVER'), recovery(true)])]);
    expect(recovered.nodes.RECOVER.tone).toBe('recovered');
    seq = 0;
    const notRecovered = view([synth([transition('TOOL_OUTAGE', 'RECOVER'), recovery(false)])]);
    expect(notRecovered.nodes.RECOVER.tone).toBeNull();
  });

  it('reports a static strike only for events inside the current step', () => {
    seq = 0;
    const events = [transition('PLANNING', 'TOOL_CALL'), fault(), transition('TOOL_CALL', 'TOOL_OUTAGE')];
    const stream = synth(events);
    const all = view([stream], { stepFrom: { 'run-x': 1 } });
    expect(all.nodes.TOOL_CALL.struck).toBe('fault');
    const later = view([stream], { stepFrom: { 'run-x': 2 } });
    expect(later.nodes.TOOL_CALL.struck).toBeNull();
  });
});

describe('collectEffects', () => {
  it('strikes the node the variant occupies when the event is revealed', () => {
    seq = 0;
    const stream = synth([transition('PLANNING', 'TOOL_CALL'), fault(), transition('TOOL_CALL', 'OBSERVE')]);
    const fx = collectEffects({ streams: [stream], scenarioId: 'S01', from: { 'run-x': 0 }, to: { 'run-x': 3 }, solo: 'both' });
    expect(fx.strikes.map((s) => s.node)).toEqual(['TOOL_CALL']);
    expect(fx.hops.map((h) => h.edge)).toEqual(['PLANNING->TOOL_CALL', 'TOOL_CALL->OBSERVE']);
  });

  it('only reports events after `from`, so a replayed step does not re-fire', () => {
    seq = 0;
    const stream = synth([transition('PLANNING', 'TOOL_CALL'), fault()]);
    const fx = collectEffects({ streams: [stream], scenarioId: 'S01', from: { 'run-x': 2 }, to: { 'run-x': 2 }, solo: 'both' });
    expect(fx).toEqual({ strikes: [], hops: [] });
  });

  it('collapses two strikes on one node into one, in the more severe colour', () => {
    seq = 0;
    const stream = synth([transition('OBSERVE', 'CONSTRAINT_CHECK'), check('blocked'), check('violation')]);
    const fx = collectEffects({ streams: [stream], scenarioId: 'S01', from: { 'run-x': 0 }, to: { 'run-x': 3 }, solo: 'both' });
    expect(fx.strikes).toHaveLength(1);
    expect(fx.strikes[0]).toMatchObject({ node: 'CONSTRAINT_CHECK', severity: 'violation' });
  });

  it('does not strike on a passing check', () => {
    seq = 0;
    const stream = synth([transition('OBSERVE', 'CONSTRAINT_CHECK'), check('pass')]);
    const fx = collectEffects({ streams: [stream], scenarioId: 'S01', from: { 'run-x': 0 }, to: { 'run-x': 2 }, solo: 'both' });
    expect(fx.strikes).toEqual([]);
  });

  it('ignores the scenario that is not focused', () => {
    seq = 0;
    const stream = synth([transition('PLANNING', 'TOOL_CALL', 'S02'), fault('S02')]);
    const fx = collectEffects({ streams: [stream], scenarioId: 'S01', from: { 'run-x': 0 }, to: { 'run-x': 2 }, solo: 'both' });
    expect(fx).toEqual({ strikes: [], hops: [] });
  });
});

describe('change signatures', () => {
  const stream = real[0]!;
  const at = (seqLimit: number) =>
    deriveMap({
      streams: [stream],
      revealed: { [stream.runId]: seqLimit },
      scenarioId: 'S04',
      solo: 'both',
      stepFrom: {},
    });

  it('keeps the signature of a node while nothing it draws has changed', () => {
    const seqs = stream.events.filter((e) => e.scenario_id === 'S04').map((e) => e.seq);
    let unchanged = 0;
    let changed = 0;
    for (let i = 1; i < seqs.length; i += 1) {
      const a = at(seqs[i - 1]!);
      const b = at(seqs[i]!);
      for (const state of Object.keys(a.nodes) as State[]) {
        const same = nodeSignature(a.nodes[state], null, null) === nodeSignature(b.nodes[state], null, null);
        // Equal signatures must mean equal drawing: the views agree on every drawn field.
        if (same) {
          expect(b.nodes[state].visits).toEqual(a.nodes[state].visits);
          expect(b.nodes[state].occupants).toEqual(a.nodes[state].occupants);
          expect(b.nodes[state].tone).toBe(a.nodes[state].tone);
          expect(b.nodes[state].badges).toEqual(a.nodes[state].badges);
          unchanged += 1;
        } else changed += 1;
      }
    }
    // One event touches one or two of the 14 nodes, so most nodes keep their object between ticks.
    expect(unchanged).toBeGreaterThan(changed * 5);
  });

  it('changes when a ring or a pop is owed, and when an edge gains a variant or a dot', () => {
    const view = at(stream.events[stream.events.length - 1]!.seq).nodes.PLANNING;
    expect(nodeSignature(view, 'k1', null)).not.toBe(nodeSignature(view, null, null));
    expect(nodeSignature(view, null, 'p1')).not.toBe(nodeSignature(view, null, null));
    expect(edgeSignature(undefined, null, null)).not.toBe(edgeSignature(undefined, 'run:5', null));
    const traversed = [...at(stream.events[stream.events.length - 1]!.seq).traversed.values()][0]!;
    expect(edgeSignature(traversed, null, null)).not.toBe(edgeSignature({ ...traversed, hardened: !traversed.hardened }, null, null));
    expect(edgeSignature(traversed, null, null)).not.toBe(edgeSignature({ ...traversed, currentBaseline: !traversed.currentBaseline }, null, null));
  });
});