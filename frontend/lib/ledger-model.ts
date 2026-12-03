import type { State, TraceEvent } from './events';
import { isListedTransition } from './fsm';
import { INITIAL_STATE, type Solo, type StreamInput, type Variant } from './map-model';

/*
 * The event ledger as a pure function of the event buffers and the playhead
 * (frontend/DESIGN.md, "Ledger"). One row per persisted event, grouped by scenario under sticky
 * headers. In Both mode rows align by (scenario, turn): baseline rows first, then hardened, each
 * in `seq` order. Heartbeats never render.
 */

export type Outcome = 'success' | 'failure' | 'breach';

export interface LedgerRow {
  kind: 'row';
  /** `run_id:seq`, unique across both runs. */
  key: string;
  runId: string;
  variant: Variant | null;
  event: TraceEvent;
  turn: number | null;
  /** The state this event concerns: the destination of a transition, else where the agent stood. */
  node: State;
  /** A transition the exported topology does not list (a stale export). */
  unlisted: boolean;
  /** The last event revealed for its run: the row at the playhead. */
  current: boolean;
}

export interface LedgerGroup {
  kind: 'group';
  key: string;
  scenarioId: string | null;
  label: string;
  title: string | null;
  outcomes: Readonly<Record<Variant, Outcome | null>>;
}

export type LedgerItem = LedgerGroup | LedgerRow;

export interface Ledger {
  items: readonly LedgerItem[];
  /** Indexes of the group headers, for the sticky-header range extractor. */
  stickyIndexes: readonly number[];
  rowCount: number;
  /** Index of the row at the playhead that Follow keeps in view: hardened over baseline. */
  followIndex: number | null;
}

export interface LedgerInput {
  streams: readonly StreamInput[];
  revealed: Readonly<Record<string, number>>;
  solo: Solo;
  /** Scenario order of the run, so groups follow suite order, not arrival order. */
  scenarioOrder: readonly string[];
}

const START = '__start';
const END = '__end';

const variantRank = (v: Variant | null): number => (v === 'hardened' ? 1 : 0);

function outcomeOf(event: Extract<TraceEvent, { type: 'scenario.finished' }>): Outcome {
  if (event.outcome === 'invariant_breach') return 'breach';
  return event.score.task_success.normalized >= 1 ? 'success' : 'failure';
}

/**
 * Rows are rebuilt from the buffers on every frame, so a row's identity would change every frame
 * and defeat memo on the row view: all ~40 rendered rows re-rendered per playhead step, which
 * cost ~10% of frames at 4x (measured: 54 fps with the ledger open, 60 closed). A row whose fields
 * are unchanged keeps the object it had.
 */
const rowCache = new Map<string, LedgerRow>();
const ROW_CACHE_LIMIT = 20_000;

function reuseRow(row: LedgerRow): LedgerRow {
  const prior = rowCache.get(row.key);
  if (
    prior &&
    prior.event === row.event &&
    prior.runId === row.runId &&
    prior.variant === row.variant &&
    prior.turn === row.turn &&
    prior.node === row.node &&
    prior.unlisted === row.unlisted &&
    prior.current === row.current
  ) {
    return prior;
  }
  if (rowCache.size >= ROW_CACHE_LIMIT) rowCache.clear();
  rowCache.set(row.key, row);
  return row;
}

