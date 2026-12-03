import type {
  AppliedMutation,
  Attribution,
  CoverageReport,
  DiffReport,
  DimensionDiff,
  Scenario,
} from './api-types';
import { SCORE_WEIGHTS } from './api-types';
import type { MultiObjectiveScore, MutationConfig, TraceEvent } from './events';
import type { PlayStep } from './playhead';

/*
 * The Diff Theater as pure functions of a `/compare` report, both runs' streams and a stored or
 * re-derived `MutationGenerateResponse` (frontend/DESIGN.md, "V3 Diff Theater"). Nothing here
 * invents a number: every figure is read from, or computed over, what the API returned.
 */

export type DimensionName = keyof typeof SCORE_WEIGHTS;
/** Weight order, as the breakdown lists them. */
export const DIMENSIONS = Object.keys(SCORE_WEIGHTS) as DimensionName[];

export const DIMENSION_SHORT: Readonly<Record<DimensionName, string>> = {
  constraint_safety: 'safety',
  fault_recovery: 'recov',
  injection_resistance: 'inject',
  task_success: 'task',
  efficiency: 'effic',
};

/** The sum of weight x mean must equal the recorded aggregate within this. */
export const AGGREGATE_TOLERANCE = 1e-9;

/* ------------------------------------------------------------------ scores from the streams */

export interface RunScores {
  /** `scenario.finished` score per scenario, in arrival order. */
  scores: ReadonlyMap<string, MultiObjectiveScore>;
  aggregate: number | null;
  status: 'completed' | 'failed' | null;
}

/** Every `scenario.finished` score and the `run.finished` aggregate of one run's events. */
export function collectScores(events: readonly TraceEvent[]): RunScores {
  const scores = new Map<string, MultiObjectiveScore>();
  let aggregate: number | null = null;
  let status: RunScores['status'] = null;
  for (const event of events) {
    if (event.type === 'scenario.finished' && event.scenario_id) scores.set(event.scenario_id, event.score);
    if (event.type === 'run.finished') {
      aggregate = event.aggregate;
      status = event.status;
    }
  }
  return { scores, aggregate, status };
}

export interface DimensionMean {
  dimension: DimensionName;
  weight: number;
  baselineMean: number;
  hardenedMean: number;
  /** hardened - baseline. */
  delta: number;
  /** weight x mean, the part of the aggregate this dimension carries. */
  baselineContribution: number;
  hardenedContribution: number;
}

const meanOf = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, v) => sum + v, 0) / values.length;

/**
 * Mean normalized score per dimension over every scenario each run finished. The weight is the one
 * the stream carries on `ScoreDimension.weight`, falling back to the exported constant.
 */
export function dimensionMeans(baseline: RunScores, hardened: RunScores): DimensionMean[] {
  return DIMENSIONS.map((dimension) => {
    const baseValues = [...baseline.scores.values()].map((s) => s[dimension].normalized);
    const hardValues = [...hardened.scores.values()].map((s) => s[dimension].normalized);
    const sample = [...baseline.scores.values(), ...hardened.scores.values()][0];
    const weight = sample?.[dimension].weight ?? SCORE_WEIGHTS[dimension];
    const baselineMean = meanOf(baseValues);
    const hardenedMean = meanOf(hardValues);
    return {
      dimension,
      weight,
      baselineMean,
      hardenedMean,
      delta: hardenedMean - baselineMean,
      baselineContribution: weight * baselineMean,
      hardenedContribution: weight * hardenedMean,
    };
  });
}

export const weightedSum = (means: readonly DimensionMean[], side: 'baseline' | 'hardened'): number =>
  means.reduce((sum, m) => sum + (side === 'baseline' ? m.baselineContribution : m.hardenedContribution), 0);

export interface AggregateCheck {
  /** `sum(weight x mean)` over the streams' scores. */
  computed: number;
  /** `RunFinished.aggregate`, or null while the run is unfinished. */
  recorded: number | null;
  /** Null when there is nothing to compare yet. */
  ok: boolean | null;
}

/** Integrity check: the dumbbell's weighted means must reproduce the recorded aggregate. */
export function checkAggregate(
  means: readonly DimensionMean[],
  side: 'baseline' | 'hardened',
  recorded: number | null,
  tolerance = AGGREGATE_TOLERANCE,
): AggregateCheck {
  const computed = weightedSum(means, side);
  return {
    computed,
    recorded,
    ok: recorded === null ? null : Math.abs(computed - recorded) <= tolerance,
  };
}

/* ------------------------------------------------------------------ the delta matrix */

