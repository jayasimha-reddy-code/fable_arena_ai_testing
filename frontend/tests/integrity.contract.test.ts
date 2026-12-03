import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DiffReport } from '@/lib/api-types';
import type { TraceEvent } from '@/lib/events';
import {
  computeTraceHash,
  controlTuple,
  findSeqGap,
  pyCompactJson,
  sha256Hex,
  summarizeAttribution,
} from '@/lib/integrity';

interface Frame {
  event: string;
  id: string;
  data: TraceEvent;
}
interface Fixture {
  runs: { run_id: string; variant: 'baseline' | 'hardened'; frames: Frame[] }[];
  compare: DiffReport;
}

/** A paired run recorded from the real backend (`npm run gen:fixture`), frames as sent on the wire. */
const fixture = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'real-run.json'), 'utf8'),
) as Fixture;

/** `RunFinished.trace_hash` from the backend for the recorded runs. A drift here means the Python
 * `control_tuple` or the scenario catalog changed: regenerate with `npm run gen:fixture`. */
const PINNED = {
  baseline: '51062f974a44ce666f3452ab1a5042a142287c93669240b99273fcf85194c460',
  hardened: '6ab560531a04654fca4aa7c2ce705b9394bf13c61ab255ab9edc45c083f30578',
} as const;

const eventsOf = (variant: 'baseline' | 'hardened'): TraceEvent[] =>
  fixture.runs.find((r) => r.variant === variant)!.frames.map((f) => f.data);

describe('P7 client trace_hash contract (real backend run)', () => {
  it.each(['baseline', 'hardened'] as const)(
    '%s: SHA-256 of the control tuples equals run.finished.trace_hash from backend/core/storage.py',
    async (variant) => {
      const events = eventsOf(variant);
      const finished = events.at(-1);
      expect(finished?.type).toBe('run.finished');
      const recorded = finished?.type === 'run.finished' ? finished.trace_hash : '';
      expect(await computeTraceHash(events)).toBe(recorded);
      expect(recorded).toBe(PINNED[variant]);
    },
  );

  it('hashes the same value whether or not heartbeats are interleaved', async () => {
    const events = eventsOf('baseline');
    const beat: TraceEvent = { type: 'heartbeat', seq: 40, run_id: 'x', scenario_id: null, turn: null };
    const withBeats = [...events.slice(0, 40), beat, ...events.slice(40)];
    expect(await computeTraceHash(withBeats)).toBe(PINNED.baseline);
  });

  it('changes when a single control field changes', async () => {
    const events = [...eventsOf('hardened')];
    const i = events.findIndex((e) => e.type === 'state.transition');
    const target = events[i];
    if (target?.type !== 'state.transition') throw new Error('fixture has no transition');
    events[i] = { ...target, to_state: target.to_state === 'RESOLVED' ? 'ESCALATED' : 'RESOLVED' };
    expect(await computeTraceHash(events)).not.toBe(PINNED.hardened);
  });

  it('ignores prose: a changed reason does not move the hash', async () => {
    const events = eventsOf('hardened').map((e) =>
      e.type === 'state.transition' ? { ...e, reason: 'rewritten prose' } : e,
    );
    expect(await computeTraceHash(events)).toBe(PINNED.hardened);
  });

  it('projects control_tuple field for field', () => {
    const events = eventsOf('baseline');
    expect(controlTuple(events[0]!)).toEqual([1, null, null, null, null, 'run.started', null, null, null, null, null]);
    const transition = events.find((e) => e.type === 'state.transition');
    if (transition?.type !== 'state.transition') throw new Error('no transition');
    expect(controlTuple(transition)).toEqual([
      transition.seq,
      transition.scenario_id,
      transition.turn,
      transition.from_state,
      transition.to_state,
      'state.transition',
      null,
      null,
      null,
      null,
      null,
    ]);
    const check = events.find((e) => e.type === 'constraint.check');
    if (check?.type !== 'constraint.check') throw new Error('no check');
    expect(controlTuple(check).slice(7, 9)).toEqual([check.result.verdict, check.result.property_id]);
    const booking = events.find((e) => e.type === 'booking.committed');
    if (booking?.type !== 'booking.committed') throw new Error('no booking');
    expect(controlTuple(booking)[10]).toBe(booking.booking.confirmation_id !== null);
  });

  it('serialises like json.dumps(separators=(",", ":")), escaping non-ASCII as Python does', () => {
    expect(pyCompactJson([1, 'S01', null, true])).toBe('[1,"S01",null,true]');
    expect(pyCompactJson(['é', '日'])).toBe('["\\u00e9","\\u65e5"]');
  });

  it('computes a known SHA-256', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('P7 seq continuity', () => {
  it('finds no gap in a real run, and the SSE id equals seq on every frame', () => {
    for (const run of fixture.runs) {
      expect(run.frames.map((f) => Number(f.id))).toEqual(run.frames.map((f) => f.data.seq));
      expect(run.frames.map((f) => f.event)).toEqual(run.frames.map((f) => f.data.type));
      expect(findSeqGap(run.frames.map((f) => f.data))).toBeNull();
    }
  });

  it('reports the first missing seq', () => {
    const dropped = eventsOf('baseline').filter((e) => e.seq !== 7);
    expect(findSeqGap(dropped)).toEqual({ from: 7, to: 8 });
  });

  it('starts at Last-Event-ID + 1 on resume', () => {
    const tail = eventsOf('baseline').filter((e) => e.seq > 100);
    expect(findSeqGap(tail, 100)).toBeNull();
    expect(findSeqGap(tail, 99)).toEqual({ from: 100, to: 101 });
  });
});

describe('P8 attribution summary', () => {
  it('counts nonzero deltas that carry an attribution row', () => {
    const summary = summarizeAttribution(fixture.compare);
    const nonzero = fixture.compare.dimensions.filter((d) => Math.abs(d.delta) > 1e-9);
    expect(summary.nonzero).toBe(nonzero.length);
    expect(summary.attributed + summary.unattributed.length).toBe(summary.nonzero);
  });
});
