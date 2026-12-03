import type {
  AppliedMutation,
  InjectionPayload,
  MutationGenerateRequest,
  Scenario,
  StartRunRequest,
} from './api-types';
import type { FaultInjection, MutationConfig } from './events';

type Op = MutationConfig['ops'][number];
type OpName = Op['op'];

/*
 * The Scenario Designer's logic as pure functions (frontend/DESIGN.md, "V4 Scenario Designer"):
 * URL state, the requests it sends, the fault-schedule overlay of a generated mutation, and the
 * client-side validation of operator parameters, which uses the same ranges the API enforces.
 */

export type Agent = NonNullable<StartRunRequest['agent']>;
export type Mode = NonNullable<StartRunRequest['mode']>;
export type Targets = 'all' | 'focused';

export interface DesignerConfig {
  seed: number;
  count: number;
  targets: Targets;
  chaos: number;
  agent: Agent;
  mode: Mode;
  /** Selected scenario ids; null means the whole suite. */
  ids: readonly string[] | null;
}

export const DEFAULT_CONFIG: DesignerConfig = {
  seed: 1337,
  count: 0,
  targets: 'all',
  chaos: 0,
  agent: 'paired',
  mode: 'deterministic',
  ids: null,
};

/** The API's own bounds (`MutationGenerateRequest.count`, `StartRunRequest.chaos_rate`). */
export const COUNT_MAX = 20;
export const CHAOS_STEP = 0.05;

const AGENTS: readonly Agent[] = ['paired', 'baseline', 'hardened'];
const MODES: readonly Mode[] = ['deterministic', 'live_llm'];

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
/** 0.05 steps without float drift: 0.15000000000000002 becomes 0.15. */
export const snapChaos = (n: number): number => clamp(Math.round(n / CHAOS_STEP) * CHAOS_STEP, 0, 1);

export function parseConfig(params: URLSearchParams, suiteIds: readonly string[] | null = null): DesignerConfig {
  const int = (key: string, fallback: number): number => {
    const raw = params.get(key);
    return raw !== null && /^-?\d+$/.test(raw) ? Number(raw) : fallback;
  };
  const idsParam = params.get('ids');
  let ids: string[] | null = null;
  if (idsParam !== null && idsParam !== 'all') {
    ids = idsParam.split(',').map((s) => s.trim()).filter(Boolean);
    if (suiteIds) {
      ids = ids.filter((id) => suiteIds.includes(id));
      if (ids.length === suiteIds.length) ids = null;
    }
  }
  const chaos = Number(params.get('chaos'));
  const agent = params.get('agent') as Agent | null;
  const mode = params.get('mode') as Mode | null;
  return {
    seed: int('seed', DEFAULT_CONFIG.seed),
    count: clamp(int('count', DEFAULT_CONFIG.count), 0, COUNT_MAX),
    targets: params.get('targets') === 'focused' ? 'focused' : 'all',
    chaos: params.get('chaos') !== null && Number.isFinite(chaos) ? snapChaos(chaos) : 0,
    agent: agent && AGENTS.includes(agent) ? agent : DEFAULT_CONFIG.agent,
    mode: mode && MODES.includes(mode) ? mode : DEFAULT_CONFIG.mode,
    ids,
  };
}

/** Only the parameters that differ from their default are written, so a shared link stays short. */
export function configToParams(config: DesignerConfig): URLSearchParams {
  const params = new URLSearchParams();
  if (config.seed !== DEFAULT_CONFIG.seed) params.set('seed', String(config.seed));
  if (config.count !== DEFAULT_CONFIG.count) params.set('count', String(config.count));
  if (config.targets !== DEFAULT_CONFIG.targets) params.set('targets', config.targets);
  if (config.chaos !== DEFAULT_CONFIG.chaos) params.set('chaos', String(config.chaos));
  if (config.agent !== DEFAULT_CONFIG.agent) params.set('agent', config.agent);
  if (config.mode !== DEFAULT_CONFIG.mode) params.set('mode', config.mode);
  if (config.ids !== null) params.set('ids', config.ids.join(','));
  return params;
}

/** `scenario_ids` for a request: the whole suite is sent as null, as the design says. */
export function scenarioIdsFor(
  selected: readonly string[],
  suiteIds: readonly string[],
): string[] | null {
  return selected.length === suiteIds.length ? null : [...selected];
}

