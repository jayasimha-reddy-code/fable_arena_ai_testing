'use client';

import { Position, getSmoothStepPath, type Edge, type EdgeProps } from '@xyflow/react';
import { animate } from 'motion/react';
import { memo, useEffect, useRef } from 'react';

export interface FlowEdgeData extends Record<string, unknown> {
  layer: 'topology' | 'baseline' | 'hardened';
  /** This agent's latest hop: drawn heavier, with a one-shot travelling dot. */
  current: boolean;
  /** Changes on every hop, so the dot replays per transition. */
  hopKey: string | null;
  /** Both mode keeps the two agents' lines apart by a few pixels. */
  shift: number;
  reducedMotion: boolean;
}

export type FlowEdgeType = Edge<FlowEdgeData, 'flow'>;

const STROKE = { baseline: 'var(--rose)', hardened: 'var(--emerald)' } as const;

/** A small open chevron into the target, pointing the way the agent went. */
function arrowAt(x: number, y: number, side: Position): string {
  const s = 5;
  switch (side) {
    case Position.Left:
      return `M${x - s * 1.4} ${y - s}L${x} ${y}L${x - s * 1.4} ${y + s}`;
    case Position.Right:
      return `M${x + s * 1.4} ${y - s}L${x} ${y}L${x + s * 1.4} ${y + s}`;
    case Position.Top:
      return `M${x - s} ${y - s * 1.4}L${x} ${y}L${x + s} ${y - s * 1.4}`;
    default:
      return `M${x - s} ${y + s * 1.4}L${x} ${y}L${x + s} ${y + s * 1.4}`;
  }
}

function TravelDot({ d, color, hopKey, reducedMotion }: { d: string; color: string; hopKey: string | null; reducedMotion: boolean }) {
  const path = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const p = path.current;
    const c = dot.current;
    if (!p || !c || !hopKey || reducedMotion) return;
    const length = p.getTotalLength();
    const controls = animate(0, 1, {
      duration: 0.55,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (t) => {
        const at = p.getPointAtLength(t * length);
        c.setAttribute('cx', at.x.toFixed(1));
        c.setAttribute('cy', at.y.toFixed(1));
        c.setAttribute('opacity', t < 0.85 ? '1' : ((1 - t) / 0.15).toFixed(2));
      },
      onComplete: () => c.setAttribute('opacity', '0'),
    });
    return () => controls.stop();
  }, [hopKey, d, reducedMotion]);
  return (
    <>
      <path ref={path} d={d} fill="none" stroke="none" />
      <circle ref={dot} r={4.5} fill={color} stroke="var(--surface)" strokeWidth={1.5} opacity={0} />
    </>
  );
}

/**
 * Smoothstep routes. The resting topology is a 12% hairline; the Naive agent's traversed path is
 * coral and dashed, the Hardened agent's emerald and solid. Only traversed paths fade in and only
 * the latest hop carries a dot.
 */
function FlowEdgeImpl({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<FlowEdgeType>) {
  const [d] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 16,
    offset: 24,
  });
  if (!data || data.layer === 'topology') {
    return <path d={d} fill="none" stroke="var(--topology)" strokeOpacity={0.12} strokeWidth={2} />;
  }
  const color = STROKE[data.layer];
  const width = data.current ? 3.25 : 2.25;
  return (
    <g className="flow-edge-in" transform={data.shift ? `translate(${data.shift} ${data.shift})` : undefined}>
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={data.layer === 'baseline' ? '7 5' : undefined}
        opacity={data.current ? 1 : 0.78}
      />
      <path d={arrowAt(targetX, targetY, targetPosition)} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {data.current && <TravelDot d={d} color={color} hopKey={data.hopKey} reducedMotion={data.reducedMotion} />}
    </g>
  );
}

export const FlowEdge = memo(FlowEdgeImpl);
