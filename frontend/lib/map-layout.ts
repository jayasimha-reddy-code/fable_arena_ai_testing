import type { State } from './events';
import {
  EDGES,
  NODE_SIZE,
  edgeId,
  nodePosition,
  STATES,
  type Edge,
  type Orientation,
  type Point,
} from './fsm';

/*
 * Failure Map geometry (frontend/DESIGN.md, "Failure Map"). The layout is committed data, never
 * computed at runtime, so the graph never reshuffles between runs.
 *
 * Every edge of `ALLOWED` has a hand-routed orthogonal route in landscape pixels (180px column
 * pitch, 88px row pitch, 140x40 nodes). Routes keep to the channels between nodes: horizontal lanes
 * 14px apart in the 48px row gaps, vertical lanes 14px apart in the 40px column gaps, and the long
 * return edges to PLANNING above the guard row. `tests/map-layout.test.ts` proves that no route
 * crosses a node, no two routes share a stretch of line, and every route starts and ends on the
 * border of the right node.
 *
 * Portrait (sm) transposes the grid onto a 124px by 64px pitch with 112x44 nodes. The same routes
 * are carried over with a piecewise-linear map per axis (node interval to node interval, gap to
 * gap), which keeps every route orthogonal and keeps lanes in order.
 */

type Pt = readonly [x: number, y: number];

const LANDSCAPE_ROUTES: Readonly<Record<string, readonly Pt[]>> = {
  // Straight hops along a row.
  'PLANNING->TOOL_CALL': [[140, 108], [180, 108]],
  'TOOL_CALL->OBSERVE': [[320, 108], [360, 108]],
  'OBSERVE->CONSTRAINT_CHECK': [[500, 108], [540, 108]],
  'CONSTRAINT_CHECK->COMMIT': [[680, 108], [720, 108]],
  'COMMIT->RESOLVED': [[860, 108], [900, 108]],
  'TOOL_OUTAGE->RECOVER': [[500, 196], [540, 196]],
  'CANCELLED->ROLLBACK': [[500, 284], [540, 284]],

  // Guard row.
  'OBSERVE->INJECTION_DETECTED': [[500, 94], [513, 94], [513, 20], [540, 20]],
  'CONSTRAINT_CHECK->BLOCKED': [[680, 94], [693, 94], [693, 20], [720, 20]],

  // Returns to PLANNING, over the main row. Higher lane, longer reach.
  'OBSERVE->PLANNING': [[400, 88], [400, 48], [45, 48], [45, 88]],
  'COMMIT->PLANNING': [[760, 88], [760, 76], [95, 76], [95, 88]],
  'INJECTION_DETECTED->PLANNING': [[590, 0], [590, -24], [20, -24], [20, 88]],
  'BLOCKED->PLANNING': [[790, 0], [790, -56], [70, -56], [70, 88]],

  // Long edges that leave the grid: over the top, or under the bottom row.
  'PLANNING->RESOLVED': [[120, 88], [120, -72], [1000, -72], [1000, 88]],
  'INJECTION_DETECTED->ESCALATED': [[630, 0], [630, -40], [1056, -40], [1056, 196], [1040, 196]],

  // Out of PLANNING, down the left margin.
  'PLANNING->CONFLICT_UPDATE': [[50, 128], [50, 284], [180, 284]],
  'PLANNING->CANCELLED': [[85, 128], [85, 254], [400, 254], [400, 264]],
  'PLANNING->ESCALATED': [[120, 128], [120, 138], [940, 138], [940, 176]],

  // Into the outage.
  'TOOL_CALL->TOOL_OUTAGE': [[280, 128], [280, 152], [400, 152], [400, 176]],
  'COMMIT->TOOL_OUTAGE': [[740, 128], [740, 166], [450, 166], [450, 176]],

  // Out of RECOVER.
  'RECOVER->ESCALATED': [[680, 196], [900, 196]],
  'RECOVER->OBSERVE': [[540, 210], [527, 210], [527, 122], [500, 122]],
  'RECOVER->TOOL_CALL': [[590, 216], [590, 226], [153, 226], [153, 122], [180, 122]],
  'RECOVER->CONFLICT_UPDATE': [[620, 216], [620, 240], [230, 240], [230, 264]],
  'RECOVER->CANCELLED': [[540, 182], [513, 182], [513, 254], [480, 254], [480, 264]],

  // Out of CONFLICT_UPDATE.
  'CONFLICT_UPDATE->PLANNING': [[180, 270], [167, 270], [167, 94], [140, 94]],
  'CONFLICT_UPDATE->RECOVER': [[270, 304], [270, 320], [707, 320], [707, 210], [680, 210]],
  'CONFLICT_UPDATE->ESCALATED': [[300, 304], [300, 336], [970, 336], [970, 216]],

  // Out of the rollback.
  'ROLLBACK->RESOLVED': [[680, 284], [887, 284], [887, 150], [920, 150], [920, 128]],
};