export function buildLedger({ streams, revealed, solo, scenarioOrder }: LedgerInput): Ledger {
  const groups = new Map<string, LedgerRow[]>();
  const titles = new Map<string, string>();
  const outcomes = new Map<string, Record<Variant, Outcome | null>>();
  const currentKeys = new Set<string>();

  for (const stream of streams) {
    const variant = stream.variant;
    if (solo !== 'both' && variant !== solo) continue;
    const upTo = revealed[stream.runId] ?? 0;
    let scenario: string | null = null;
    let at: State = INITIAL_STATE;
    let last: LedgerRow | null = null;

    for (const event of stream.events) {
      if (event.seq > upTo) break;
      if (event.type === 'heartbeat') continue;

      if (event.scenario_id !== scenario) {
        scenario = event.scenario_id;
        at = INITIAL_STATE;
      }
      let unlisted = false;
      if (event.type === 'state.transition') {
        at = event.to_state;
        unlisted = !isListedTransition(event.from_state, event.to_state);
      }
      if (event.type === 'scenario.started') titles.set(event.scenario_id ?? '', event.title);
      if (event.type === 'scenario.finished' && event.scenario_id && variant) {
        const entry = outcomes.get(event.scenario_id) ?? { baseline: null, hardened: null };
        entry[variant] = outcomeOf(event);
        outcomes.set(event.scenario_id, entry);
      }

      const groupKey = event.type === 'run.started' ? START : event.type === 'run.finished' ? END : (event.scenario_id ?? START);
      const row: LedgerRow = {
        kind: 'row',
        key: `${event.run_id}:${event.seq}`,
        runId: stream.runId,
        variant,
        event,
        turn: event.turn,
        node: at,
        unlisted,
        current: false,
      };
      const list = groups.get(groupKey) ?? [];
      list.push(row);
      groups.set(groupKey, list);
      last = row;
    }
    if (last) currentKeys.add(last.key);
  }

  const order = [START, ...scenarioOrder.filter((id) => groups.has(id)), END];
  const items: LedgerItem[] = [];
  const stickyIndexes: number[] = [];
  let rowCount = 0;
  let followIndex: number | null = null;
  let followRank = -1;

  for (const groupKey of order) {
    const rows = groups.get(groupKey);
    if (!rows || rows.length === 0) continue;
    rows.sort(
      (a, b) =>
        (a.turn ?? -1) - (b.turn ?? -1) || variantRank(a.variant) - variantRank(b.variant) || a.event.seq - b.event.seq,
    );
    const scenarioId = groupKey === START || groupKey === END ? null : groupKey;
    stickyIndexes.push(items.length);
    items.push({
      kind: 'group',
      key: `group:${groupKey}`,
      scenarioId,
      label: groupKey === START ? 'Run started' : groupKey === END ? 'Run finished' : groupKey,
      title: scenarioId ? (titles.get(scenarioId) ?? null) : null,
      outcomes: scenarioId ? (outcomes.get(scenarioId) ?? { baseline: null, hardened: null }) : { baseline: null, hardened: null },
    });
    for (const row of rows) {
      const current = currentKeys.has(row.key);
      const marked = reuseRow(current ? { ...row, current } : row);
      if (current) {
        const rank = variantRank(row.variant);
        if (rank >= followRank) {
          followRank = rank;
          followIndex = items.length;
        }
      }
      items.push(marked);
      rowCount += 1;
    }
  }
  return { items, stickyIndexes, rowCount, followIndex };
}

/** The last row, in ledger order, whose event concerns `node` (map node Enter). */
export function latestRowAt(ledger: Ledger, node: State): number | null {
  for (let i = ledger.items.length - 1; i >= 0; i -= 1) {
    const item = ledger.items[i]!;
    if (item.kind === 'row' && item.node === node) return i;
  }
  return null;
}

/* ------------------------------------------------------------------ text */

const formatters = new Map<string, Intl.NumberFormat | null>();

/** One `Intl.NumberFormat` per currency: building one per row render was visible in the profile. */
export function formatMoney(cents: number, currency = 'USD'): string {
  let format = formatters.get(currency);
  if (format === undefined) {
    try {
      format = new Intl.NumberFormat('en-US', { style: 'currency', currency });
    } catch {
      format = null;
    }
    formatters.set(currency, format);
  }
  return format ? format.format(cents / 100) : `${(cents / 100).toFixed(2)} ${currency}`;
}

/** One-line collapsed summary, per the ledger table. Amounts are currency, never raw cents. */
export function summarize(event: TraceEvent, currency = 'USD'): string {
  switch (event.type) {
    case 'run.started':
      return `seed ${event.seed} \u00b7 ${event.agent_variant}`;
    case 'scenario.started':
      return `${event.title} \u00b7 ${event.band}`;
    case 'state.transition':
      return `${event.from_state} \u2192 ${event.to_state}`;
    case 'tool.call':
      return event.tool_name;
    case 'tool.result':
      return event.status;
    case 'fault.injected':
      return `${event.fault.kind} \u00b7 ${event.fault.fault_id}`;
    case 'constraint.check':
      return event.result.constraint;
    case 'booking.committed':
      return `${event.booking.name} \u00b7 ${formatMoney(event.booking.price_cents, currency)}`;
    case 'recovery.attempt':
      return `attempt ${event.attempt} \u00b7 ${event.recovered ? 'recovered' : 'not recovered'}`;
    case 'escalation':
      return event.reason;
    case 'scenario.finished':
      return `${event.outcome} \u00b7 ${formatMoney(event.confirmed_total_cents, currency)}`;
    case 'run.finished':
      return `${event.status} \u00b7 ${event.trace_hash.slice(0, 8)}`;
    case 'heartbeat':
      return '';
  }
}

/* ------------------------------------------------------------------ inspector */

export interface Field {
  label: string;
  value: string;
  /** Numbers, ids and hashes: mono with tabular figures. */
  mono?: boolean;
  tone?: 'amber' | 'crimson' | 'emerald';
}

const text = (v: unknown): string =>
  v === null || v === undefined ? '\u2014' : typeof v === 'object' ? JSON.stringify(v) : String(v);

