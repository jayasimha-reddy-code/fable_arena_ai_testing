'use client';

import { Position, type Edge, type EdgeProps } from '@xyflow/react';
import { animate } from 'motion/react';
import { memo, useEffect, useRef } from 'react';
import type { Point } from '@/lib/flow-layout';

export interface FlowEdgeData extends Record<string, unknown> {
  layer: 'topology' | 'baseline' | 'hardened';
  /** The committed orthogonal route, in flow coordinates (`flowRoute`). */
  points: readonly Point[];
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

const CORNER = 12;

/** Where each corner's rounding starts and ends, never past half of either neighbouring segment. */
function corners(points: readonly Point[], radius = CORNER) {
  return points.slice(1, -1).map((at, k) => {
    const prev = points[k]!;
    const next = points[k + 2]!;
    const inLen = Math.hypot(at.x - prev.x, at.y - prev.y);
    const outLen = Math.hypot(next.x - at.x, next.y - at.y);
    const r = Math.min(radius, inLen / 2, outLen / 2);
    return {
      at,
      a: { x: at.x - ((at.x - prev.x) / inLen) * r, y: at.y - ((at.y - prev.y) / inLen) * r },
      b: { x: at.x + ((next.x - at.x) / outLen) * r, y: at.y + ((next.y - at.y) / outLen) * r },
    };
  });
}

/** The polyline with its corners rounded by a quadratic curve through each corner point. */
function roundedPath(points: readonly Point[]): string {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return '';
  let d = `M${first.x} ${first.y}`;
  for (const { at, a, b } of corners(points)) d += `L${a.x} ${a.y}Q${at.x} ${at.y} ${b.x} ${b.y}`;
  return `${d}L${last.x} ${last.y}`;
}

/** The same rounded route as a dense polyline with cumulative lengths, for the travelling dot. */
function routeSamples(points: readonly Point[]): { pts: Point[]; acc: number[] } {
  const pts: Point[] = points[0] ? [points[0]] : [];
  for (const { at, a, b } of corners(points)) {
    for (let s = 0; s <= 4; s += 1) {
      const t = s / 4;
      const u = 1 - t;
      pts.push({ x: u * u * a.x + 2 * u * t * at.x + t * t * b.x, y: u * u * a.y + 2 * u * t * at.y + t * t * b.y });
    }
  }
  const last = points[points.length - 1];
  if (last && points.length > 1) pts.push(last);
  const acc = [0];
  for (let i = 1; i < pts.length; i += 1) acc.push(acc[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
  return { pts, acc };
}

function pointAt({ pts, acc }: { pts: Point[]; acc: number[] }, t: number): Point {
  const total = acc[acc.length - 1] ?? 0;
  const want = t * total;
  let i = 1;
  while (i < acc.length - 1 && acc[i]! < want) i += 1;
  const a = pts[i - 1] ?? pts[0]!;
  const b = pts[i] ?? a;
  const span = (acc[i] ?? 0) - (acc[i - 1] ?? 0);
  const f = span > 0 ? (want - (acc[i - 1] ?? 0)) / span : 0;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/**
 * A one-shot dot along the latest hop. Its positions come from the route itself, so a frame never
 * asks the SVG for its geometry (getPointAtLength forces style and layout after every commit).
 */
function TravelDot({ points, color, hopKey, reducedMotion }: { points: readonly Point[]; color: string; hopKey: string | null; reducedMotion: boolean }) {
  const dot = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const c = dot.current;
    if (!c || !hopKey || reducedMotion || points.length < 2) return;
    const route = routeSamples(points);
    const controls = animate(0, 1, {
      duration: 0.55,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (t) => {
        const at = pointAt(route, t);
        c.setAttribute('cx', at.x.toFixed(1));
        c.setAttribute('cy', at.y.toFixed(1));
        c.setAttribute('opacity', t < 0.85 ? '1' : ((1 - t) / 0.15).toFixed(2));
      },
      onComplete: () => c.setAttribute('opacity', '0'),
    });
    return () => controls.stop();
  }, [hopKey, points, reducedMotion]);
  return <circle ref={dot} r={4.5} fill={color} stroke="var(--surface)" strokeWidth={1.5} opacity={0} />;
}
/** The side of the target card the route arrives on, from the direction of its last segment. */
function arrivalSide(points: readonly Point[]): Position {
  const a = points[points.length - 2];
  const b = points[points.length - 1];
  if (!a || !b) return Position.Left;
  if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) return b.x > a.x ? Position.Left : Position.Right;
  return b.y > a.y ? Position.Top : Position.Bottom;
}

/**
 * Committed orthogonal routes (`flowRoute`). The resting topology is a 12% hairline; the Naive
 * agent's traversed path is coral and dashed, the Hardened agent's emerald and solid. Only
 * traversed paths fade in and only the latest hop carries a dot.
 */
function FlowEdgeImpl({ targetX, targetY, targetPosition, data }: EdgeProps<FlowEdgeType>) {
  const points = data?.points ?? [];
  const d = roundedPath(points);
  if (!data || data.layer === 'topology') {
    return <path d={d} fill="none" stroke="var(--topology)" strokeOpacity={0.12} strokeWidth={2} />;
  }
  const color = STROKE[data.layer];
  const width = data.current ? 3.25 : 2.25;
  const end = points[points.length - 1] ?? { x: targetX, y: targetY };
  const side = points.length > 1 ? arrivalSide(points) : targetPosition;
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
      <path d={arrowAt(end.x, end.y, side)} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {data.current && <TravelDot points={points} color={color} hopKey={data.hopKey} reducedMotion={data.reducedMotion} />}
    </g>
  );
}

export const FlowEdge = memo(FlowEdgeImpl);