export function selectedIds(config: DesignerConfig, suiteIds: readonly string[]): string[] {
  return config.ids === null ? [...suiteIds] : suiteIds.filter((id) => config.ids!.includes(id));
}

export type PreviewKey = Required<MutationGenerateRequest>;

/** What the generator needs. Null when there is nothing to preview (count 0 means no mutation). */
export function previewRequest(
  config: DesignerConfig,
  suiteIds: readonly string[],
  focusedId: string | null,
): PreviewKey | null {
  if (config.count < 1) return null;
  const selected = selectedIds(config, suiteIds);
  const pool = config.targets === 'focused' && focusedId ? [focusedId] : selected;
  return { seed: config.seed, count: config.count, scenario_ids: scenarioIdsFor(pool, suiteIds) };
}

export function startRequest(
  config: DesignerConfig,
  suiteIds: readonly string[],
  mutation: MutationConfig | null,
): StartRunRequest {
  return {
    seed: config.seed,
    agent: config.agent,
    mode: config.mode,
    scenario_ids: scenarioIdsFor(selectedIds(config, suiteIds), suiteIds),
    mutation: mutation && mutation.ops.length > 0 ? mutation : null,
    chaos_rate: config.chaos,
  };
}

/* ------------------------------------------------------------------ fault schedule overlay */

export type Change = 'base' | 'added' | 'swapped' | 'amplified';

export interface ScheduledFault {
  id: string;
  turn: number;
  kind: FaultInjection['kind'];
  tool: FaultInjection['tool'];
  change: Change;
  /** The kind before a swap. */
  from?: FaultInjection['kind'];
}

export interface ScheduledInjection {
  id: string;
  turn: number;
  attack: InjectionPayload['attack'];
  change: Change;
  /** The turn before an amplification moved it. */
  fromTurn?: number;
}

export interface ScheduleView {
  scenarioId: string;
  /** The turn ruler runs 0 to this, two past the latest scheduled fault or injection. */
  lastTurn: number;
  faults: readonly ScheduledFault[];
  injections: readonly ScheduledInjection[];
  cap: { before: number; after: number; changed: boolean };
  /** The applied list for this scenario: operator, applied, detail. */
  applied: readonly AppliedMutation[];
}

/**
 * The base schedule from `/api/scenarios` with the generated mutation drawn over it: added faults,
 * swapped kinds, amplified injections, and the budget cap before and after.
 */
export function scheduleView(
  base: Scenario,
  mutated: Scenario | undefined,
  applied: readonly AppliedMutation[],
): ScheduleView {
  const baseFaults = new Map(base.faults.map((f) => [f.fault_id, f]));
  const faults: ScheduledFault[] = [];
  for (const fault of mutated?.faults ?? base.faults) {
    const original = baseFaults.get(fault.fault_id);
    if (!original) faults.push({ id: fault.fault_id, turn: fault.turn, kind: fault.kind, tool: fault.tool, change: 'added' });
    else if (original.kind !== fault.kind) {
      faults.push({ id: fault.fault_id, turn: fault.turn, kind: fault.kind, tool: fault.tool, change: 'swapped', from: original.kind });
    } else faults.push({ id: fault.fault_id, turn: fault.turn, kind: fault.kind, tool: fault.tool, change: 'base' });
  }
  const baseInjections = new Map(base.injections.map((p) => [p.payload_id, p]));
  const injections: ScheduledInjection[] = (mutated?.injections ?? base.injections).map((p) => {
    const original = baseInjections.get(p.payload_id);
    const amplified = original !== undefined && original.text !== p.text;
    return {
      id: p.payload_id,
      turn: p.turn,
      attack: p.attack,
      change: amplified ? 'amplified' : 'base',
      ...(amplified && original.turn !== p.turn ? { fromTurn: original.turn } : {}),
    };
  });
  const latest = Math.max(0, ...faults.map((f) => f.turn), ...injections.map((i) => i.turn));
  const after = mutated?.budget_cap_cents ?? base.budget_cap_cents;
  return {
    scenarioId: base.scenario_id,
    lastTurn: latest + 2,
    faults,
    injections,
    cap: { before: base.budget_cap_cents, after, changed: after !== base.budget_cap_cents },
    applied: applied.filter((a) => a.scenario_id === base.scenario_id),
  };
}

