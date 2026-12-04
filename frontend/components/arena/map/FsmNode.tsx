'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { memo, useEffect, useRef } from 'react';
import type { State } from '@/lib/events';
import { VerdictIcon } from '@/components/ui/StatusIcons';
import type { NodeView, PBadge } from '@/lib/map-model';

export interface Ring {
  key: string;
  severity: 'fault' | 'violation';
}

export interface FsmNodeData extends Record<string, unknown> {
  view: NodeView;
  label: string;
  terminal: boolean;
  ring: Ring | null;
  /** Changes each time an agent arrives here during playback; drives the one-shot scale pop. */
  pop: string | null;
  showMarks: boolean;
  onRingEnd: (node: State, key: string) => void;
  onActivate: (node: State) => void;
}

export type FsmNodeType = Node<FsmNodeData, 'fsm'>;

const SIDES = [
  ['t', Position.Top],
  ['r', Position.Right],
  ['b', Position.Bottom],
  ['l', Position.Left],
] as const;

const BADGE_TONE: Record<PBadge['verdict'], string> = {
  pass: 'bg-surface-sunken text-ink-tertiary',
  blocked: 'bg-amber-tint text-amber-ink',
  violation: 'bg-rose-tint text-rose-ink',
};

function badgeLabel(badge: PBadge): string {
  return `${badge.property} ${badge.verdict}${badge.attempted ? ', attempted by the agent' : ''}`;
}

function describe(view: NodeView, label: string): string {
  const parts = [label];
  const visits = view.visits.baseline + view.visits.hardened;
  if (visits > 0) parts.push(`visited ${visits} ${visits === 1 ? 'time' : 'times'}`);
  if (view.occupants.length > 0) parts.push(`${view.occupants.join(' and ')} here`);
  if (view.tone) parts.push(view.tone);
  return parts.join(', ');
}

/** A state of the machine. A single tab stop; Enter shows its latest event in the ledger. */
function FsmNodeImpl({ data }: NodeProps<FsmNodeType>) {
  const { view, label, terminal, ring, pop, showMarks, onRingEnd, onActivate } = data;
  const bodyRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<Animation | null>(null);
  const visits = view.visits.baseline + view.visits.hardened;

  // The activation pop: scale 1 -> 1.04 -> 1 over 180ms. A new arrival starts from wherever the
  // running pop is, so a rapid re-arrival retargets instead of snapping back to scale(1).
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || pop === null) return;
    const from = popRef.current?.playState === 'running' ? getComputedStyle(el).transform : 'none';
    popRef.current?.cancel();
    popRef.current = el.animate(
      [{ transform: from }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }],
      { duration: 180, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }, [pop]);
  useEffect(() => () => popRef.current?.cancel(), []);

  return (
    <>
      {SIDES.map(([id, position]) => (
        <Handle key={id} id={id} type="source" position={position} isConnectable={false} />
      ))}
      <button
        ref={bodyRef}
        type="button"
        className="fsm-node nodrag nopan"
        data-state={view.state}
        data-visited={view.visited}
        data-active={view.occupants.length > 0}
        data-tone={view.tone ?? undefined}
        data-struck={view.struck ?? undefined}
        data-terminal={terminal}
        aria-label={describe(view, label)}
        onClick={() => onActivate(view.state)}
      >
        <span className="type-caption truncate">{label}</span>
        <span className="type-micro text-ink-tertiary shrink-0" aria-hidden="true">
          {visits > 0 ? visits : ''}
        </span>

        {showMarks &&
          view.occupants.map((variant) => (
            <span key={variant} className="fsm-mark" data-variant={variant} aria-hidden="true" />
          ))}

        {ring && (
          <span
            key={ring.key}
            className="fsm-ring"
            data-severity={ring.severity}
            aria-hidden="true"
            onAnimationEnd={() => onRingEnd(view.state, ring.key)}
          />
        )}

        {view.badges.length > 0 && (
          <span
            className="absolute top-[calc(100%+4px)] left-0 flex gap-0.5"
            role="group"
            aria-label="Constraint checks at this state"
          >
            {view.badges.map((badge) => (
              <span
                key={badge.property}
                aria-label={badgeLabel(badge)}
                className={`type-micro inline-flex h-4 items-center gap-0.5 rounded-full px-1.5 ${BADGE_TONE[badge.verdict]} ${
                  badge.attempted ? 'outline outline-1 -outline-offset-1' : ''
                }`}
              >
                {badge.property}
                <VerdictIcon verdict={badge.verdict} size={10} />
              </span>
            ))}
          </span>
        )}
      </button>
    </>
  );
}

export const FsmNode = memo(FsmNodeImpl);
