import type { State } from './events';

/*
 * State Flow Map geometry: the 14 states of `ALLOWED` on a committed grid, never laid out at
 * runtime. The pitch leaves 48px between columns and 68px between rows, so the smoothstep
 * routes and their 24px offsets travel in the gaps and every badge stays inside its card.
 *
 * Landscape (md, lg) flows left to right; portrait (sm) transposes the grid and flows downward.
 */

export type FlowOrientation = 'landscape' | 'portrait';
export type Side = 't' | 'r' | 'b' | 'l';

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

export const FLOW_NODE: Readonly<Record<FlowOrientation, { width: number; height: number }>> = {
  landscape: { width: 188, height: 60 },
  portrait: { width: 150, height: 60 },
};

const PITCH: Readonly<Record<FlowOrientation, { across: number; along: number }>> = {
  // along: the flow axis (columns of the landscape grid); across: its rows.
  landscape: { along: 236, across: 128 },
  portrait: { along: 100, across: 168 },
};

export function flowPosition(state: State, orientation: FlowOrientation): { x: number; y: number } {
  const [row, col] = CELLS[state];
  const pitch = PITCH[orientation];
  return orientation === 'landscape'
    ? { x: col * pitch.along, y: row * pitch.across }
    : { x: row * pitch.across, y: col * pitch.along };
}

/**
 * Which side a route leaves and enters. Neighbours on the flow axis connect face to face; long
 * forward hops loop under the row, backward hops loop over it, and moves between rows leave
 * through the facing edge, so every route turns only in the gaps.
 */
export function edgeSides(from: State, to: State, orientation: FlowOrientation): { source: Side; target: Side } {
  const [rowA, colA] = CELLS[from];
  const [rowB, colB] = CELLS[to];
  const along = colB - colA;
  const across = rowB - rowA;
  const forward: Side = orientation === 'landscape' ? 'r' : 'b';
  const backward: Side = orientation === 'landscape' ? 'l' : 't';
  const crossNext: Side = orientation === 'landscape' ? 'b' : 'r';
  const crossPrev: Side = orientation === 'landscape' ? 't' : 'l';
  if (across === 0) {
    if (along === 1) return { source: forward, target: backward };
    if (along > 1) return { source: crossNext, target: crossNext };
    return { source: crossPrev, target: crossPrev };
  }
  return across > 0 ? { source: crossNext, target: crossPrev } : { source: crossPrev, target: crossNext };
}

/** The extent of every node, for fitting the viewport. */
export function flowBounds(orientation: FlowOrientation, margin = 32): { x: number; y: number; width: number; height: number } {
  const size = FLOW_NODE[orientation];
  let maxX = 0;
  let maxY = 0;
  for (const state of Object.keys(CELLS) as State[]) {
    const p = flowPosition(state, orientation);
    maxX = Math.max(maxX, p.x + size.width);
    maxY = Math.max(maxY, p.y + size.height);
  }
  return { x: -margin, y: -margin, width: maxX + margin * 2, height: maxY + margin * 2 };
}