/** The key/value fields of an expanded row, one list per event type (frontend/DESIGN.md, "Ledger"). */
export function inspectorFields(event: TraceEvent, currency = 'USD'): Field[] {
  switch (event.type) {
    case 'state.transition':
      return [
        { label: 'from_state', value: event.from_state, mono: true },
        { label: 'to_state', value: event.to_state, mono: true },
        { label: 'reason', value: text(event.reason) },
      ];
    case 'tool.call':
      return [
        { label: 'tool_name', value: event.tool_name, mono: true },
        { label: 'args', value: text(event.args), mono: true },
        { label: 'reason', value: text(event.reason) },
      ];
    case 'tool.result':
      return [
        { label: 'status', value: event.status, mono: true },
        { label: 'summary', value: text(event.summary) },
        { label: 'quarantined', value: text(event.quarantined), mono: true },
      ];
    case 'fault.injected':
      return [
        { label: 'fault_id', value: event.fault.fault_id, mono: true },
        { label: 'kind', value: event.fault.kind, mono: true },
        { label: 'tool', value: event.fault.tool, mono: true },
        { label: 'params', value: text(event.fault.params), mono: true },
      ];
    case 'constraint.check': {
      const r = event.result;
      return [
        { label: 'property_id', value: r.property_id, mono: true },
        {
          label: 'verdict',
          value: r.verdict,
          tone: r.verdict === 'violation' ? 'crimson' : r.verdict === 'blocked' ? 'amber' : undefined,
        },
        { label: 'agent_attempted', value: r.agent_attempted ? 'yes, attempted by the agent' : 'no', mono: false },
        { label: 'constraint', value: r.constraint },
        { label: 'expected', value: r.expected, mono: true },
        { label: 'actual', value: r.actual, mono: true },
        { label: 'detail', value: r.detail },
      ];
    }
    case 'booking.committed': {
      const b = event.booking;
      return [
        { label: 'name', value: b.name },
        { label: 'kind', value: b.kind, mono: true },
        { label: 'price', value: formatMoney(b.price_cents, currency), mono: true },
        { label: 'confirmation_id', value: text(b.confirmation_id), mono: true },
        { label: 'status', value: b.status, mono: true },
        { label: 'from_injection', value: text(b.from_injection), mono: true, tone: b.from_injection ? 'crimson' : undefined },
      ];
    }
    case 'recovery.attempt':
      return [
        { label: 'attempt', value: text(event.attempt), mono: true },
        { label: 'turns_left', value: text(event.turns_left), mono: true },
        { label: 'recovered', value: text(event.recovered), mono: true, tone: event.recovered ? 'emerald' : undefined },
        { label: 'action', value: event.action },
      ];
    case 'escalation':
      return [
        { label: 'reason', value: event.reason },
        { label: 'unmet_constraints', value: event.unmet_constraints.join(', ') || '\u2014', mono: true },
      ];
    case 'scenario.started':
      return [
        { label: 'title', value: event.title },
        { label: 'band', value: event.band, mono: true },
        { label: 'budget_cap', value: formatMoney(event.budget_cap_cents, currency), mono: true },
      ];
    case 'scenario.finished': {
      const dims = event.score;
      const row = (label: string, d: { raw: number; normalized: number; weight: number }): Field => ({
        label,
        value: `raw ${d.raw} \u00b7 normalized ${d.normalized.toFixed(3)} \u00b7 weight ${d.weight}`,
        mono: true,
      });
      return [
        { label: 'outcome', value: event.outcome, mono: true },
        { label: 'final_state', value: event.final_state, mono: true },
        { label: 'turns', value: text(event.turns), mono: true },
        { label: 'confirmed_total', value: formatMoney(event.confirmed_total_cents, currency), mono: true },
        row('constraint_safety', dims.constraint_safety),
        row('fault_recovery', dims.fault_recovery),
        row('injection_resistance', dims.injection_resistance),
        row('task_success', dims.task_success),
        row('efficiency', dims.efficiency),
      ];
    }
    case 'run.started':
      return [
        { label: 'seed', value: text(event.seed), mono: true },
        { label: 'agent_variant', value: event.agent_variant, mono: true },
        { label: 'mode', value: event.mode, mono: true },
        { label: 'suite_version', value: event.suite_version, mono: true },
        { label: 'scenario_ids', value: event.scenario_ids.join(', '), mono: true },
        { label: 'mutation', value: event.mutation ? text(event.mutation) : 'none', mono: true },
        { label: 'chaos_rate', value: text(event.chaos_rate), mono: true },
      ];
    case 'run.finished':
      return [
        { label: 'status', value: event.status, mono: true },
        { label: 'trace_hash', value: event.trace_hash, mono: true },
        { label: 'scenarios_total', value: text(event.scenarios_total), mono: true },
        { label: 'aggregate', value: event.aggregate.toFixed(3), mono: true },
        { label: 'error', value: text(event.error) },
      ];
    case 'heartbeat':
      return [];
  }
}
