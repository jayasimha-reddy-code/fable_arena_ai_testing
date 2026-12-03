import { describe, expect, it } from 'vitest';
import {
  arrowPath,
  edgeGeometries,
  mapBounds,
  nodeRect,
  offsetPolyline,
  roundedPath,
  samplePolyline,
  unlistedGeometry,
  VARIANT_OFFSET,
  type EdgeGeometry,
  type Rect,
} from '@/lib/map-layout';
import { ALLOWED, EDGES, NODE_SIZE, nodePosition, STATES, type Orientation, type Point } from '@/lib/fsm';

const ORIENTATIONS: Orientation[] = ['landscape', 'portrait'];
const EPS = 0.01;

interface Seg {
  a: Point;
  b: Point;
  edge: string;
}

const segments = (g: EdgeGeometry): Seg[] =>
  g.points.slice(1).map((b, i) => ({ a: g.points[i]!, b, edge: g.id }));

const horizontal = (s: Seg) => Math.abs(s.a.y - s.b.y) < EPS;
const vertical = (s: Seg) => Math.abs(s.a.x - s.b.x) < EPS;

const onBorder = (p: Point, r: Rect): boolean => {
  const inside = p.x >= r.x - EPS && p.x <= r.x + r.width + EPS && p.y >= r.y - EPS && p.y <= r.y + r.height + EPS;
  const edge =
    Math.abs(p.x - r.x) < EPS ||
    Math.abs(p.x - (r.x + r.width)) < EPS ||
    Math.abs(p.y - r.y) < EPS ||
    Math.abs(p.y - (r.y + r.height)) < EPS;
  return inside && edge;
};

/** Does the axis-aligned segment pass through the open interior of the rectangle? */
const crosses = (s: Seg, r: Rect): boolean => {
  const x0 = Math.min(s.a.x, s.b.x);
  const x1 = Math.max(s.a.x, s.b.x);
  const y0 = Math.min(s.a.y, s.b.y);
  const y1 = Math.max(s.a.y, s.b.y);
  return x1 > r.x + EPS && x0 < r.x + r.width - EPS && y1 > r.y + EPS && y0 < r.y + r.height - EPS;
};

const grow = (r: Rect, by: number): Rect => ({
  x: r.x - by,
  y: r.y - by,
  width: r.width + by * 2,
  height: r.height + by * 2,
});

describe.each(ORIENTATIONS)('failure map geometry (%s)', (orientation) => {
  const geometries = [...edgeGeometries(orientation).values()];

  it('routes every edge of ALLOWED, and nothing else', () => {
    expect(geometries.map((g) => g.id).sort()).toEqual(EDGES.map((e) => e.id).sort());
    expect(geometries).toHaveLength(Object.values(ALLOWED).flat().length);
  });

  it('places the 14 nodes on distinct cells at the committed pitch', () => {
    const origins = new Set(STATES.map((s) => `${nodePosition(s, orientation).x},${nodePosition(s, orientation).y}`));
    expect(origins.size).toBe(14);
    const { width, height } = NODE_SIZE[orientation];
    expect([width, height]).toEqual(orientation === 'landscape' ? [140, 40] : [112, 44]);
  });

  it('draws only horizontal and vertical segments', () => {
    for (const g of geometries) {
      for (const s of segments(g)) {
        expect(horizontal(s) || vertical(s), `${g.id} has a diagonal segment`).toBe(true);
      }
    }
  });

  it('starts on the source border and ends on the target border', () => {
    for (const g of geometries) {
      expect(onBorder(g.points[0]!, nodeRect(g.from, orientation)), `${g.id} start`).toBe(true);
      expect(onBorder(g.points[g.points.length - 1]!, nodeRect(g.to, orientation)), `${g.id} end`).toBe(true);
    }
  });

  it('never passes through a node, its own included', () => {
    const clearance = orientation === 'landscape' ? 6 : 0;
    for (const g of geometries) {
      for (const s of segments(g)) {
        for (const state of STATES) {
          const own = state === g.from || state === g.to;
          const rect = own ? nodeRect(state, orientation) : grow(nodeRect(state, orientation), clearance);
          expect(crosses(s, rect), `${g.id} crosses ${state}`).toBe(false);
        }
      }
    }
  });

  it('never shares a stretch of line with another edge, and keeps parallel lanes apart', () => {
    // Variant lines sit `offset` either side of a route, so two parallel routes need more than
    // twice the offset between them for their baseline and hardened lines to stay distinct.
    const minGap = orientation === 'landscape' ? 12 : 3;
    const all = geometries.flatMap(segments);
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) {
        const p = all[i]!;
        const q = all[j]!;
        if (p.edge === q.edge) continue;
        const bothH = horizontal(p) && horizontal(q);
        const bothV = vertical(p) && vertical(q);
        if (!bothH && !bothV) continue;
        const along = bothH ? 'x' : 'y';
        const across = bothH ? 'y' : 'x';
        const overlap =
          Math.min(Math.max(p.a[along], p.b[along]), Math.max(q.a[along], q.b[along])) -
          Math.max(Math.min(p.a[along], p.b[along]), Math.min(q.a[along], q.b[along]));
        if (overlap <= 1) continue;
        expect(
          Math.abs(p.a[across] - q.a[across]),
          `${p.edge} and ${q.edge} run ${Math.abs(p.a[across] - q.a[across]).toFixed(1)}px apart over ${overlap.toFixed(0)}px`,
        ).toBeGreaterThanOrEqual(minGap);
      }
    }
  });

  it('puts baseline and hardened lines a constant distance either side of the route', () => {
    const offset = VARIANT_OFFSET[orientation];
    for (const g of geometries) {
      expect(g.baseline.points).toHaveLength(g.points.length);
      for (let i = 0; i < g.points.length; i += 1) {
        const base = g.points[i]!;
        const left = g.baseline.points[i]!;
        const right = g.hardened.points[i]!;
        // Each copy is `offset` away along each axis at a corner and along one axis on a straight run.
        expect(Math.abs(left.x - base.x) <= offset + EPS && Math.abs(left.y - base.y) <= offset + EPS).toBe(true);
        expect(left.x + right.x).toBeCloseTo(base.x * 2, 6);
        expect(left.y + right.y).toBeCloseTo(base.y * 2, 6);
      }
    }
  });

  it('fits every route and node inside the map bounds', () => {
    const bounds = mapBounds(orientation, 0);
    for (const g of geometries) {
      for (const p of g.points) {
        expect(p.x).toBeGreaterThanOrEqual(bounds.x - EPS);
        expect(p.x).toBeLessThanOrEqual(bounds.x + bounds.width + EPS);
        expect(p.y).toBeGreaterThanOrEqual(bounds.y - EPS);
        expect(p.y).toBeLessThanOrEqual(bounds.y + bounds.height + EPS);
      }
    }
  });

  it('keeps portrait inside a phone-sized canvas', () => {
    if (orientation !== 'portrait') return;
    const bounds = mapBounds('portrait', 0);
    expect(bounds.width).toBeLessThan(560);
    expect(bounds.height).toBeLessThan(460);
  });
});

