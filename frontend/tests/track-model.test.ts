import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TraceEvent } from '@/lib/events';
import { buildSteps, revealedSeqs } from '@/lib/playhead';
import {
  LANES,
  columnAtFraction,
  deriveTrack,
  describeCell,
  faultOrigin,
  faultStepIndexes,
  knobFraction,
  laneSignature,
} from '@/lib/track-model';

interface Fixture {
  runs: { run_id: string; variant: 'baseline' | 'hardened'; frames: { data: TraceEvent }[] }[];
}
const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'real-run.json'), 'utf8')) as Fixture;
const streams = fixture.runs.map((r) => ({
  runId: r.run_id,
  variant: r.variant,
  events: r.frames.map((f) => f.data),
}));
const steps = buildSteps(streams);
const everything = revealedSeqs(steps, steps.length - 1, Infinity);

describe('fault origin', () => {
  it('reads scheduled, mutation and chaos from the fault_id prefix', () => {
    expect(faultOrigin('s06-503')).toBe('scheduled');
    expect(faultOrigin('mut-latency-1')).toBe('mutation');
    expect(faultOrigin('chaos-12')).toBe('chaos');
  });
});

describe('turn track lanes', () => {
  it('has the five lanes of the design, in order', () => {
    expect(LANES).toEqual(['state', 'tool', 'fault', 'check', 'outcome']);
  });

  it('is empty before anything is revealed and for no focused scenario', () => {
    expect(deriveTrack({ streams, revealed: {}, scenarioId: 'S06' }).baseline.size).toBe(0);
    expect(deriveTrack({ streams, revealed: everything, scenarioId: null }).hardened.size).toBe(0);
  });

  it('puts the injected fault of S06 on the fault lane for both agents', () => {
    const lanes = deriveTrack({ streams, revealed: everything, scenarioId: 'S06' });
    for (const variant of ['baseline', 'hardened'] as const) {
      const faults = [...lanes[variant].values()].flatMap((cell) => cell.faults);
      expect(faults.length).toBeGreaterThan(0);
      expect(faults.every((f) => f.origin === 'scheduled')).toBe(true);
    }
  });

  it('records a blocked or violating check the baseline attempted', () => {
    const lanes = deriveTrack({ streams, revealed: everything, scenarioId: 'S01' });
    const checks = [...lanes.baseline.values()].flatMap((cell) => cell.checks);
    expect(checks.some((c) => c.verdict === 'blocked' && c.attempted)).toBe(true);
  });

  it('is a pure function of the playhead: fewer revealed events never add marks', () => {
    const first = steps.find((s) => s.scenarioId === 'S01')!.index;
    const early = deriveTrack({ streams, revealed: revealedSeqs(steps, first, 1), scenarioId: 'S01' });
    const late = deriveTrack({ streams, revealed: everything, scenarioId: 'S01' });
    const count = (lanes: ReturnType<typeof deriveTrack>) =>
      [...lanes.baseline.values(), ...lanes.hardened.values()].reduce(
        (n, c) => n + c.states.length + c.tools.length + c.faults.length + c.checks.length + c.outcomes.length,
        0,
      );
    expect(count(early)).toBeLessThan(count(late));
  });

  it('closes a tool call with its result status', () => {
    const lanes = deriveTrack({ streams, revealed: everything, scenarioId: 'S06' });
    const tools = [...lanes.baseline.values()].flatMap((cell) => cell.tools);
    expect(tools.length).toBeGreaterThan(0);
    expect(tools.every((t) => t.status !== 'pending')).toBe(true);
    expect(tools.some((t) => t.status === 'fail')).toBe(true);
  });

  it('describes a cell in words for the accessible name', () => {
    const lanes = deriveTrack({ streams, revealed: everything, scenarioId: 'S06' });
    const cell = [...lanes.baseline.values()].find((c) => c.faults.length > 0)!;
    expect(describeCell(cell, 'fault')).toMatch(/scheduled/);
    expect(describeCell(undefined, 'check')).toBe('nothing yet');
  });
});

describe('scrubber fault marks and knob geometry', () => {
  it('lists the steps where a fault was injected, from the whole buffer', () => {
    const marks = faultStepIndexes(steps, streams);
    expect(marks.length).toBeGreaterThan(0);
    expect(marks).toEqual([...marks].sort((a, b) => a - b));
    for (const index of marks) expect(steps[index]).toBeDefined();
  });

  it('puts the knob at the centre of its column and maps a pointer back to a column', () => {
    expect(knobFraction(4, 0)).toBeCloseTo(0.125);
    expect(knobFraction(4, 3)).toBeCloseTo(0.875);
    expect(knobFraction(0, 0)).toBe(0);
    expect(columnAtFraction(4, 0)).toBe(0);
    expect(columnAtFraction(4, 0.51)).toBe(2);
    expect(columnAtFraction(4, 1)).toBe(3);
    expect(columnAtFraction(4, -0.2)).toBe(0);
    for (let c = 0; c < 5; c += 1) expect(columnAtFraction(5, knobFraction(5, c))).toBe(c);
  });
});

describe('lane signature', () => {
  it('is stable for equal content and changes when the lane gains a mark', () => {
    const turns = steps.filter((s) => s.scenarioId === 'S06').map((s) => s.turn);
    const late = deriveTrack({ streams, revealed: everything, scenarioId: 'S06' });
    const again = deriveTrack({ streams, revealed: everything, scenarioId: 'S06' });
    expect(laneSignature(late, 'fault', ['baseline', 'hardened'], turns)).toBe(
      laneSignature(again, 'fault', ['baseline', 'hardened'], turns),
    );
    const first = steps.find((s) => s.scenarioId === 'S06')!.index;
    const early = deriveTrack({ streams, revealed: revealedSeqs(steps, first, 1), scenarioId: 'S06' });
    expect(laneSignature(early, 'fault', ['baseline', 'hardened'], turns)).not.toBe(
      laneSignature(late, 'fault', ['baseline', 'hardened'], turns),
    );
  });

  it('ignores empty trailing columns', () => {
    const lanes = deriveTrack({ streams, revealed: everything, scenarioId: 'S06' });
    const sig = laneSignature(lanes, 'check', ['hardened'], [0, null, null]);
    expect(sig.split('|')).toHaveLength(3);
    expect(sig.split('|').slice(1)).toEqual(['', '']);
  });
});