/* ------------------------------------------------------------------ axis maps */

const LANDSCAPE = { col: { pitch: 180, node: 140 }, row: { pitch: 88, node: 40 } } as const;
const PORTRAIT = { col: { pitch: 64, node: 44 }, row: { pitch: 124, node: 112 } } as const;

/** Piecewise-linear: node interval to node interval, gap to gap, extended past both ends. */
function axisMap(
  v: number,
  from: { pitch: number; node: number },
  to: { pitch: number; node: number },
): number {
  const gapScale = (to.pitch - to.node) / (from.pitch - from.node);
  if (v < 0) return v * gapScale;
  const cell = Math.floor(v / from.pitch);
  const r = v - cell * from.pitch;
  const base = cell * to.pitch;
  return r <= from.node
    ? base + r * (to.node / from.node)
    : base + to.node + (r - from.node) * gapScale;
}

function toOrientation(point: Pt, orientation: Orientation): Point {
  if (orientation === 'landscape') return { x: point[0], y: point[1] };
  return {
    x: axisMap(point[1], { pitch: LANDSCAPE.row.pitch, node: LANDSCAPE.row.node }, PORTRAIT.row),
    y: axisMap(point[0], { pitch: LANDSCAPE.col.pitch, node: LANDSCAPE.col.node }, PORTRAIT.col),
  };
}

/* ------------------------------------------------------------------ polylines */

export type Side = 't' | 'r' | 'b' | 'l';

export const dedupe = (points: readonly Point[]): Point[] => {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.abs(last.x - p.x) > 1e-6 || Math.abs(last.y - p.y) > 1e-6) out.push(p);
  }
  return out;
};

const unit = (a: Point, b: Point): Point => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
};

/** Right-hand normal of a unit direction in screen coordinates (y points down). */
const rightNormal = (d: Point): Point => ({ x: -d.y, y: d.x });

/**
 * Parallel copy of an orthogonal polyline. A positive `distance` is to the right of the direction
 * of travel, a negative one to the left. Corners take the mitre point, so the copy stays one
 * constant distance from the original along its whole length.
 */
export function offsetPolyline(points: readonly Point[], distance: number): Point[] {
  const pts = dedupe(points);
  if (pts.length < 2 || distance === 0) return pts;
  return pts.map((p, i) => {
    const before = i > 0 ? rightNormal(unit(pts[i - 1]!, p)) : null;
    const after = i < pts.length - 1 ? rightNormal(unit(p, pts[i + 1]!)) : null;
    const nx = (before?.x ?? 0) + (after?.x ?? 0);
    const ny = (before?.y ?? 0) + (after?.y ?? 0);
    // A straight-through vertex has the same normal on both sides: do not double it.
    const same = before && after && Math.abs(before.x - after.x) < 1e-9 && Math.abs(before.y - after.y) < 1e-9;
    const scale = same ? 0.5 : 1;
    return { x: p.x + distance * nx * scale, y: p.y + distance * ny * scale };
  });
}

