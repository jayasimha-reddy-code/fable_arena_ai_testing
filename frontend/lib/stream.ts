import { EVENT_TYPES, type EventType, type TraceEvent } from './events';

/** The slice of the browser `EventSource` this module needs, so tests can supply a fake. */
export interface EventSourceLike {
  readonly readyState: number;
  onopen: ((event: Event) => void) | null;
  onerror: ((event: Event) => void) | null;
  addEventListener(type: string, listener: (event: MessageEvent<string>) => void): void;
  close(): void;
}
export type EventSourceFactory = (url: string) => EventSourceLike;

const CONNECTING = 0;
const CLOSED = 2;

export const MAX_RETRIES = 3;

export interface StreamCallbacks {
  /** Every non-duplicate event except heartbeats, in `seq` order. */
  onEvent(event: TraceEvent): void;
  onHeartbeat?(): void;
  onOpen?(): void;
  /** A connection error. `attempt` counts consecutive failures since the last message. */
  onReconnecting?(attempt: number, resumeSeq: number): void;
  /** After `MAX_RETRIES` consecutive failures. Buffered events stay replayable. */
  onDisconnected?(): void;
  /** The stream closed before opening; resolve whether the run is unknown or the API is down. */
  onClosedEarly?(): Promise<'unknown_run' | 'down'>;
  onUnknownRun?(): void;
  /** `seq` jumped from `from - 1` to `to`, and still did after one resync. */
  onGap?(gap: { from: number; to: number }): void;
  onFinished?(event: Extract<TraceEvent, { type: 'run.finished' }>): void;
}

export interface StreamOptions {
  factory?: EventSourceFactory;
  retryDelayMs?: number;
}

const defaultFactory: EventSourceFactory = (url) => new EventSource(url);

/**
 * One `EventSource` for one run.
 *
 * - The server names every frame (`event: <type>`), so `onmessage` never fires: a listener is
 *   registered for each of the 13 `EVENT_TYPES`.
 * - The browser re-sends `Last-Event-ID` (the last `seq`) itself when a dropped connection
 *   reconnects. A stream this class re-opens on purpose (retry, resync, a failed first
 *   connection) cannot set that header, so the server replays from the ledger and duplicates are
 *   dropped by `seq` here. Either way the buffer stays gapless.
 * - `EventSource` would reconnect to a finished stream forever, so it is closed the moment
 *   `run.finished` arrives.
 */
export class RunStream {
  private source: EventSourceLike | null = null;
  private lastSeq = 0;
  private attempts = 0;
  private resynced = false;
  private done = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private generation = 0;

  constructor(
    readonly url: string,
    private readonly callbacks: StreamCallbacks,
    private readonly options: StreamOptions = {},
  ) {}

  get resumeSeq(): number {
    return this.lastSeq;
  }

  get finished(): boolean {
    return this.done;
  }

  start(): void {
    this.open();
  }

  /** Manual retry after `disconnected`: a fresh connection that backfills from the ledger. */
  retry(): void {
    if (this.done) return;
    this.attempts = 0;
    this.reopen();
  }

  close(): void {
    this.generation += 1;
    this.clearTimer();
    this.source?.close();
    this.source = null;
  }

  private open(): void {
    const generation = this.generation;
    const factory = this.options.factory ?? defaultFactory;
    const source = factory(this.url);
    this.source = source;
    source.onopen = () => {
      if (generation === this.generation) this.callbacks.onOpen?.();
    };
    source.onerror = () => {
      if (generation === this.generation) void this.handleError(source);
    };
    for (const type of EVENT_TYPES) {
      source.addEventListener(type, (message) => {
        if (generation === this.generation) this.handleMessage(type, message.data);
      });
    }
  }

  private reopen(): void {
    this.close();
    this.open();
  }

  private handleMessage(type: EventType, data: string): void {
    this.attempts = 0;
    if (type === 'heartbeat') {
      this.callbacks.onHeartbeat?.();
      return;
    }
    let event: TraceEvent;
    try {
      event = JSON.parse(data) as TraceEvent;
    } catch {
      return;
    }
    if (event.seq <= this.lastSeq) return;
    if (event.seq > this.lastSeq + 1) {
      if (!this.resynced) {
        this.resynced = true;
        this.reopen();
        return;
      }
      this.callbacks.onGap?.({ from: this.lastSeq + 1, to: event.seq });
    }
    this.lastSeq = event.seq;
    this.callbacks.onEvent(event);
    if (event.type === 'run.finished') {
      this.done = true;
      this.close();
      this.callbacks.onFinished?.(event);
    }
  }

  private async handleError(source: EventSourceLike): Promise<void> {
    if (this.done) return;
    this.attempts += 1;
    if (this.attempts >= MAX_RETRIES) {
      this.close();
      this.callbacks.onDisconnected?.();
      return;
    }
    if (source.readyState === CONNECTING) {
      // The browser is reconnecting on its own and will send Last-Event-ID.
      this.callbacks.onReconnecting?.(this.attempts, this.lastSeq);
      return;
    }
    if (source.readyState === CLOSED) {
      if (this.lastSeq === 0 && this.callbacks.onClosedEarly) {
        const generation = this.generation;
        const verdict = await this.callbacks.onClosedEarly();
        if (generation !== this.generation) return;
        if (verdict === 'unknown_run') {
          this.close();
          this.callbacks.onUnknownRun?.();
          return;
        }
      }
      this.callbacks.onReconnecting?.(this.attempts, this.lastSeq);
      const delay = (this.options.retryDelayMs ?? 1000) * this.attempts;
      this.clearTimer();
      this.timer = setTimeout(() => {
        if (!this.done) this.reopen();
      }, delay);
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
