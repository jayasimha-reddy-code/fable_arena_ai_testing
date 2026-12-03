'use client';

import type { Edge, EdgeProps } from '@xyflow/react';
import { animate } from 'motion/mini';
import { memo, useEffect, useRef } from 'react';
import { samplePolyline, type EdgeGeometry } from '@/lib/map-layout';

export interface Dot {
  key: string;
  /** Travel time in ms: min(240, 0.75 x the step duration). */
  ms: number;
}

export interface FsmEdgeData extends Record<string, unknown> {
  geometry: EdgeGeometry;
  baseline: boolean;
  hardened: boolean;
  currentBaseline: boolean;
  currentHardened: boolean;
  dotBaseline: Dot | null;
  dotHardened: Dot | null;
}

export type FsmEdgeType = Edge<FsmEdgeData, 'fsm'>;

const DOT_RADIUS = 3;
/** Eight intervals, so nine points along the route. */
const TRAVEL_INTERVALS = 8;

/**
 * Nine points along the edge's own path, read with getPointAtLength. The geometry is committed
 * data, so where an engine cannot measure a detached path the same points come from the polyline.
 */
function sampleRoute(d: string, points: EdgeGeometry['points']): { x: number; y: number }[] {
  try {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    const total = path.getTotalLength();
    if (total > 0) {
      return Array.from({ length: TRAVEL_INTERVALS + 1 }, (_, i) => {
        const p = path.getPointAtLength((total * i) / TRAVEL_INTERVALS);
        return { x: p.x, y: p.y };
      });
    }
  } catch {
    // Fall through to the polyline.
  }
  return samplePolyline(points, TRAVEL_INTERVALS);
}

/**
 * The signal dot: a 6px circle in the variant's colour with a 1px obsidian outline, no glow. It
 * rides the traversed line on `transform` keyframes sampled at nine points along the route, so it
 * pans and zooms with the map. One run per transition; a new key cancels the old run.
 */
function EdgeDot({
  d,
  points,
  dot,
  className,
}: {
  d: string;
  points: EdgeGeometry['points'];
  dot: Dot | null;
  className: string;
}) {
  const ref = useRef<SVGGElement>(null);
  const key = dot?.key ?? null;
  const ms = dot?.ms ?? 0;

  useEffect(() => {
    const el = ref.current;
    if (!el || key === null) return;
    // Measured once per transition, when the dot starts, not on every render of the edge.
    const samples = sampleRoute(d, points);
    const controls = animate(
      el,
      {
        transform: samples.map((p) => `translate(${p.x}px, ${p.y}px)`),
        opacity: samples.map((_, i) => (i === samples.length - 1 ? 0 : 1)),
      },
      { duration: ms / 1000, ease: 'linear' },
    );
    return () => controls.cancel();
  }, [key, ms, d, points]);

  if (key === null) return null;
  return (
    <g ref={ref} style={{ opacity: 0 }} aria-hidden="true">
      <circle r={DOT_RADIUS} className={className} stroke="var(--obsidian-0)" strokeWidth={1} />
    </g>
  );
}

/**
 * One edge of `ALLOWED`: a 1px topology line, plus a traversed line per variant offset either
 * side of it (baseline dashed crimson, hardened solid emerald). The geometry is committed data
 * (`lib/map-layout.ts`); xyflow supplies the viewport, layering, and the node handles.
 */
function FsmEdgeImpl({ data }: EdgeProps<FsmEdgeType>) {
  if (!data) return null;
  const { geometry: g, baseline, hardened, currentBaseline, currentHardened, dotBaseline, dotHardened } = data;

  if (!g.listed) {
    const [a, b] = g.points;
    return (
      <g data-edge={g.id} data-listed="false" className="text-ink-primary">
        <path
          d={g.topology}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeDasharray="2 3"
          className="fsm-edge-reveal"
        />
        <text
          x={((a?.x ?? 0) + (b?.x ?? 0)) / 2}
          y={((a?.y ?? 0) + (b?.y ?? 0)) / 2 - 6}
          textAnchor="middle"
          className="type-micro fill-current"
          style={{ fontSize: 10 }}
        >
          unlisted
        </text>
      </g>
    );
  }

  return (
    <g data-edge={g.id} data-listed="true">
      <path d={g.topology} fill="none" stroke="currentColor" strokeWidth={1} className="text-control-edge" />
      <path d={g.arrow} fill="none" stroke="currentColor" strokeWidth={1} className="text-control-edge" />
      {baseline && (
        <path
          d={g.baseline.d}
          fill="none"
          stroke="currentColor"
          strokeWidth={currentBaseline ? 2.5 : 1.5}
          strokeDasharray="6 4"
          className="fsm-edge-reveal text-fault-crimson"
          data-variant="baseline"
          data-current={currentBaseline}
        />
      )}
      {hardened && (
        <path
          d={g.hardened.d}
          fill="none"
          stroke="currentColor"
          strokeWidth={currentHardened ? 2.5 : 1.5}
          className="fsm-edge-reveal text-recovery-emerald"
          data-variant="hardened"
          data-current={currentHardened}
        />
      )}
      <EdgeDot d={g.baseline.d} points={g.baseline.points} dot={dotBaseline} className="fill-fault-crimson" />
      <EdgeDot d={g.hardened.d} points={g.hardened.points} dot={dotHardened} className="fill-recovery-emerald" />
    </g>
  );
}

export const FsmEdge = memo(FsmEdgeImpl);
