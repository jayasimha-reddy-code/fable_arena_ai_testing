import type { State } from './events';

/*
 * State Flow Map geometry: the 14 states of `ALLOWED` on a committed grid, never laid out at
 * runtime, and every one of the 29 transitions on a committed orthogonal route. Each route runs in
 * its own lane of the gaps between cards and enters its card at its own port, so no two routes
 * share a run and no route passes under a card it does not connect.
 *
 * Routes are written once, on the landscape grid (columns flow left to right). Portrait (sm)
 * transposes the grid and the routes, so it flows downward with the same lanes.
 */

export type FlowOrientation = 'landscape' | 'portrait';
export type Side = 't' | 'r' | 'b' | 'l';

const COLS = 6;
const ROWS = 4;

/** [row, column] on the landscape grid. Row 1 is the happy path. */
const CELLS: Readonly<Record<State, readonly [row: number, col: number]>> = {
  INJECTION_DETECTED: [0, 3],
  BLOCKED: [0, 4],
  PLANNING: [1, 0],
  TOOL_CALL: [1, 1],
  OBSERVE: [1, 2],
  CONSTRAINT_CHECK: [1, 3],
  COMMIT: [1, 4],
  RESOLVED: [1, 5],
  TOOL_OUTAGE: [2, 2],
  RECOVER: [2, 3],
  ESCALATED: [2, 5],
  CONFLICT_UPDATE: [3, 1],
  CANCELLED: [3, 2],
  ROLLBACK: [3, 3],
};

interface Axis {
  /** Card extent on this axis. */
  node: number;
  /** Gap between two cards. */
  gap: number;
  /** Lane space outside the first and last card. */
  outer: number;
  count: number;
}

/** `along` is the flow axis (landscape columns); `across` its rows. */
const GEOMETRY: Readonly<Record<FlowOrientation, { along: Axis; across: Axis }>> = {
  landscape: {
    along: { node: 188, gap: 48, outer: 32, count: COLS },
    across: { node: 60, gap: 68, outer: 36, count: ROWS },
  },
  portrait: {
    along: { node: 64, gap: 44, outer: 28, count: COLS },
    across: { node: 124, gap: 40, outer: 26, count: ROWS },
  },
};

export const FLOW_NODE: Readonly<Record<FlowOrientation, { width: number; height: number }>> = {
  landscape: { width: GEOMETRY.landscape.along.node, height: GEOMETRY.landscape.across.node },
  portrait: { width: GEOMETRY.portrait.across.node, height: GEOMETRY.portrait.along.node },
};

/** A coordinate on one axis: inside card `i` (`k` 0 to 1 across it), or in the gap after it. */
type Coord = { at: 'node' | 'gap'; i: number; k: number };
const N = (i: number, k: number): Coord => ({ at: 'node', i, k });
/** The gap after card `i`; -1 is the outer lane before the first card. */
const G = (i: number, k: number): Coord => ({ at: 'gap', i, k });

function resolve(c: Coord, axis: Axis): number {
  const pitch = axis.node + axis.gap;
  if (c.at === 'node') return c.i * pitch + c.k * axis.node;
  if (c.i < 0) return -axis.outer + c.k * axis.outer;
  if (c.i >= axis.count - 1) return c.i * pitch + axis.node + c.k * axis.outer;
  return c.i * pitch + axis.node + c.k * axis.gap;
}

/** A waypoint on the landscape grid: [column coordinate, row coordinate]. */
type Waypoint = readonly [along: Coord, across: Coord];

/*
 * Every permitted transition, as the landscape polyline it follows. N(i, k) is inside card i at
 * fraction k (0 is its left or top edge, 1 its right or bottom edge); G(i, k) is the gap after
 * card i at fraction k. Ports on one side are spread so arrowheads never stack, and lanes in one
 * gap are nested so routes into the same card do not cross each other.
 */
