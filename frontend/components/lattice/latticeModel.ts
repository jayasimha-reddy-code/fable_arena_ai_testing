import type { Scenario } from '@/lib/api-types';
import type { TraceEvent } from '@/lib/events';
import type { Solo } from '@/lib/map-model';
import {
  EMPTY_STRAIN,
  applyStrainEvent,
  magnitude,
  type Outcome,
  type VariantBuffer,
  type VariantStrain,
} from '@/lib/strain';

/*
 * The stress lattice model (frontend/DESIGN.md "Stress lattice"): one pure selector feeds the WebGL
 * lattice, its SVG poster, and the docked header's 20-tick strain strip, so all three always show
 * the same state at the playhead. Units are lattice units: one column apart is 1.
 */

export type Band = Scenario['band'];
export type Vec3 = readonly [number, number, number];

export const BANDS: readonly Band[] = ['budget_collisions', 'tool_failures', 'midflight_chaos', 'adversarial'];
export const ROWS = BANDS.length;
export const COLS = 5;
export const NODE_COUNT = ROWS * COLS;
/** Row neighbours (4 per row x 4 rows) plus column neighbours (3 per column x 5 columns). */
export const STRUT_COUNT = ROWS * (COLS - 1) + (ROWS - 1) * COLS;

/** Rows sit 0.7 apart, the poster's original 52:36 pitch. */
export const PITCH_X = 1;
export const PITCH_Y = 0.7;
export const NODE_RADIUS = 0.075;

/** Rest pose per scheduled fault or injection: right, down, and toward the viewer. */
const REST_STEP: Vec3 = [0.04, -0.058, 0.1];
const REST_CAP = 4;
/** Live sag at full strain, and the sideways jog a blocked or violation check leaves behind. */
const SAG: Vec3 = [0, -0.24, 0.32];
const KINK: Vec3 = [0.14, -0.05, 0];
/** Strain reaches 1 at this many fault-equivalents; a recovery relieves half of the faults. */
const STRAIN_FULL = 4;
const RECOVERY_RELIEF = 0.5;

export type Strut = readonly [a: number, b: number];

export const STRUTS: readonly Strut[] = (() => {
  const out: Strut[] = [];
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS - 1; col += 1) out.push([row * COLS + col, row * COLS + col + 1]);
  }
  for (let col = 0; col < COLS; col += 1) {
    for (let row = 0; row < ROWS - 1; row += 1) out.push([row * COLS + col, (row + 1) * COLS + col]);
  }
  return out;
})();

/* ---------------------------------------------------------------- grid and rest pose */

export interface LatticeSlot {
  index: number;
  row: number;
  col: number;
  band: Band;
  scenarioId: string | null;
  /** Scheduled `faults` plus `injections` from `GET /api/scenarios`. */
  scheduled: number;
  /** Grid position plus the static rest-pose offset. */
  base: Vec3;
}

export interface LatticeGrid {
  /** Equal grids share a key, so consumers can skip rebuilding geometry. */
  key: string;
  slots: readonly LatticeSlot[];
  indexOf: ReadonlyMap<string, number>;
}

export function restOffset(scheduled: number): Vec3 {
  const s = Math.min(Math.max(0, scheduled), REST_CAP);
  return [REST_STEP[0] * s, REST_STEP[1] * s, REST_STEP[2] * s];
}

const scheduledOf = (s: Scenario): number => s.faults.length + s.injections.length;

/** The grid's identity: which scenario sits in each slot and how much it has scheduled. */
export function latticeGridKey(scenarios: readonly Scenario[] | null, fallbackIds: readonly string[] = []): string {
  if (!scenarios) return `ids:${fallbackIds.slice(0, NODE_COUNT).join(',')}`;
  return scenarios.map((s) => `${s.scenario_id}:${s.band}:${scheduledOf(s)}`).join('|');
}

/**
 * 4 bands x 5 scenarios, one row per band in suite order. Without `/api/scenarios` the run's ids
 * fill the slots in order so the strip still has data; the band labels are then layout only.
 */
export function buildLatticeGrid(
  scenarios: readonly Scenario[] | null,
  fallbackIds: readonly string[] = [],
): LatticeGrid {
  const slots: LatticeSlot[] = [];
  BANDS.forEach((band, row) => {
    const inBand = scenarios ? scenarios.filter((s) => s.band === band).slice(0, COLS) : null;
    for (let col = 0; col < COLS; col += 1) {
      const index = row * COLS + col;
      const scenario = inBand?.[col];
      const scheduled = scenario ? scheduledOf(scenario) : 0;
      const rest = restOffset(scheduled);
      slots.push({
        index,
        row,
        col,
        band,
        scenarioId: inBand ? (scenario?.scenario_id ?? null) : (fallbackIds[index] ?? null),
        scheduled,
        base: [col * PITCH_X + rest[0], 0 - row * PITCH_Y + rest[1], rest[2]],
      });
    }
  });
  const indexOf = new Map<string, number>();
  for (const slot of slots) if (slot.scenarioId) indexOf.set(slot.scenarioId, slot.index);
  return { key: latticeGridKey(scenarios, fallbackIds), slots, indexOf };
}

