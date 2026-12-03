import { speedLabel, type Speed } from './playhead';

/** The run lifecycle of frontend/DESIGN.md ("States > Run lifecycle"). */
export type Lifecycle =
  | 'idle'
  | 'starting'
  | 'connecting'
  | 'receiving'
  | 'complete_replaying'
  | 'complete_at_end'
  | 'reconnecting'
  | 'disconnected'
  | 'failed'
  | 'unknown_run';

export type StreamPhase =
  | 'connecting'
  | 'receiving'
  | 'reconnecting'
  | 'disconnected'
  | 'unknown_run'
  | 'finished';

export interface StreamSummary {
  phase: StreamPhase;
  /** `run.finished.status` once the stream has ended. */
  status: 'completed' | 'failed' | null;
}

export type PillTone = 'idle' | 'live' | 'warn' | 'fail';

export function deriveLifecycle(streams: readonly StreamSummary[], atEnd: boolean): Lifecycle {
  if (streams.length === 0) return 'idle';
  if (streams.some((s) => s.phase === 'unknown_run')) return 'unknown_run';
  if (streams.some((s) => s.phase === 'disconnected')) return 'disconnected';
  if (streams.some((s) => s.phase === 'reconnecting')) return 'reconnecting';
  if (streams.some((s) => s.status === 'failed')) return 'failed';
  if (streams.every((s) => s.phase === 'connecting')) return 'connecting';
  if (streams.some((s) => s.phase !== 'finished')) return 'receiving';
  return atEnd ? 'complete_at_end' : 'complete_replaying';
}

export interface CopyInput {
  streams: number;
  events: number;
  speed: Speed;
  playing: boolean;
  /** Highest `seq` received, for "resumes from seq". */
  resumeSeq: number;
}

/** The status pill text. Exact copy from the DESIGN.md lifecycle table. */
export function statusCopy(lifecycle: Lifecycle, input: CopyInput): string {
  switch (lifecycle) {
    case 'idle':
      return '';
    case 'starting':
      return 'Starting…';
    case 'connecting':
      return `Connecting to ${input.streams} ${input.streams === 1 ? 'stream' : 'streams'}`;
    case 'receiving':
      return `Receiving · ${input.events} events`;
    case 'complete_replaying':
      return input.playing
        ? `Stream complete · replaying ${speedLabel(input.speed)}`
        : 'Stream complete · paused';
    case 'complete_at_end':
      return 'Replay complete';
    case 'reconnecting':
      return `Reconnecting · resumes from seq ${input.resumeSeq}`;
    case 'disconnected':
      return 'Disconnected after 3 attempts';
    case 'failed':
      return 'Run failed';
    case 'unknown_run':
      return 'Run not found';
  }
}

export function pillTone(lifecycle: Lifecycle): PillTone {
  switch (lifecycle) {
    case 'reconnecting':
      return 'warn';
    case 'disconnected':
    case 'failed':
    case 'unknown_run':
      return 'fail';
    case 'idle':
      return 'idle';
    default:
      return 'live';
  }
}