const ROUTES: Readonly<Record<string, readonly Waypoint[]>> = {
  // The happy path and the other face-to-face neighbours.
  'PLANNING->TOOL_CALL': [[N(0, 1), N(1, 0.5)], [N(1, 0), N(1, 0.5)]],
  'TOOL_CALL->OBSERVE': [[N(1, 1), N(1, 0.5)], [N(2, 0), N(1, 0.5)]],
  'OBSERVE->CONSTRAINT_CHECK': [[N(2, 1), N(1, 0.5)], [N(3, 0), N(1, 0.5)]],
  'CONSTRAINT_CHECK->COMMIT': [[N(3, 1), N(1, 0.5)], [N(4, 0), N(1, 0.5)]],
  'COMMIT->RESOLVED': [[N(4, 1), N(1, 0.5)], [N(5, 0), N(1, 0.5)]],
  'TOOL_OUTAGE->RECOVER': [[N(2, 1), N(2, 0.5)], [N(3, 0), N(2, 0.5)]],
  'CANCELLED->ROLLBACK': [[N(2, 1), N(3, 0.5)], [N(3, 0), N(3, 0.5)]],
  'RECOVER->ESCALATED': [[N(3, 1), N(2, 0.5)], [N(5, 0), N(2, 0.5)]],

  // Back to planning, from above the happy path.
  'INJECTION_DETECTED->PLANNING': [[N(3, 0), N(0, 0.3)], [N(0, 0.2), N(0, 0.3)], [N(0, 0.2), N(1, 0)]],
  'COMMIT->PLANNING': [[N(4, 0.3), N(1, 0)], [N(4, 0.3), G(0, 0.4)], [N(0, 0.5), G(0, 0.4)], [N(0, 0.5), N(1, 0)]],
  'OBSERVE->PLANNING': [[N(2, 0.3), N(1, 0)], [N(2, 0.3), G(0, 0.75)], [N(0, 0.8), G(0, 0.75)], [N(0, 0.8), N(1, 0)]],
  'BLOCKED->PLANNING': [[N(4, 0.5), N(0, 0)], [N(4, 0.5), G(-1, 0.6)], [G(-1, 0.5), G(-1, 0.6)], [G(-1, 0.5), N(1, 0.5)], [N(0, 0), N(1, 0.5)]],

  // Up to the shield and the sandbox block.
  'OBSERVE->INJECTION_DETECTED': [[N(2, 0.7), N(1, 0)], [N(2, 0.7), N(0, 0.7)], [N(3, 0), N(0, 0.7)]],
  'CONSTRAINT_CHECK->BLOCKED': [[N(3, 0.7), N(1, 0)], [N(3, 0.7), G(0, 0.75)], [G(3, 0.5), G(0, 0.75)], [G(3, 0.5), N(0, 0.5)], [N(4, 0), N(0, 0.5)]],
  'INJECTION_DETECTED->ESCALATED': [[N(3, 0.6), N(0, 0)], [N(3, 0.6), G(-1, 0.25)], [G(5, 0.5), G(-1, 0.25)], [G(5, 0.5), N(2, 0.5)], [N(5, 1), N(2, 0.5)]],

  // Between the happy path and the outage row.
  'PLANNING->RESOLVED': [[N(0, 0.84), N(1, 1)], [N(0, 0.84), G(1, 0.15)], [N(5, 0.25), G(1, 0.15)], [N(5, 0.25), N(1, 1)]],
  'TOOL_CALL->TOOL_OUTAGE': [[N(1, 0.75), N(1, 1)], [N(1, 0.75), G(1, 0.55)], [N(2, 0.2), G(1, 0.55)], [N(2, 0.2), N(2, 0)]],
  'COMMIT->TOOL_OUTAGE': [[N(4, 0.4), N(1, 1)], [N(4, 0.4), G(1, 0.55)], [N(2, 0.8), G(1, 0.55)], [N(2, 0.8), N(2, 0)]],
  'RECOVER->TOOL_CALL': [[N(3, 0.2), N(2, 0)], [N(3, 0.2), G(1, 0.8)], [N(1, 0.35), G(1, 0.8)], [N(1, 0.35), N(1, 1)]],
  'RECOVER->OBSERVE': [[N(3, 0.45), N(2, 0)], [N(3, 0.45), G(1, 0.35)], [N(2, 0.45), G(1, 0.35)], [N(2, 0.45), N(1, 1)]],
  'ROLLBACK->RESOLVED': [[N(3, 1), N(3, 0.5)], [G(4, 0.5), N(3, 0.5)], [G(4, 0.5), G(1, 0.6)], [N(5, 0.7), G(1, 0.6)], [N(5, 0.7), N(1, 1)]],

  // Down the empty first column into the conflict and cancellation row.
  'PLANNING->CONFLICT_UPDATE': [[N(0, 0.3), N(1, 1)], [N(0, 0.3), N(3, 0.7)], [N(1, 0), N(3, 0.7)]],
  'CONFLICT_UPDATE->PLANNING': [[N(1, 0), N(3, 0.3)], [N(0, 0.48), N(3, 0.3)], [N(0, 0.48), N(1, 1)]],
  'PLANNING->CANCELLED': [[N(0, 0.66), N(1, 1)], [N(0, 0.66), G(2, 0.75)], [N(2, 0.3), G(2, 0.75)], [N(2, 0.3), N(3, 0)]],
  'RECOVER->CONFLICT_UPDATE': [[N(3, 0.15), N(2, 1)], [N(3, 0.15), G(2, 0.25)], [N(1, 0.55), G(2, 0.25)], [N(1, 0.55), N(3, 0)]],
  'CONFLICT_UPDATE->RECOVER': [[N(1, 0.8), N(3, 0)], [N(1, 0.8), G(2, 0.5)], [N(3, 0.35), G(2, 0.5)], [N(3, 0.35), N(2, 1)]],
  'RECOVER->CANCELLED': [[N(3, 0.6), N(2, 1)], [N(3, 0.6), G(2, 0.75)], [N(2, 0.7), G(2, 0.75)], [N(2, 0.7), N(3, 0)]],

  // Escalations that loop under the whole grid.
  'CONFLICT_UPDATE->ESCALATED': [[N(1, 0.5), N(3, 1)], [N(1, 0.5), G(3, 0.3)], [N(5, 0.3), G(3, 0.3)], [N(5, 0.3), N(2, 1)]],
  'PLANNING->ESCALATED': [[N(0, 0.12), N(1, 1)], [N(0, 0.12), G(3, 0.6)], [N(5, 0.6), G(3, 0.6)], [N(5, 0.6), N(2, 1)]],
};