/* ---------------------------------------------------------------- live state at the playhead */

export type LatticeTone = 'rest' | 'amber' | 'crimson' | 'emerald';

export interface LatticeNodeState {
  index: number;
  scenarioId: string | null;
  band: Band;
  tone: LatticeTone;
  /** Faults + blocked + 2 x violations of the strained variant: the strip's tick height. */
  magnitude: number;
  level: 0 | 1 | 2 | 3;
  /** 0..1 after recovery relief: how far the node sags. */
  strain: number;
  /** A blocked or violation check: a persistent crimson kink. */
  kinked: boolean;
  recovered: boolean;
  outcome: Outcome | null;
  /** Both mode only: the baseline failed where the hardened variant succeeded. */
  notch: boolean;
  /** Live displacement on top of the slot's base position. */
  offset: Vec3;
}

export interface LatticeState {
  nodes: readonly LatticeNodeState[];
  struck: number;
  succeeded: number;
  failed: number;
  /** Equal states share a key. */
  key: string;
}

/** What the playhead has revealed: the buffers, the revealed `seq` per run, and the solo filter. */
export interface LatticeTrace {
  buffers: readonly VariantBuffer[];
  revealed: Readonly<Record<string, number>>;
  solo: Solo;
}

/** A trace at a playhead step: the step index tells a tick from a seek. */
export interface LatticePlayhead extends LatticeTrace {
  stepIndex: number;
}

const visibleBuffers = (buffers: readonly VariantBuffer[], solo: Solo): readonly VariantBuffer[] =>
  solo === 'both' ? buffers : buffers.filter((b) => b.variant === solo);

/** One pass over a buffer up to the revealed seq, bucketed by lattice slot. */
function foldBuffer(events: readonly TraceEvent[], upToSeq: number, indexOf: LatticeGrid['indexOf']) {
  const out = new Map<number, VariantStrain>();
  for (const event of events) {
    if (event.seq > upToSeq) break;
    if (event.scenario_id === null) continue;
    const index = indexOf.get(event.scenario_id);
    if (index === undefined) continue;
    let strain = out.get(index);
    if (!strain) {
      strain = { ...EMPTY_STRAIN };
      out.set(index, strain);
    }
    applyStrainEvent(strain, event);
  }
  return out;
}

export function strainAmount(s: VariantStrain): number {
  const faults = s.recovered ? s.faults * RECOVERY_RELIEF : s.faults;
  return Math.min(1, (faults + s.blocked + s.violations * 2) / STRAIN_FULL);
}

export function liveOffset(strain: number, kinked: boolean): Vec3 {
  return [
    SAG[0] * strain + (kinked ? KINK[0] : 0),
    SAG[1] * strain + (kinked ? KINK[1] : 0),
    SAG[2] * strain + (kinked ? KINK[2] : 0),
  ];
}

/**
 * Finished outcome first (emerald success, crimson failure or breach), then a kink in crimson, then
 * a recovery in emerald, then a fault in amber. A node nothing has touched rests in ink at 40%.
 */
export function toneOf(outcome: Outcome | null, s: VariantStrain): LatticeTone {
  if (outcome === 'success') return 'emerald';
  if (outcome === 'failure' || outcome === 'breach') return 'crimson';
  if (s.blocked + s.violations > 0) return 'crimson';
  if (s.recovered) return 'emerald';
  if (s.faults > 0) return 'amber';
  return 'rest';
}

/**
 * Lattice state as a pure function of the buffers, the revealed seq per run and the solo filter.
 * In Both mode a node shows the larger strain of the two variants and the hardened outcome color,
 * with a notch where only the baseline failed. `trace` null is the idle Command Header: rest pose.
 */
export function selectLattice(grid: LatticeGrid, trace: LatticeTrace | null): LatticeState {
  const shown = trace ? visibleBuffers(trace.buffers, trace.solo) : [];
  const folds = shown.map((b) => ({
    variant: b.variant,
    byNode: foldBuffer(b.events, trace?.revealed[b.runId] ?? 0, grid.indexOf),
  }));
  const both = trace?.solo === 'both';

  let struck = 0;
  let succeeded = 0;
  let failed = 0;
  const nodes = grid.slots.map((slot): LatticeNodeState => {
    const per = folds.map((f) => ({ variant: f.variant, strain: f.byNode.get(slot.index) ?? EMPTY_STRAIN }));
    const strongest = per.reduce<VariantStrain>(
      (max, p) => (magnitude(p.strain) > magnitude(max) ? p.strain : max),
      EMPTY_STRAIN,
    );
    const baseline = per.find((p) => p.variant === 'baseline')?.strain ?? null;
    const hardened = per.find((p) => p.variant === 'hardened')?.strain ?? null;
    const outcome = (hardened ?? baseline ?? per[0]?.strain ?? EMPTY_STRAIN).outcome;
    const size = magnitude(strongest);
    const kinked = strongest.blocked + strongest.violations > 0;
    const strain = strainAmount(strongest);

    if (size > 0) struck += 1;
    if (outcome === 'success') succeeded += 1;
    if (outcome === 'failure' || outcome === 'breach') failed += 1;

    return {
      index: slot.index,
      scenarioId: slot.scenarioId,
      band: slot.band,
      tone: toneOf(outcome, strongest),
      magnitude: size,
      level: Math.min(3, size) as LatticeNodeState['level'],
      strain,
      kinked,
      recovered: strongest.recovered,
      outcome,
      notch: both && baseline?.outcome === 'failure' && hardened?.outcome === 'success',
      offset: liveOffset(strain, kinked),
    };
  });

  const key = nodes
    .map((n) => `${n.tone[0]}${n.level}${n.kinked ? 'k' : ''}${n.notch ? 'n' : ''}${n.strain.toFixed(3)}`)
    .join(' ');
  return { nodes, struck, succeeded, failed, key: `${grid.key}#${key}` };
}