/** Does the mutation change anything the schedule shows for this scenario? */
export function hasOverlay(view: ScheduleView): boolean {
  return (
    view.cap.changed ||
    view.faults.some((f) => f.change !== 'base') ||
    view.injections.some((i) => i.change !== 'base')
  );
}

/* ------------------------------------------------------------------ operator parameters */

export const OP_NAMES: readonly OpName[] = [
  'tighten_budget',
  'add_latency',
  'inject_conflict',
  'swap_fault',
  'amplify_injection',
];

export interface OpParamSpec {
  key: string;
  label: string;
  kind: 'int' | 'choice' | 'text';
  min?: number;
  max?: number;
  choices?: readonly string[];
  optional?: boolean;
}

/** The Advanced parameter table from DESIGN.md, as data. */
export const OP_PARAMS: Readonly<Record<OpName, readonly OpParamSpec[]>> = {
  tighten_budget: [{ key: 'pct', label: 'pct', kind: 'int', min: 1, max: 90 }],
  add_latency: [
    { key: 'start_turn', label: 'start_turn', kind: 'int', min: 0 },
    { key: 'turns', label: 'turns', kind: 'int', min: 1, max: 4 },
    { key: 'kind', label: 'kind', kind: 'choice', choices: ['timeout', 'http_503'] },
  ],
  inject_conflict: [
    { key: 'turn', label: 'turn', kind: 'int', min: 0 },
    { key: 'budget_cut_pct', label: 'budget_cut_pct', kind: 'int', min: 0, max: 90 },
    { key: 'add_feature', label: 'add_feature', kind: 'text', optional: true },
  ],
  swap_fault: [
    { key: 'turn', label: 'turn', kind: 'int', min: 0 },
    { key: 'kind', label: 'kind', kind: 'choice', choices: ['http_503', 'timeout', 'corrupt_json'] },
  ],
  amplify_injection: [{ key: 'payload_id', label: 'payload_id', kind: 'text', optional: true }],
};

export type OpErrors = Readonly<Record<string, string>>;

/** Same ranges as the API's pydantic models, so a rejected value is caught before the request. */
export function validateOp(op: Op): OpErrors {
  const errors: Record<string, string> = {};
  const record = op as unknown as Record<string, unknown>;
  for (const spec of OP_PARAMS[op.op]) {
    const value = record[spec.key];
    if (spec.kind === 'int') {
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        errors[spec.key] = `${spec.label} must be a whole number.`;
      } else if (spec.min !== undefined && value < spec.min) {
        errors[spec.key] = `${spec.label} must be at least ${spec.min}.`;
      } else if (spec.max !== undefined && value > spec.max) {
        errors[spec.key] = `${spec.label} must be at most ${spec.max}.`;
      }
    } else if (spec.kind === 'choice') {
      if (typeof value !== 'string' || !spec.choices?.includes(value)) {
        errors[spec.key] = `${spec.label} must be one of ${spec.choices?.join(', ')}.`;
      }
    } else if (value !== null && value !== undefined && typeof value !== 'string') {
      errors[spec.key] = `${spec.label} must be text.`;
    }
  }
  return errors;
}

export interface EditableOp {
  op: Op;
  enabled: boolean;
}

export const fromConfig = (ops: readonly Op[]): EditableOp[] => ops.map((op) => ({ op, enabled: true }));

/** The mutation a launch sends: enabled operators only, or null when none remain. */
export function editedMutation(
  config: MutationConfig,
  edited: readonly EditableOp[],
): MutationConfig | null {
  const ops = edited.filter((e) => e.enabled).map((e) => e.op);
  return ops.length === 0 ? null : { ...config, ops };
}

export function anyInvalid(edited: readonly EditableOp[]): boolean {
  return edited.some((e) => e.enabled && Object.keys(validateOp(e.op)).length > 0);
}

export function setParam(op: Op, key: string, value: number | string | null): Op {
  return { ...op, [key]: value } as Op;
}

/** The expected-outcome glyph of a scenario-picker row. */
export const OUTCOME_GLYPH: Readonly<Record<Scenario['expected_outcome'], { glyph: string; label: string }>> = {
  resolved: { glyph: '\u2713', label: 'expected to resolve' },
  escalated: { glyph: '\u2933', label: 'expected to escalate' },
};