export interface Point {
  x: number;
  y: number;
}

const routeCache = new Map<string, Point[] | null>();

/**
 * The committed polyline of one transition, in flow coordinates, or null if it is not listed. The
 * same array is returned on every call, so it is safe as a React dependency.
 */
export function flowRoute(from: State, to: State, orientation: FlowOrientation): Point[] | null {
  const key = `${orientation}:${from}->${to}`;
  const cached = routeCache.get(key);
  if (cached !== undefined) return cached;
  const route = ROUTES[`${from}->${to}`];
  if (!route) {
    routeCache.set(key, null);
    return null;
  }
  const { along, across } = GEOMETRY[orientation];
  const points = route.map(([a, c]) => {
    const u = resolve(a, along);
    const v = resolve(c, across);
    return orientation === 'landscape' ? { x: u, y: v } : { x: v, y: u };
  });
  routeCache.set(key, points);
  return points;
}

/** The transitions with a committed route, for tests. */
export const ROUTED_EDGES: readonly string[] = Object.keys(ROUTES);

export function flowPosition(state: State, orientation: FlowOrientation): Point {
  const [row, col] = CELLS[state];
  const { along, across } = GEOMETRY[orientation];
  const u = resolve(N(col, 0), along);
  const v = resolve(N(row, 0), across);
  return orientation === 'landscape' ? { x: u, y: v } : { x: v, y: u };
}

/**
 * Which handle a transition is attached to. React Flow needs one per edge; the drawn route is
 * `flowRoute`, so this only names the side the route leaves from and arrives at.
 */
export function edgeSides(from: State, to: State, orientation: FlowOrientation): { source: Side; target: Side } {
  const points = flowRoute(from, to, orientation);
  const side = (p: Point | undefined, state: State): Side => {
    const origin = flowPosition(state, orientation);
    const size = FLOW_NODE[orientation];
    if (!p) return 'r';
    if (p.x <= origin.x + 0.5) return 'l';
    if (p.x >= origin.x + size.width - 0.5) return 'r';
    if (p.y <= origin.y + 0.5) return 't';
    return 'b';
  };
  return { source: side(points?.[0], from), target: side(points?.at(-1), to) };
}

/** The extent of every card and every outer lane, for fitting the viewport and sizing the pane. */
export function flowBounds(orientation: FlowOrientation, margin = 8): { x: number; y: number; width: number; height: number } {
  const { along, across } = GEOMETRY[orientation];
  const span = (axis: Axis) => axis.outer * 2 + axis.count * axis.node + (axis.count - 1) * axis.gap + margin * 2;
  const start = (axis: Axis) => -axis.outer - margin;
  return orientation === 'landscape'
    ? { x: start(along), y: start(across), width: span(along), height: span(across) }
    : { x: start(across), y: start(along), width: span(across), height: span(along) };
}
