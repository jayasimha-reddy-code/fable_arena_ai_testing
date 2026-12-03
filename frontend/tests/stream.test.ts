import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EVENT_TYPES, type TraceEvent } from '@/lib/events';
import { MAX_RETRIES, RunStream, type EventSourceLike, type StreamCallbacks } from '@/lib/stream';

class FakeEventSource implements EventSourceLike {
  static instances: FakeEventSource[] = [];
  readyState = 1;
  onopen: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  closed = false;
  listeners = new Map<string, (event: MessageEvent<string>) => void>();
  constructor(readonly url: string) {
    FakeEventSource.instances.push(this);
  }
  addEventListener(type: string, listener: (event: MessageEvent<string>) => void) {
    this.listeners.set(type, listener);
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  emit(event: TraceEvent) {
    this.listeners.get(event.type)?.({ data: JSON.stringify(event) } as MessageEvent<string>);
  }
  fail(readyState: number) {
    this.readyState = readyState;
    this.onerror?.(new Event('error'));
  }
}

interface Fixture {
  runs: { frames: { data: TraceEvent }[] }[];
}
const events = (
  JSON.parse(readFileSync(join(__dirname, 'fixtures', 'real-run.json'), 'utf8')) as Fixture
).runs[0]!.frames.map((f) => f.data);

function harness(overrides: Partial<StreamCallbacks> = {}) {
  const received: TraceEvent[] = [];
  const log: string[] = [];
  const callbacks: StreamCallbacks = {
    onEvent: (e) => received.push(e),
    onHeartbeat: () => log.push('heartbeat'),
    onReconnecting: (attempt, seq) => log.push(`reconnecting:${attempt}:${seq}`),
    onDisconnected: () => log.push('disconnected'),
    onGap: (gap) => log.push(`gap:${gap.from}-${gap.to}`),
    onFinished: () => log.push('finished'),
    onUnknownRun: () => log.push('unknown'),
    ...overrides,
  };
  const stream = new RunStream('http://api.test/stream', callbacks, {
    factory: (url) => new FakeEventSource(url),
    retryDelayMs: 0,
  });
  stream.start();
  return { stream, received, log, source: () => FakeEventSource.instances.at(-1)! };
}

beforeEach(() => {
  FakeEventSource.instances = [];
});
afterEach(() => vi.useRealTimers());

describe('RunStream', () => {
  it('registers a listener for every one of the 13 event types, since onmessage receives nothing', () => {
    const { source } = harness();
    expect(EVENT_TYPES).toHaveLength(13);
    expect([...source().listeners.keys()].sort()).toEqual([...EVENT_TYPES].sort());
  });

  it('dispatches typed events in seq order and keeps heartbeats out of the buffer', () => {
    const { source, received, log } = harness();
    source().emit(events[0]!);
    source().emit({ type: 'heartbeat', seq: 1, run_id: 'x', scenario_id: null, turn: null });
    source().emit(events[1]!);
    expect(received.map((e) => e.seq)).toEqual([1, 2]);
    expect(log).toEqual(['heartbeat']);
  });

  it('drops duplicates already received', () => {
    const { source, received } = harness();
    source().emit(events[0]!);
    source().emit(events[1]!);
    source().emit(events[1]!);
    source().emit(events[0]!);
    expect(received.map((e) => e.seq)).toEqual([1, 2]);
  });

  it('closes the EventSource immediately on run.finished', () => {
    const { source, log, stream } = harness();
    const first = source();
    for (const e of events) first.emit(e);
    expect(first.closed).toBe(true);
    expect(stream.finished).toBe(true);
    expect(log).toContain('finished');
    first.fail(0);
    expect(log.some((l) => l.startsWith('reconnecting'))).toBe(false);
  });

  it('lets the browser reconnect (sending Last-Event-ID) and reports the seq it resumes from', () => {
    const { source, log, stream } = harness();
    source().emit(events[0]!);
    source().emit(events[1]!);
    source().fail(0);
    expect(stream.resumeSeq).toBe(2);
    expect(log).toEqual(['reconnecting:1:2']);
    expect(FakeEventSource.instances).toHaveLength(1);
  });

  it(`gives up after ${MAX_RETRIES} consecutive failures and keeps what it received`, () => {
    const { source, log, received } = harness();
    source().emit(events[0]!);
    source().fail(0);
    source().fail(0);
    source().fail(0);
    expect(log).toEqual(['reconnecting:1:1', 'reconnecting:2:1', 'disconnected']);
    expect(source().closed).toBe(true);
    expect(received).toHaveLength(1);
  });

  it('resets the failure count once messages flow again', () => {
    const { source, log } = harness();
    source().fail(0);
    source().fail(0);
    source().emit(events[0]!);
    source().fail(0);
    expect(log).toEqual(['reconnecting:1:0', 'reconnecting:2:0', 'reconnecting:1:1']);
  });

  it('resyncs once on a seq gap by re-opening, then dedupes the backfill', () => {
    const { source, received, log } = harness();
    source().emit(events[0]!);
    const before = source();
    before.emit(events[2]!);
    expect(before.closed).toBe(true);
    expect(FakeEventSource.instances).toHaveLength(2);
    const after = source();
    for (const e of events.slice(0, 5)) after.emit(e);
    expect(received.map((e) => e.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(log).toEqual([]);
  });

  it('reports a gap that persists after the resync', () => {
    const { source, log } = harness();
    source().emit(events[0]!);
    source().emit(events[2]!);
    source().emit(events[0]!);
    source().emit(events[3]!);
    expect(log).toEqual(['gap:2-4']);
  });

  it('re-opens a stream that closed before opening, or reports an unknown run', async () => {
    const closedEarly = vi.fn(async () => 'down' as const);
    const { source, log } = harness({ onClosedEarly: closedEarly });
    source().fail(2);
    await vi.waitFor(() => expect(FakeEventSource.instances.length).toBe(2));
    expect(log).toEqual(['reconnecting:1:0']);

    const unknown = harness({ onClosedEarly: async () => 'unknown_run' });
    unknown.source().fail(2);
    await vi.waitFor(() => expect(unknown.log).toEqual(['unknown']));
  });
});
