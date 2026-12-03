import type { State, TraceEvent } from './events';
import type { PlayStep } from './playhead';
import type { PropertyId, StreamInput, Variant, Verdict } from './map-model';

/*
 * The five-lane turn track as a pure function of the event buffers and the playhead
 * (frontend/DESIGN.md, "V2 Live Arena > Track"). The x-axis is the focused scenario's turn steps.
 * Lanes: state (bars per state), tool (ticks with status), fault (marks labelled scheduled,
 * mutation or chaos from the `fault_id` prefix), check (marks by verdict), and outcome (a commit
 * or recovery, or an escalation).
 */

export const LANES = ['state', 'tool', 'fault', 'check', 'outcome'] as const;
export type Lane = (typeof LANES)[number];

export type FaultOrigin = 'scheduled' | 'mutation' | 'chaos';

/** `mut-` and `chaos-` fault ids come from the mutation engine and the chaos rate; the rest are the scenario's own. */
export function faultOrigin(faultId: string): FaultOrigin {
  if (faultId.startsWith('mut-')) return 'mutation';
  if (faultId.startsWith('chaos-')) return 'chaos';
  return 'scheduled';
}

export interface ToolMark {
  name: string;
  status: 'ok' | 'fail' | 'pending';
  detail: string;
}
export interface FaultMark {
  id: string;
  kind: string;
  origin: FaultOrigin;
}
export interface CheckMark {
  property: PropertyId;
  verdict: Verdict;
  attempted: boolean;
  constraint: string;
}
export interface OutcomeMark {
  kind: 'commit' | 'recovered' | 'escalation';
  label: string;
}

export interface TrackCell {
  turn: number;
  /** `to_state` of each revealed transition in this turn, in order. */
  states: State[];
  tools: ToolMark[];
  faults: FaultMark[];
  checks: CheckMark[];
  outcomes: OutcomeMark[];
}

export type TrackLanes = Record<Variant, ReadonlyMap<number, TrackCell>>;

const emptyCell = (turn: number): TrackCell => ({ turn, states: [], tools: [], faults: [], checks: [], outcomes: [] });

export interface TrackInput {
  streams: readonly StreamInput[];
  /** Highest revealed `seq` per run id. */
  revealed: Readonly<Record<string, number>>;
  scenarioId: string | null;
}

/** Marks revealed at or before the playhead for the focused scenario, per variant and turn. */
export function deriveTrack({ streams, revealed, scenarioId }: TrackInput): TrackLanes {
  const out: TrackLanes = { baseline: new Map(), hardened: new Map() };
  if (scenarioId === null) return out;

  for (const stream of streams) {
    if (!stream.variant) continue;
    const upTo = revealed[stream.runId] ?? 0;
    const cells = out[stream.variant] as Map<number, TrackCell>;
    const cell = (turn: number): TrackCell => {
      let existing = cells.get(turn);
      if (!existing) {
        existing = emptyCell(turn);
        cells.set(turn, existing);
      }
      return existing;
    };

    for (const event of stream.events) {
      if (event.seq > upTo) break;
      if (event.scenario_id !== scenarioId || event.turn === null) continue;
      const target = cell(event.turn);
      applyEvent(target, event);
    }
  }
  return out;
}

function applyEvent(cell: TrackCell, event: TraceEvent): void {
  switch (event.type) {
    case 'state.transition':
      cell.states.push(event.to_state);
      break;
    case 'tool.call':
      cell.tools.push({ name: event.tool_name, status: 'pending', detail: event.reason });
      break;
    case 'tool.result': {
      const open = [...cell.tools].reverse().find((t) => t.name === event.tool_name && t.status === 'pending');
      const status = event.status === 'ok' ? 'ok' : 'fail';
      if (open) {
        open.status = status;
        open.detail = event.summary;
      } else {
        cell.tools.push({ name: event.tool_name, status, detail: event.summary });
      }
      break;
    }
    case 'fault.injected':
      cell.faults.push({ id: event.fault.fault_id, kind: event.fault.kind, origin: faultOrigin(event.fault.fault_id) });
      break;
    case 'constraint.check':
      cell.checks.push({
        property: event.result.property_id,
        verdict: event.result.verdict,
        attempted: event.result.agent_attempted,
        constraint: event.result.constraint,
      });
      break;
    case 'booking.committed':
      cell.outcomes.push({ kind: 'commit', label: `${event.booking.kind} ${event.booking.name}` });
      break;
    case 'recovery.attempt':
      if (event.recovered) cell.outcomes.push({ kind: 'recovered', label: `recovered, attempt ${event.attempt}` });
      break;
    case 'escalation':
      cell.outcomes.push({ kind: 'escalation', label: event.reason });
      break;
    default:
      break;
  }
}