/* ---------------------------------------------------------------- one-shot impulses */

export type ImpulseKind = 'recover' | 'fault' | 'kink';

export interface LatticeImpulse {
  index: number;
  kind: ImpulseKind;
}

const SEVERITY: Record<ImpulseKind, number> = { recover: 1, fault: 2, kink: 3 };

function impulseOf(event: TraceEvent): ImpulseKind | null {
  switch (event.type) {
    case 'fault.injected':
      return 'fault';
    case 'constraint.check':
      return event.result.verdict === 'blocked' || event.result.verdict === 'violation' ? 'kink' : null;
    case 'recovery.attempt':
      return event.recovered ? 'recover' : null;
    default:
      return null;
  }
}

/** Index of the first event with `seq` above `seq` (events are in seq order). */
function firstAfter(events: readonly TraceEvent[], seq: number): number {
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (events[mid]!.seq <= seq) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * The impulses owed for events revealed between two playhead positions: amber for a fault, a kink
 * for a blocked or violation check, a settle for a recovery. One per node, the most severe wins.
 */
export function collectLatticeImpulses(
  grid: LatticeGrid,
  buffers: readonly VariantBuffer[],
  from: Readonly<Record<string, number>>,
  to: Readonly<Record<string, number>>,
  solo: Solo,
): LatticeImpulse[] {
  const byNode = new Map<number, ImpulseKind>();
  for (const buffer of visibleBuffers(buffers, solo)) {
    const lo = from[buffer.runId] ?? 0;
    const hi = to[buffer.runId] ?? 0;
    if (hi <= lo) continue;
    for (let i = firstAfter(buffer.events, lo); i < buffer.events.length; i += 1) {
      const event = buffer.events[i]!;
      if (event.seq > hi) break;
      const kind = impulseOf(event);
      if (!kind || event.scenario_id === null) continue;
      const index = grid.indexOf.get(event.scenario_id);
      if (index === undefined) continue;
      const previous = byNode.get(index);
      if (!previous || SEVERITY[kind] > SEVERITY[previous]) byNode.set(index, kind);
    }
  }
  return [...byNode].sort(([a], [b]) => a - b).map(([index, kind]) => ({ index, kind }));
}

/**
 * A tick is the playhead staying on its step or moving onto the next one. Anything else is a seek,
 * which recomputes the pose but owes no one-shot impulses, like the map's rings and dots.
 */
export const isPlayheadTick = (fromStep: number, toStep: number): boolean =>
  toStep === fromStep || toStep === fromStep + 1;

/* ---------------------------------------------------------------- framing, shared by canvas and poster */

/** The world-space box both renderings frame exactly: x right, y up. */
export const VIEW = { left: -0.45, top: 0.35, width: 5, height: 3.3 } as const;
export const VIEW_ASPECT = VIEW.width / VIEW.height;
export const VIEW_CENTER: Vec3 = [VIEW.left + VIEW.width / 2, VIEW.top - VIEW.height / 2, 0];
export const CAMERA_DISTANCE = 12;
/** The vertical field of view that frames VIEW.height on the z = 0 plane from CAMERA_DISTANCE. */
export const CAMERA_FOV_DEG = (2 * Math.atan(VIEW.height / 2 / CAMERA_DISTANCE) * 180) / Math.PI;

export const addVec = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Where a world point lands on the z = 0 plane as seen by the camera at rest: the poster's projection. */
export function projectAtRest(p: Vec3): [x: number, y: number] {
  const k = CAMERA_DISTANCE / (CAMERA_DISTANCE - p[2]);
  return [VIEW_CENTER[0] + (p[0] - VIEW_CENTER[0]) * k, VIEW_CENTER[1] + (p[1] - VIEW_CENTER[1]) * k];
}

/** Vertical position of a band row's grid line, as a fraction of the view box from the top. */
export const rowFraction = (row: number): number => (VIEW.top + row * PITCH_Y) / VIEW.height;

/** The label chip text, for example "S08 · tool_failures". */
export const chipLabel = (slot: Pick<LatticeSlot, 'scenarioId' | 'band'>): string | null =>
  slot.scenarioId ? `${slot.scenarioId} \u00b7 ${slot.band}` : null;
