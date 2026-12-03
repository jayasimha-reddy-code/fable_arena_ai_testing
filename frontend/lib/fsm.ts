import type { State } from './events';
import { ALLOWED, EDGE_COUNT, STATE_COUNT, STATES, TERMINAL_STATES } from './fsm-topology';

export { ALLOWED, EDGE_COUNT, STATE_COUNT, STATES, TERMINAL_STATES };

export interface Edge {
  id: string;
  from: State;
  to: State;
}

export const edgeId = (from: State, to: State): string => `${from}->${to}`;

/** Every edge of `ALLOWED`, in topology order. */
export const EDGES: readonly Edge[] = STATES.flatMap((from) =>
  ALLOWED[from].map((to) => ({ id: edgeId(from, to), from, to })),
);

const EDGE_IDS: ReadonlySet<string> = new Set(EDGES.map((e) => e.id));

/** False means a transition was seen in a stream that the exported topology doesn't list. */
export function isListedTransition(from: State, to: State): boolean {
  return EDGE_IDS.has(edgeId(from, to));
}

export function isTerminal(state: State): boolean {
  return TERMINAL_STATES.includes(state);
}

/** `CONSTRAINT_CHECK` -> `Constraint check`. */
export function stateLabel(state: State): string {
  const words = state.toLowerCase().split('_').join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/* Committed static layouts (frontend/DESIGN.md, "Failure Map"): never auto-laid-out at runtime,
 * so the graph does not reshuffle between runs. [row, column] on the landscape grid. */
const LANDSCAPE_CELLS: Readonly<Record<State, readonly [row: number, col: number]>> = {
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

export interface Point {
  x: number;
  y: number;
}

export type Orientation = 'landscape' | 'portrait';

const LANDSCAPE_PITCH = { col: 180, row: 88 } as const;
const PORTRAIT_PITCH = { col: 124, row: 64 } as const;

/** Landscape (lg, md): 180px column pitch, 88px row pitch. Portrait (sm) transposes the grid. */
export function nodePosition(state: State, orientation: Orientation): Point {
  const [row, col] = LANDSCAPE_CELLS[state];
  return orientation === 'landscape'
    ? { x: col * LANDSCAPE_PITCH.col, y: row * LANDSCAPE_PITCH.row }
    : { x: row * PORTRAIT_PITCH.col, y: col * PORTRAIT_PITCH.row };
}

export const NODE_SIZE: Readonly<Record<Orientation, { width: number; height: number }>> = {
  landscape: { width: 140, height: 40 },
  portrait: { width: 112, height: 44 },
};