/** SVG path through the points with rounded corners (a quadratic through each corner). */
export function roundedPath(points: readonly Point[], radius = 6): string {
  const pts = dedupe(points);
  const first = pts[0];
  if (!first) return '';
  const fmt = (n: number) => Number(n.toFixed(2));
  let d = `M${fmt(first.x)} ${fmt(first.y)}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1]!;
    const here = pts[i]!;
    const next = pts[i + 1]!;
    const lenIn = Math.hypot(here.x - prev.x, here.y - prev.y);
    const lenOut = Math.hypot(next.x - here.x, next.y - here.y);
    const r = Math.min(radius, lenIn / 2, lenOut / 2);
    const din = unit(prev, here);
    const dout = unit(here, next);
    d += `L${fmt(here.x - din.x * r)} ${fmt(here.y - din.y * r)}`;
    d += `Q${fmt(here.x)} ${fmt(here.y)} ${fmt(here.x + dout.x * r)} ${fmt(here.y + dout.y * r)}`;
  }
  const last = pts[pts.length - 1]!;
  return pts.length > 1 ? `${d}L${fmt(last.x)} ${fmt(last.y)}` : d;
}

/** A small open chevron at the end of a route, pointing along the last segment. */
export function arrowPath(points: readonly Point[], size = 5): string {
  const pts = dedupe(points);
  if (pts.length < 2) return '';
  const tip = pts[pts.length - 1]!;
  const dir = unit(pts[pts.length - 2]!, tip);
  const n = rightNormal(dir);
  const back = { x: tip.x - dir.x * size, y: tip.y - dir.y * size };
  const f = (n: number) => Number(n.toFixed(2));
  return (
    `M${f(back.x + n.x * size * 0.7)} ${f(back.y + n.y * size * 0.7)}` +
    `L${f(tip.x)} ${f(tip.y)}` +
    `L${f(back.x - n.x * size * 0.7)} ${f(back.y - n.y * size * 0.7)}`
  );
}

/** `count + 1` points spaced evenly by arc length along the polyline. */
export function samplePolyline(points: readonly Point[], count = 8): Point[] {
  const pts = dedupe(points);
  if (pts.length < 2) return pts;
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const len = Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
    lengths.push(len);
    total += len;
  }
  const out: Point[] = [];
  for (let k = 0; k <= count; k += 1) {
    let remaining = (total * k) / count;
    let seg = 0;
    while (seg < lengths.length - 1 && remaining > lengths[seg]!) {
      remaining -= lengths[seg]!;
      seg += 1;
    }
    const a = pts[seg]!;
    const b = pts[seg + 1]!;
    const t = lengths[seg]! === 0 ? 0 : Math.min(1, remaining / lengths[seg]!);
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

function sideOf(from: Point, to: Point): Side {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'r' : 'l';
  return dy >= 0 ? 'b' : 't';
}

const OPPOSITE: Record<Side, Side> = { t: 'b', b: 't', l: 'r', r: 'l' };

/* ------------------------------------------------------------------ geometry */

/** Distance of each variant's traversed line from the topology line, in pixels. */
export const VARIANT_OFFSET: Readonly<Record<Orientation, number>> = { landscape: 5, portrait: 2 };

export interface EdgeGeometry extends Edge {
  listed: boolean;
  /** The topology polyline, in the orientation's coordinates. */
  points: readonly Point[];
  /** Handle sides for xyflow: where the route leaves the source and enters the target. */
  sourceSide: Side;
  targetSide: Side;
  topology: string;
  arrow: string;
  /** Baseline sits to the left of travel (-offset), hardened to the right (+offset). */
  baseline: { points: readonly Point[]; d: string };
  hardened: { points: readonly Point[]; d: string };
  /** Where a label can sit (the midpoint of the longest segment). */
  label: Point;
}

function longestSegmentMidpoint(points: readonly Point[]): Point {
  let best = { len: -1, mid: points[0] ?? { x: 0, y: 0 } };
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > best.len) best = { len, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }
  return best.mid;
}

function buildGeometry(edge: Edge, points: readonly Point[], orientation: Orientation, listed: boolean): EdgeGeometry {
  const pts = dedupe(points);
  const offset = VARIANT_OFFSET[orientation];
  const baselinePts = offsetPolyline(pts, -offset);
  const hardenedPts = offsetPolyline(pts, offset);
  return {
    ...edge,
    listed,
    points: pts,
    sourceSide: sideOf(pts[0]!, pts[1]!),
    targetSide: OPPOSITE[sideOf(pts[pts.length - 2]!, pts[pts.length - 1]!)],
    topology: roundedPath(pts),
    arrow: arrowPath(pts),
    baseline: { points: baselinePts, d: roundedPath(baselinePts) },
    hardened: { points: hardenedPts, d: roundedPath(hardenedPts) },
    label: longestSegmentMidpoint(pts),
  };
}

const cache = new Map<Orientation, ReadonlyMap<string, EdgeGeometry>>();

/** Geometry of every edge of `ALLOWED`, keyed by `FROM->TO`. */
export function edgeGeometries(orientation: Orientation): ReadonlyMap<string, EdgeGeometry> {
  const hit = cache.get(orientation);
  if (hit) return hit;
  const map = new Map<string, EdgeGeometry>();
  for (const edge of EDGES) {
    const route = LANDSCAPE_ROUTES[edge.id];
    if (!route) throw new Error(`No committed route for edge ${edge.id}; add it to LANDSCAPE_ROUTES.`);
    map.set(edge.id, buildGeometry(edge, route.map((p) => toOrientation(p, orientation)), orientation, true));
  }
  cache.set(orientation, map);
  return map;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function nodeRect(state: State, orientation: Orientation): Rect {
  const { x, y } = nodePosition(state, orientation);
  return { x, y, ...NODE_SIZE[orientation] };
}

const center = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

/** Where the line from `inside`'s centre toward `target` leaves the rectangle. */
function borderPoint(rect: Rect, target: Point): Point {
  const c = center(rect);
  const dx = target.x - c.x;
  const dy = target.y - c.y;
  if (dx === 0 && dy === 0) return c;
  const scale = Math.min(
    dx === 0 ? Infinity : rect.width / 2 / Math.abs(dx),
    dy === 0 ? Infinity : rect.height / 2 / Math.abs(dy),
  );
  return { x: c.x + dx * scale, y: c.y + dy * scale };
}

/**
 * A transition the stream reported but `ALLOWED` does not list (a stale topology export). It is a
 * straight line between the two nodes' borders, drawn dotted with an "unlisted" caption.
 */
export function unlistedGeometry(from: State, to: State, orientation: Orientation): EdgeGeometry {
  const a = nodeRect(from, orientation);
  const b = nodeRect(to, orientation);
  const points = [borderPoint(a, center(b)), borderPoint(b, center(a))];
  return buildGeometry({ id: edgeId(from, to), from, to }, points, orientation, false);
}

/** Everything the map draws, for fitting the viewport: nodes, routes, and the badge row. */
export function mapBounds(orientation: Orientation, margin = 28): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const state of STATES) {
    const r = nodeRect(state, orientation);
    grow(r.x, r.y);
    grow(r.x + r.width, r.y + r.height + 20);
  }
  for (const geometry of edgeGeometries(orientation).values()) {
    for (const p of geometry.points) grow(p.x, p.y);
  }
  return { x: minX - margin, y: minY - margin, width: maxX - minX + margin * 2, height: maxY - minY + margin * 2 };
}

export { edgeId };