describe('polyline helpers', () => {
  it('offsets an L-shaped route to the mitre point and mirrors on the other side', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    // Travelling right then down, the right-hand side is down then left.
    expect(offsetPolyline(pts, 2)).toEqual([
      { x: 0, y: 2 },
      { x: 8, y: 2 },
      { x: 8, y: 10 },
    ]);
    expect(offsetPolyline(pts, -2)).toEqual([
      { x: 0, y: -2 },
      { x: 12, y: -2 },
      { x: 12, y: 10 },
    ]);
  });

  it('does not double the offset at a collinear vertex', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 10, y: 0 },
    ];
    expect(offsetPolyline(pts, 3).map((p) => p.y)).toEqual([3, 3, 3]);
  });

  it('rounds corners and keeps endpoints exact', () => {
    const d = roundedPath(
      [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 20 },
      ],
      6,
    );
    expect(d).toBe('M0 0L14 0Q20 0 20 6L20 20');
  });

  it('shrinks the radius on a short segment instead of overshooting', () => {
    const d = roundedPath(
      [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 40 },
      ],
      6,
    );
    expect(d).toBe('M0 0L2 0Q4 0 4 2L4 40');
  });

  it('samples evenly by arc length, ends included', () => {
    const pts = samplePolyline(
      [
        { x: 0, y: 0 },
        { x: 30, y: 0 },
        { x: 30, y: 10 },
      ],
      4,
    );
    expect(pts).toHaveLength(5);
    expect(pts[0]).toEqual({ x: 0, y: 0 });
    expect(pts[4]).toEqual({ x: 30, y: 10 });
    expect(pts[2]).toEqual({ x: 20, y: 0 });
  });

  it('draws an arrowhead that ends on the route end', () => {
    expect(arrowPath([{ x: 0, y: 0 }, { x: 10, y: 0 }]).includes('L10 0')).toBe(true);
  });
});

describe('unlisted transitions', () => {
  it('draws a straight line between node borders for a pair ALLOWED does not list', () => {
    const g = unlistedGeometry('RESOLVED', 'PLANNING', 'landscape');
    expect(g.listed).toBe(false);
    expect(g.points).toHaveLength(2);
    expect(onBorder(g.points[0]!, nodeRect('RESOLVED', 'landscape'))).toBe(true);
    expect(onBorder(g.points[1]!, nodeRect('PLANNING', 'landscape'))).toBe(true);
  });
});
