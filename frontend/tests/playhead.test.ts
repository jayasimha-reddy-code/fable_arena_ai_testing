import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TraceEvent } from '@/lib/events';
import { EDGES, EDGE_COUNT, STATES, STATE_COUNT, isListedTransition, nodePosition } from '@/lib/fsm';
import { deriveLifecycle, statusCopy } from '@/lib/lifecycle';
import {
  DEFAULT_SPEED,
  STAGGER_MS,
  STEP_MS,
  buildSteps,
  nextScenarioStart,
  onStepElapsed,
  parseSpeed,
  previousScenarioStart,
  revealedSeqs,
  staggerDelay,
} from '@/lib/playhead';
import { selectStrain } from '@/lib/strain';

interface Fixture {
  runs: { run_id: string; variant: 'baseline' | 'hardened'; frames: { data: TraceEvent }[] }[];
}
const fixture = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'real-run.json'), 'utf8'),
) as Fixture;
const buffers = fixture.runs.map((r) => ({
  runId: r.run_id,
  variant: r.variant,
  events: r.frames.map((f) => f.data),
}));

describe('generated FSM topology', () => {
  it('exports the 14 states and 29 edges of ALLOWED', () => {
    expect(STATES).toHaveLength(14);
    expect(STATE_COUNT).toBe(14);
    expect(EDGES).toHaveLength(29);
    expect(EDGE_COUNT).toBe(29);
  });

  it('lists known edges and rejects unknown ones', () => {
    expect(isListedTransition('PLANNING', 'TOOL_CALL')).toBe(true);
    expect(isListedTransition('RESOLVED', 'PLANNING')).toBe(false);
  });

  it('places every state on both committed layouts', () => {
    for (const state of STATES) {
      expect(nodePosition(state, 'landscape').x).toBeGreaterThanOrEqual(0);
      expect(nodePosition(state, 'portrait').y).toBeGreaterThanOrEqual(0);
    }
    expect(nodePosition('PLANNING', 'landscape')).toEqual({ x: 0, y: 88 });
    expect(nodePosition('RESOLVED', 'landscape')).toEqual({ x: 900, y: 88 });
    expect(nodePosition('ESCALATED', 'portrait')).toEqual({ x: 248, y: 320 });
  });
});

describe('playhead speeds', () => {
  it('uses 640ms, 160ms and 40ms per step with 24, 6 and 0ms stagger; 4x is the default', () => {
    expect(STEP_MS).toEqual({ 1: 640, 4: 160, 16: 40 });
    expect(STAGGER_MS).toEqual({ 1: 24, 4: 6, 16: 0 });
    expect(DEFAULT_SPEED).toBe(4);
    expect(parseSpeed(null)).toBe(4);
    expect(parseSpeed('16')).toBe(16);
    expect(parseSpeed('3')).toBe(4);
  });

  it('caps the stagger so a step finishes revealing within half its duration', () => {
    expect(staggerDelay(1, 4)).toBe(24);
    expect(staggerDelay(4, 4)).toBe(6);
    expect(staggerDelay(4, 20)).toBe(4);
    expect(staggerDelay(16, 20)).toBe(0);
    expect(staggerDelay(1, 1)).toBe(0);
  });
});

describe('shared (scenario, turn) steps', () => {
  const steps = buildSteps(buffers);

  it('orders steps by suite order and turn, and keeps both variants aligned', () => {
    expect(steps[0]?.scenarioId).toBe('S01');
    const ids = [...new Set(steps.map((s) => s.scenarioId))];
    expect(ids).toEqual(['S01', 'S04', 'S06', 'S11', 'S14', 'S16']);
    for (const id of ids) {
      const turns = steps.filter((s) => s.scenarioId === id).map((s) => s.turn);
      expect(turns).toEqual([...turns].sort((a, b) => a - b));
    }
  });

  it('attaches run.started to the first step and run.finished to the last', () => {
    for (const buffer of buffers) {
      const started = buffer.events[0]!;
      const finished = buffer.events.at(-1)!;
      expect(steps[0]?.order).toContainEqual({ runId: buffer.runId, seq: started.seq });
      expect(steps.at(-1)?.order).toContainEqual({ runId: buffer.runId, seq: finished.seq });
    }
  });

  it('places every event of every run in exactly one step', () => {
    for (const buffer of buffers) {
      const placed = steps.flatMap((s) => s.order.filter((o) => o.runId === buffer.runId));
      expect(placed).toHaveLength(buffer.events.length);
    }
  });

  it('reveals everything at the last step and only earlier seqs before it', () => {
    const last = steps.length - 1;
    const all = revealedSeqs(steps, last, steps[last]!.order.length);
    for (const buffer of buffers) expect(all[buffer.runId]).toBe(buffer.events.at(-1)!.seq);
    const early = revealedSeqs(steps, 0, 0);
    expect(Object.values(early).every((n) => n === 0)).toBe(true);
    const mid = revealedSeqs(steps, 3, 0);
    for (const buffer of buffers) expect(mid[buffer.runId] ?? 0).toBeLessThan(buffer.events.at(-1)!.seq);
  });

  it('reveals events inside a step in seq order', () => {
    const step = steps.find((s) => s.order.length > 2)!;
    const none = revealedSeqs(steps, step.index, 0);
    const one = revealedSeqs(steps, step.index, 1);
    const first = step.order[0]!;
    expect(one[first.runId]).toBe(first.seq);
    expect(none[first.runId] ?? 0).toBeLessThan(first.seq);
  });

  it('jumps by scenario', () => {
    const second = nextScenarioStart(steps, 0);
    expect(steps[second]?.scenarioId).toBe('S04');
    expect(previousScenarioStart(steps, second)).toBe(0);
    expect(previousScenarioStart(steps, second + 1)).toBe(second);
  });
});