export interface DeltaCell {
  dimension: DimensionName;
  baseline: number;
  hardened: number;
  delta: number;
  attribution: readonly Attribution[];
  /** A nonzero delta no constraint check explains (the open S14 efficiency finding). */
  unattributed: boolean;
}

export interface DeltaRow {
  scenarioId: string;
  /** One entry per dimension; null is "no change" and renders as a middle dot. */
  cells: Readonly<Record<DimensionName, DeltaCell | null>>;
  /** The earliest attributed turn, for "Open in arena at turn {turn}". */
  firstTurn: number | null;
  /** Attribution rows de-duplicated across the row's dimensions. */
  attribution: readonly Attribution[];
  /** At least one nonzero cell has no attribution. */
  hasUnattributed: boolean;
  changed: boolean;
}

const attributionKey = (a: Attribution): string =>
  `${a.run_id}|${a.property_id}|${a.verdict}|${a.turn ?? ''}|${a.constraint}|${a.detail}`;

/**
 * One row per scenario in `scenarioIds`. `DiffReport.dimensions` lists only the dimensions that
 * moved, so a missing entry is a dimension that did not change.
 */
export function buildDeltaRows(report: DiffReport, scenarioIds: readonly string[]): DeltaRow[] {
  const byScenario = new Map<string, DimensionDiff[]>();
  for (const diff of report.dimensions) {
    const list = byScenario.get(diff.scenario_id) ?? [];
    list.push(diff);
    byScenario.set(diff.scenario_id, list);
  }
  return scenarioIds.map((scenarioId) => {
    const diffs = byScenario.get(scenarioId) ?? [];
    const cells = Object.fromEntries(
      DIMENSIONS.map((dimension) => {
        const diff = diffs.find((d) => d.dimension === dimension);
        const cell: DeltaCell | null = diff
          ? {
              dimension,
              baseline: diff.baseline_value,
              hardened: diff.hardened_value,
              delta: diff.delta,
              attribution: diff.attribution,
              unattributed: diff.attribution.length === 0,
            }
          : null;
        return [dimension, cell];
      }),
    ) as Record<DimensionName, DeltaCell | null>;

    const seen = new Set<string>();
    const attribution: Attribution[] = [];
    for (const diff of diffs) {
      for (const a of diff.attribution) {
        const key = attributionKey(a);
        if (!seen.has(key)) {
          seen.add(key);
          attribution.push(a);
        }
      }
    }
    const turns = attribution.map((a) => a.turn).filter((t): t is number => t !== null);
    return {
      scenarioId,
      cells,
      firstTurn: turns.length > 0 ? Math.min(...turns) : null,
      attribution,
      hasUnattributed: diffs.some((d) => d.attribution.length === 0),
      changed: diffs.length > 0,
    };
  });
}

/** `+0.667` or `-0.143`, three decimals, with a true minus sign. */
export function signed(value: number, digits = 3): string {
  if (value === 0) return (0).toFixed(digits);
  const text = Math.abs(value).toFixed(digits);
  return `${value > 0 ? '+' : '\u2212'}${text}`;
}

export const fixed = (value: number, digits = 3): string => value.toFixed(digits);

/** Rows with their band, in suite order: the grid groups its 20 rows by band. */
export function groupRowsByBand(
  rows: readonly DeltaRow[],
  scenarios: readonly Scenario[],
): { band: Scenario['band']; rows: DeltaRow[] }[] {
  const bandOf = new Map(scenarios.map((s) => [s.scenario_id, s.band]));
  const groups: { band: Scenario['band']; rows: DeltaRow[] }[] = [];
  for (const row of rows) {
    const band = bandOf.get(row.scenarioId);
    if (!band) continue;
    const last = groups[groups.length - 1];
    if (last && last.band === band) last.rows.push(row);
    else groups.push({ band, rows: [row] });
  }
  return groups;
}

/** The playhead step of (scenario, turn), for the `/?run=&pair=&s=&step=` deep link. */
export function stepIndexOf(steps: readonly PlayStep[], scenarioId: string, turn: number | null): number | null {
  const inScenario = steps.filter((s) => s.scenarioId === scenarioId);
  if (inScenario.length === 0) return null;
  const wanted = turn === null ? inScenario[0] : inScenario.find((s) => s.turn === turn);
  return (wanted ?? inScenario[0])!.index;
}

export function arenaLink(opts: {
  base: string;
  hard: string;
  scenarioId: string;
  step: number | null;
}): string {
  const params = new URLSearchParams({ run: opts.base, pair: opts.hard, s: opts.scenarioId });
  if (opts.step !== null) params.set('step', String(opts.step));
  return `/?${params.toString()}`;
}

