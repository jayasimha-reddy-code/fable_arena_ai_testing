'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Ban, OctagonX } from 'lucide-react';
import { memo, type ReactElement } from 'react';
import type { State } from '@/lib/events';
import type { NodeView } from '@/lib/map-model';
import { STATE_ICON } from '../stateIcons';

export interface FlowNodeData extends Record<string, unknown> {
  view: NodeView;
  label: string;
  state: State;
  terminal: boolean;
  /** Which agents' marks are shown (the Both / v1 / v2 toggle). */
  showBaseline: boolean;
  showHardened: boolean;
  /** The agents begin every scenario here, so the start state counts as visited once one has begun. */
  started: boolean;
  /**
   * Portrait (sm): the whole map is fitted into a phone width, so the card drops its icon tile and
   * gives the room to a larger label that may wrap onto two lines.
   */
  compact: boolean;
}

export type FlowNodeType = Node<FlowNodeData, 'flow'>;

const HANDLES = [
  ['t', Position.Top],
  ['r', Position.Right],
  ['b', Position.Bottom],
  ['l', Position.Left],
] as const;

// Nodes re-render on every frame of a replay; hoisted icon elements are skipped by React.
const ICON = Object.fromEntries(Object.entries(STATE_ICON).map(([state, Icon]) => [state, <Icon key={state} size={17} aria-hidden="true" />])) as Record<State, ReactElement>;

const TONE = {
  fault: { card: 'border-amber', tile: 'bg-amber-tint text-amber-ink' },
  violation: { card: 'border-rose', tile: 'bg-rose-tint text-rose-ink' },
  recovered: { card: 'border-emerald', tile: 'bg-emerald-tint text-emerald-ink' },
} as const;

/**
 * A state card: white, rounded, soft shadow, with its icon, a friendly name, and the visit counts
 * per agent inside the card, so nothing it shows can collide with an edge. The Naive agent's
 * position is a dashed coral ring and the Hardened agent's a solid emerald ring.
 */
function FlowNodeImpl({ data }: NodeProps<FlowNodeType>) {
  const { view, label, state, showBaseline, showHardened, started, compact } = data;
  const tone = view.tone ? TONE[view.tone] : null;
  const baseHere = showBaseline && view.occupants.includes('baseline');
  const hardHere = showHardened && view.occupants.includes('hardened');
  const worst = view.badges.find((b) => b.verdict === 'violation') ?? view.badges.find((b) => b.verdict === 'blocked') ?? null;
  const v1 = showBaseline ? view.visits.baseline : 0;
  const v2 = showHardened ? view.visits.hardened : 0;
  const visited = v1 + v2 > 0 || baseHere || hardHere || started;

  return (
    <div
      className={`bg-surface shadow-card relative flex h-full w-full items-center rounded-xl border ${compact ? 'px-2.5' : 'gap-2.5 px-3'} ${
        tone ? tone.card : visited ? 'border-line-strong' : 'border-line'
      }`}
    >
      {HANDLES.map(([id, position]) => (
        <Handle key={id} id={id} type="source" position={position} isConnectable={false} />
      ))}
      {baseHere && (
        <span aria-hidden="true" className="border-rose pointer-events-none absolute -inset-[7px] rounded-[22px] border-2 border-dashed" />
      )}
      {hardHere && (
        <span aria-hidden="true" className="border-emerald pointer-events-none absolute -inset-[4px] rounded-[19px] border-2" />
      )}
      {!compact && (
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-md ${
            tone ? tone.tile : visited ? 'bg-indigo-tint text-indigo-ink' : 'bg-surface-sunken text-ink-tertiary'
          }`}
        >
          {ICON[state]}
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span
          className={`font-semibold tracking-[-0.01em] ${compact ? 'line-clamp-2 text-[16px] leading-[18px]' : 'text-[14px] leading-[18px] whitespace-nowrap'} ${
            visited ? 'text-ink-primary' : 'text-ink-secondary'
          }`}
        >
          {label}
        </span>
        <span className="type-micro text-ink-tertiary flex items-center gap-1.5 whitespace-nowrap">
          {!visited && <span>Not visited</span>}
          {started && v1 + v2 === 0 && <span>Start</span>}
          {showBaseline && v1 > 0 && <span className="text-rose-ink">v1 ×{v1}</span>}
          {showHardened && v2 > 0 && <span className="text-emerald-ink">v2 ×{v2}</span>}
          {worst && (
            <span
              className={`inline-flex h-4 items-center gap-0.5 rounded-full px-1 ${
                worst.verdict === 'violation' ? 'bg-rose-tint text-rose-ink' : 'bg-amber-tint text-amber-ink'
              }`}
              aria-label={`${worst.property} ${worst.verdict}`}
            >
              {!compact && worst.property}
              {worst.verdict === 'violation' ? <OctagonX size={10} strokeWidth={2.5} aria-hidden="true" /> : <Ban size={10} strokeWidth={2.5} aria-hidden="true" />}
            </span>
          )}
        </span>
      </span>
      {(baseHere || hardHere) && (
        <span className="sr-only">
          {baseHere && hardHere ? 'Both agents are here.' : baseHere ? 'Naive v1 is here.' : 'Hardened v2 is here.'}
        </span>
      )}
    </div>
  );
}

export const FlowNode = memo(FlowNodeImpl);