describe('buffer-edge pausing', () => {
  const base = { step: 4, reveal: 0, playing: true, speed: 4 as const, stepCount: 5 };

  it('waits at the last buffered step while the stream is receiving', () => {
    expect(onStepElapsed({ ...base, receiving: true })).toEqual({ kind: 'wait' });
  });

  it('finishes at the last step once the stream is complete', () => {
    expect(onStepElapsed({ ...base, receiving: false })).toEqual({ kind: 'finish' });
  });

  it('advances while steps remain, receiving or not', () => {
    expect(onStepElapsed({ ...base, step: 1, receiving: true })).toEqual({ kind: 'advance', step: 2 });
  });
});

describe('lifecycle and honest status copy', () => {
  const input = { streams: 2, events: 41, speed: 4 as const, playing: true, resumeSeq: 17 };

  it('derives the DESIGN.md lifecycle states', () => {
    const rec = { phase: 'receiving', status: null } as const;
    const fin = { phase: 'finished', status: 'completed' } as const;
    expect(deriveLifecycle([], false)).toBe('idle');
    expect(deriveLifecycle([{ phase: 'connecting', status: null }], false)).toBe('connecting');
    expect(deriveLifecycle([rec, fin], false)).toBe('receiving');
    expect(deriveLifecycle([fin, fin], false)).toBe('complete_replaying');
    expect(deriveLifecycle([fin, fin], true)).toBe('complete_at_end');
    expect(deriveLifecycle([{ phase: 'reconnecting', status: null }, rec], false)).toBe('reconnecting');
    expect(deriveLifecycle([{ phase: 'disconnected', status: null }], false)).toBe('disconnected');
    expect(deriveLifecycle([{ phase: 'finished', status: 'failed' }, fin], false)).toBe('failed');
    expect(deriveLifecycle([{ phase: 'unknown_run', status: null }], false)).toBe('unknown_run');
  });

  it('never calls a finished stream live', () => {
    expect(statusCopy('complete_replaying', input)).toBe('Stream complete · replaying 4×');
    expect(statusCopy('complete_replaying', { ...input, speed: 16 })).toBe('Stream complete · replaying 16×');
    expect(statusCopy('complete_at_end', input)).toBe('Replay complete');
  });

  it('uses the lifecycle table copy', () => {
    expect(statusCopy('starting', input)).toBe('Starting…');
    expect(statusCopy('connecting', input)).toBe('Connecting to 2 streams');
    expect(statusCopy('receiving', input)).toBe('Receiving · 41 events');
    expect(statusCopy('reconnecting', input)).toBe('Reconnecting · resumes from seq 17');
    expect(statusCopy('disconnected', input)).toBe('Disconnected after 3 attempts');
    expect(statusCopy('failed', input)).toBe('Run failed');
    expect(statusCopy('unknown_run', input)).toBe('Run not found');
  });
});

describe('strain and rail outcomes', () => {
  const steps = buildSteps(buffers);
  const scenarioIds = ['S01', 'S04', 'S06', 'S11', 'S14', 'S16'];

  it('is empty before the playhead reveals anything', () => {
    const strain = selectStrain(buffers, revealedSeqs(steps, 0, 0), scenarioIds);
    expect(strain.every((s) => s.outcome === null && s.faults === 0)).toBe(true);
  });

  it('fills in outcomes for both variants at the end, as a pure function of the playhead', () => {
    const last = steps.length - 1;
    const revealed = revealedSeqs(steps, last, steps[last]!.order.length);
    const strain = selectStrain(buffers, revealed, scenarioIds);
    expect(strain.every((s) => s.baseline !== null && s.hardened !== null)).toBe(true);
    expect(selectStrain(buffers, revealed, scenarioIds)).toEqual(strain);
  });
});
