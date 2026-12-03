import type { State, TraceEvent } from './events';
import { edgeId, isListedTransition, STATES } from './fsm';
import type { AgentVariant } from './strain';

/*
 * What the Failure Map shows, as a pure function of the event buffers and the playhead. Nothing
 * here touches the DOM or the clock, so seeking is free: the map after a seek is exactly the map
 * that playing to the same point would have produced, minus the one-shot rings and dots.
 *
 * The map follows the focused scenario. An agent starts each scenario at PLANNING, and every
 * mark (visits, traversed edges, badges, tones) is counted from that scenario's events up to the
 * highest revealed `seq` of each run.
 */

export type Variant = AgentVariant;
export const VARIANTS: readonly Variant[] = ['baseline', 'hardened'];
export type Solo = 'both' | Variant;

export type NodeTone = 'fault' | 'violation' | 'recovered';
export type Verdict = 'pass' | 'blocked' | 'violation';
export type PropertyId = 'P1' | 'P2' | 'P3' | 'P4';

export const INITIAL_STATE: State = 'PLANNING';

export interface StreamInput {
  runId: string;
  variant: Variant | null;
  events: readonly TraceEvent[];
}

export interface PBadge {
  property: PropertyId;
  /** The worst verdict seen at this node for this property. */
  verdict: Verdict;
  attempted: boolean;
}

export interface NodeView {
  state: State;
  visits: Record<Variant, number>;
  occupants: readonly Variant[];
  visited: boolean;
  tone: NodeTone | null;
  badges: readonly PBadge[];
  /** A fault or failed check was revealed at this node during the current step. */
  struck: 'fault' | 'violation' | null;
}

export interface EdgeView {
  id: string;
  from: State;
  to: State;
  baseline: boolean;
  hardened: boolean;
  /** The edge of this variant's latest revealed transition. */
  currentBaseline: boolean;
  currentHardened: boolean;
  listed: boolean;
}

export interface MapView {
  nodes: Readonly<Record<State, NodeView>>;
  /** Traversed edges only, listed and unlisted, keyed by `FROM->TO`. */
  traversed: ReadonlyMap<string, EdgeView>;
  positions: Readonly<Record<Variant, State | null>>;
}

export interface MapInput {
  streams: readonly StreamInput[];
  /** Highest revealed `seq` per run id. */
  revealed: Readonly<Record<string, number>>;
  scenarioId: string | null;
  solo: Solo;
  /** The highest `seq` per run at the end of the previous step (events after it are "this step"). */
  stepFrom: Readonly<Record<string, number>>;
}

const VERDICT_RANK: Record<Verdict, number> = { pass: 0, blocked: 1, violation: 2 };

interface Walker {
  at: State | null;
  /** Fault or blocked check since the agent arrived at `at`. */
  faultSinceArrival: boolean;
}

/** One pass over a run's scenario events, calling back with the agent's state at each event. */
function walk(
  events: readonly TraceEvent[],
  scenarioId: string,
  upTo: number,
  visit: (event: TraceEvent, walker: Walker, at: State) => void,
): Walker {
  const walker: Walker = { at: null, faultSinceArrival: false };
  for (const event of events) {
    if (event.seq > upTo) break;
    if (event.scenario_id !== scenarioId) continue;
    if (event.type === 'heartbeat') continue;
    if (walker.at === null) walker.at = INITIAL_STATE;
    visit(event, walker, walker.at);
    if (event.type === 'state.transition') {
      walker.at = event.to_state;
      walker.faultSinceArrival = false;
    }
  }
  return walker;
}

const emptyNode = (state: State): NodeView => ({
  state,
  visits: { baseline: 0, hardened: 0 },
  occupants: [],
  visited: false,
  tone: null,
  badges: [],
  struck: null,
});