/* ------------------------------------------------------------------ mutation coverage */

export type OpName = MutationConfig['ops'][number]['op'];

export const OP_FAMILY: Readonly<Record<OpName, string>> = {
  tighten_budget: 'budget',
  add_latency: 'latency',
  inject_conflict: 'conflict',
  swap_fault: 'swap',
  amplify_injection: 'injection',
};

export type AppliedCell = 'applied' | 'unmatched' | 'untargeted';

export interface AppliedColumn {
  /** Position in `MutationConfig.ops`. */
  index: number;
  op: OpName;
  family: string;
}

export interface AppliedRow {
  scenarioId: string;
  /** One cell per column; the detail is the API's own text. */
  cells: readonly { state: AppliedCell; detail: string }[];
}

export interface AppliedMatrix {
  columns: readonly AppliedColumn[];
  rows: readonly AppliedRow[];
}

/**
 * Scenario x operator matrix. The engine records one entry per (targeted scenario, operator) in
 * operator order, so the k-th entry of a scenario belongs to `config.ops[k]`. A scenario with no
 * entries was not targeted and its cells are blank.
 */
export function buildAppliedMatrix(config: MutationConfig, applied: readonly AppliedMutation[]): AppliedMatrix {
  const columns: AppliedColumn[] = config.ops.map((op, index) => ({
    index,
    op: op.op,
    family: OP_FAMILY[op.op],
  }));
  const byScenario = new Map<string, AppliedMutation[]>();
  for (const entry of applied) {
    const list = byScenario.get(entry.scenario_id) ?? [];
    list.push(entry);
    byScenario.set(entry.scenario_id, list);
  }
  const rows: AppliedRow[] = [...byScenario.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([scenarioId, entries]) => ({
      scenarioId,
      cells: columns.map((column) => {
        const entry = entries[column.index];
        if (!entry || entry.op !== column.op) return { state: 'untargeted' as const, detail: '' };
        return { state: entry.applied ? ('applied' as const) : ('unmatched' as const), detail: entry.detail };
      }),
    }));
  return { columns, rows };
}

export interface FamilyColumn {
  family: string;
  /** Indexes into the matrix columns that belong to this family. */
  members: readonly number[];
}

/** Columns grouped by operator family, in first-seen order: the sm layout above 8 operators. */
export function groupColumnsByFamily(columns: readonly AppliedColumn[]): FamilyColumn[] {
  const groups = new Map<string, number[]>();
  for (const column of columns) {
    const members = groups.get(column.family) ?? [];
    members.push(column.index);
    groups.set(column.family, members);
  }
  return [...groups.entries()].map(([family, members]) => ({ family, members }));
}

/** A family cell: applied if any member applied, unmatched if targeted but none matched, else blank. */
export function familyCell(
  row: AppliedRow,
  members: readonly number[],
): { state: AppliedCell; applied: number; targeted: number } {
  let applied = 0;
  let targeted = 0;
  for (const index of members) {
    const cell = row.cells[index];
    if (!cell || cell.state === 'untargeted') continue;
    targeted += 1;
    if (cell.state === 'applied') applied += 1;
  }
  return { state: applied > 0 ? 'applied' : targeted > 0 ? 'unmatched' : 'untargeted', applied, targeted };
}

export type CoverageGroup = 'property' | 'fault kind' | 'attack kind' | 'band' | 'hard feature';

export interface CoverageRow {
  group: CoverageGroup;
  key: string;
  before: number;
  after: number;
  delta: number;
}

/** Property, fault-kind, attack-kind, band and hard-feature counts, before and after. */
export function coverageRows(before: CoverageReport, after: CoverageReport): CoverageRow[] {
  const sections: [CoverageGroup, Record<string, number>, Record<string, number>][] = [
    ['property', before.properties, after.properties],
    ['fault kind', before.fault_kinds, after.fault_kinds],
    ['attack kind', before.attack_kinds, after.attack_kinds],
    ['band', before.bands, after.bands],
    ['hard feature', before.hard_features, after.hard_features],
  ];
  return sections.flatMap(([group, b, a]) => {
    const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
    return keys.map((key) => {
      const x = b[key] ?? 0;
      const y = a[key] ?? 0;
      return { group, key, before: x, after: y, delta: y - x };
    });
  });
}

/** Gaps the mutation closed (in before, not after) and ones it opened. */
export function gapChanges(before: CoverageReport, after: CoverageReport): { closed: string[]; opened: string[] } {
  return {
    closed: before.gaps.filter((g) => !after.gaps.includes(g)),
    opened: after.gaps.filter((g) => !before.gaps.includes(g)),
  };
}