/** Plain-language description of one cell, for the accessible name of a lane cell. */
export function describeCell(cell: TrackCell | undefined, lane: Lane): string {
  if (!cell) return 'nothing yet';
  switch (lane) {
    case 'state':
      return cell.states.length > 0 ? cell.states.join(', then ') : 'no transition';
    case 'tool':
      return cell.tools.length > 0 ? cell.tools.map((t) => `${t.name} ${t.status}`).join(', ') : 'no tool call';
    case 'fault':
      return cell.faults.length > 0
        ? cell.faults.map((f) => `${f.kind} (${f.origin})`).join(', ')
        : 'no fault';
    case 'check':
      return cell.checks.length > 0
        ? cell.checks
            .map((c) => `${c.property} ${c.verdict}${c.attempted ? ', attempted by the agent' : ''}`)
            .join(', ')
        : 'no check';
    case 'outcome':
      return cell.outcomes.length > 0 ? cell.outcomes.map((o) => o.label).join(', ') : 'no outcome';
  }
}

/**
 * Step indexes where a fault was injected, from the whole buffer rather than the playhead: the sm
 * scrubber draws a mark for each so the Operator can see where the run was struck before playing it.
 */
export function faultStepIndexes(steps: readonly PlayStep[], streams: readonly StreamInput[]): number[] {
  const lookup = new Map<string, number>();
  for (const step of steps) lookup.set(`${step.scenarioId}:${step.turn}`, step.index);
  const found = new Set<number>();
  for (const stream of streams) {
    for (const event of stream.events) {
      if (event.type !== 'fault.injected' || event.scenario_id === null || event.turn === null) continue;
      const index = lookup.get(`${event.scenario_id}:${event.turn}`);
      if (index !== undefined) found.add(index);
    }
  }
  return [...found].sort((a, b) => a - b);
}

/** The knob's position on the ruler as a 0-1 fraction: the centre of the focused step's column. */
export function knobFraction(columns: number, columnIndex: number): number {
  if (columns <= 0) return 0;
  return (Math.min(Math.max(columnIndex, 0), columns - 1) + 0.5) / columns;
}

/** The column under a pointer at `fraction` (0-1) of the ruler's width. */
export function columnAtFraction(columns: number, fraction: number): number {
  if (columns <= 0) return 0;
  return Math.min(columns - 1, Math.max(0, Math.floor(fraction * columns)));
}

/**
 * A string that changes exactly when what `lane` draws for `variants` across `turns` changes. A
 * lane compares it instead of its cells, because `deriveTrack` builds new objects every frame.
 */
export function laneSignature(
  lanes: TrackLanes,
  lane: Lane,
  variants: readonly Variant[],
  turns: readonly (number | null)[],
): string {
  const parts: string[] = [];
  for (const variant of variants) {
    for (const turn of turns) {
      const cell = turn === null ? undefined : lanes[variant].get(turn);
      if (!cell) {
        parts.push('');
        continue;
      }
      switch (lane) {
        case 'state':
          parts.push(cell.states.join(','));
          break;
        case 'tool':
          parts.push(cell.tools.map((t) => `${t.name}:${t.status}`).join(','));
          break;
        case 'fault':
          parts.push(cell.faults.map((f) => `${f.id}:${f.kind}`).join(','));
          break;
        case 'check':
          parts.push(cell.checks.map((c) => `${c.property}${c.verdict}${c.attempted ? '!' : ''}`).join(','));
          break;
        case 'outcome':
          parts.push(cell.outcomes.map((o) => `${o.kind}:${o.label}`).join(','));
          break;
      }
    }
  }
  return parts.join('|');
}