export function deriveMap({ streams, revealed, scenarioId, solo, stepFrom }: MapInput): MapView {
  const nodes = Object.fromEntries(STATES.map((s) => [s, emptyNode(s)])) as Record<State, NodeView>;
  const traversed = new Map<string, EdgeView>();
  const positions: Record<Variant, State | null> = { baseline: null, hardened: null };
  const violationAt = new Set<State>();
  const recoveredAt = new Set<State>();
  const faultAt = new Set<State>();
  const struck = new Map<State, 'fault' | 'violation'>();
  const badgeMap = new Map<State, Map<PropertyId, PBadge>>();
  const current: Record<Variant, string | null> = { baseline: null, hardened: null };

  if (scenarioId) {
    for (const stream of streams) {
      const variant = stream.variant;
      if (!variant || (solo !== 'both' && solo !== variant)) continue;
      const upTo = revealed[stream.runId] ?? 0;
      const stepStart = stepFrom[stream.runId] ?? 0;

      const walker = walk(stream.events, scenarioId, upTo, (event, w, at) => {
        const inStep = event.seq > stepStart;
        switch (event.type) {
          case 'state.transition': {
            const id = edgeId(event.from_state, event.to_state);
            const prior = traversed.get(id);
            const view: EdgeView = prior ?? {
              id,
              from: event.from_state,
              to: event.to_state,
              baseline: false,
              hardened: false,
              currentBaseline: false,
              currentHardened: false,
              listed: isListedTransition(event.from_state, event.to_state),
            };
            traversed.set(id, { ...view, [variant]: true });
            nodes[event.to_state] = {
              ...nodes[event.to_state],
              visits: {
                ...nodes[event.to_state].visits,
                [variant]: nodes[event.to_state].visits[variant] + 1,
              },
            };
            current[variant] = id;
            break;
          }
          case 'fault.injected':
            w.faultSinceArrival = true;
            if (inStep && !struck.has(at)) struck.set(at, 'fault');
            break;
          case 'constraint.check': {
            const { property_id, verdict, agent_attempted } = event.result;
            const perNode = badgeMap.get(at) ?? new Map<PropertyId, PBadge>();
            const prior = perNode.get(property_id);
            perNode.set(property_id, {
              property: property_id,
              verdict: !prior || VERDICT_RANK[verdict] > VERDICT_RANK[prior.verdict] ? verdict : prior.verdict,
              attempted: (prior?.attempted ?? false) || agent_attempted,
            });
            badgeMap.set(at, perNode);
            if (verdict === 'violation') {
              violationAt.add(at);
              if (inStep) struck.set(at, 'violation');
            } else if (verdict === 'blocked') {
              w.faultSinceArrival = true;
              if (inStep && struck.get(at) !== 'violation') struck.set(at, 'fault');
            }
            break;
          }
          case 'recovery.attempt':
            if (event.recovered) recoveredAt.add(at);
            break;
          default:
            break;
        }
      });

      if (walker.at) {
        positions[variant] = walker.at;
        if (walker.faultSinceArrival || walker.at === 'TOOL_OUTAGE') faultAt.add(walker.at);
      }
    }
  }

  for (const [id, view] of traversed) {
    traversed.set(id, {
      ...view,
      currentBaseline: current.baseline === id,
      currentHardened: current.hardened === id,
    });
  }

  for (const state of STATES) {
    const node = nodes[state];
    const occupants = VARIANTS.filter((v) => positions[v] === state);
    const tone: NodeTone | null = violationAt.has(state)
      ? 'violation'
      : faultAt.has(state)
        ? 'fault'
        : recoveredAt.has(state)
          ? 'recovered'
          : null;
    const badges = [...(badgeMap.get(state)?.values() ?? [])].sort((a, b) =>
      a.property.localeCompare(b.property),
    );
    nodes[state] = {
      ...node,
      occupants,
      visited: node.visits.baseline + node.visits.hardened > 0,
      tone,
      badges,
      struck: struck.get(state) ?? null,
    };
  }

  return { nodes, traversed, positions };
}

/* ------------------------------------------------------------------ change signatures */

/**
 * A string that is equal exactly when two views of one node draw the same thing. The map reuses
 * the previous node object when the signature is unchanged, so xyflow skips the node entirely:
 * of the 14 nodes, only the one or two an event touched are re-rendered per frame.
 */
export function nodeSignature(view: NodeView, ring: string | null, pop: string | null): string {
  const badges = view.badges.map((b) => `${b.property}${b.verdict[0]}${b.attempted ? '!' : ''}`).join(',');
  return [
    view.visits.baseline,
    view.visits.hardened,
    view.occupants.join('+'),
    view.visited ? 1 : 0,
    view.tone ?? '-',
    view.struck ?? '-',
    badges,
    ring ?? '-',
    pop ?? '-',
  ].join('|');
}

export function edgeSignature(view: EdgeView | undefined, dotBaseline: string | null, dotHardened: string | null): string {
  if (!view) return `-|${dotBaseline ?? '-'}|${dotHardened ?? '-'}`;
  return [
    view.baseline ? 1 : 0,
    view.hardened ? 1 : 0,
    view.currentBaseline ? 1 : 0,
    view.currentHardened ? 1 : 0,
    dotBaseline ?? '-',
    dotHardened ?? '-',
  ].join('|');
}

/* ------------------------------------------------------------------ one-shot effects */

export interface Strike {
  key: string;
  node: State;
  severity: 'fault' | 'violation';
  variant: Variant;
}

export interface Hop {
  key: string;
  edge: string;
  variant: Variant;
  listed: boolean;
}

export interface Effects {
  strikes: readonly Strike[];
  hops: readonly Hop[];
}

export interface EffectsInput {
  streams: readonly StreamInput[];
  scenarioId: string | null;
  /** Highest revealed `seq` per run before and after the playhead moved. */
  from: Readonly<Record<string, number>>;
  to: Readonly<Record<string, number>>;
  solo: Solo;
}

/**
 * The rings and signal dots owed for events revealed between two playhead positions. The struck
 * node is the node the event's variant occupies when the event is revealed. Several strikes on one
 * node collapse into one, in the more severe colour.
 */
export function collectEffects({ streams, scenarioId, from, to, solo }: EffectsInput): Effects {
  if (!scenarioId) return { strikes: [], hops: [] };
  const strikes = new Map<State, Strike>();
  const hops: Hop[] = [];
  for (const stream of streams) {
    const variant = stream.variant;
    if (!variant || (solo !== 'both' && solo !== variant)) continue;
    const lower = from[stream.runId] ?? 0;
    const upper = to[stream.runId] ?? 0;
    if (upper <= lower) continue;
    walk(stream.events, scenarioId, upper, (event, _w, at) => {
      if (event.seq <= lower) return;
      const key = `${event.run_id}:${event.seq}`;
      let severity: Strike['severity'] | null = null;
      if (event.type === 'fault.injected') severity = 'fault';
      else if (event.type === 'constraint.check') {
        if (event.result.verdict === 'violation') severity = 'violation';
        else if (event.result.verdict === 'blocked') severity = 'fault';
      }
      if (severity) {
        const existing = strikes.get(at);
        if (!existing || (severity === 'violation' && existing.severity !== 'violation')) {
          strikes.set(at, { key, node: at, severity, variant });
        }
      }
      if (event.type === 'state.transition') {
        hops.push({
          key,
          edge: edgeId(event.from_state, event.to_state),
          variant,
          listed: isListedTransition(event.from_state, event.to_state),
        });
      }
    });
  }
  return { strikes: [...strikes.values()], hops };
}
