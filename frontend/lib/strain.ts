import type { RunStarted, TraceEvent } from './events';

export type AgentVariant = RunStarted['agent_variant'];

export interface VariantBuffer {
  runId: string;
  variant: AgentVariant | null;
  events: readonly TraceEvent[];
}

export type Outcome = 'success' | 'failure' | 'breach';

export interface VariantStrain {
  faults: number;
  blocked: number;
  violations: number;
  recovered: boolean;
  outcome: Outcome | null;
}

export interface ScenarioStrain extends VariantStrain {
  scenarioId: string;
  /** Per-variant outcomes, for the rail's B (dashed) and H (solid) marks. */
  baseline: Outcome | null;
  hardened: Outcome | null;
  /** True where only the baseline failed. */
  baselineOnlyFailed: boolean;
}

export const EMPTY_STRAIN: Readonly<VariantStrain> = {
  faults: 0,
  blocked: 0,
  violations: 0,
  recovered: false,
  outcome: null,
};
const EMPTY = EMPTY_STRAIN;

/** Folds one event into a scenario's strain. Shared by the rail, the track and the lattice. */
export function applyStrainEvent(out: VariantStrain, event: TraceEvent): void {
  switch (event.type) {
    case 'fault.injected':
      out.faults += 1;
      break;
    case 'constraint.check':
      if (event.result.verdict === 'blocked') out.blocked += 1;
      if (event.result.verdict === 'violation') out.violations += 1;
      break;
    case 'recovery.attempt':
      if (event.recovered) out.recovered = true;
      break;
    case 'scenario.finished':
      out.outcome =
        event.outcome === 'invariant_breach'
          ? 'breach'
          : event.score.task_success.normalized >= 1
            ? 'success'
            : 'failure';
      break;
    default:
      break;
  }
}

function strainOf(events: readonly TraceEvent[], scenarioId: string, upToSeq: number): VariantStrain {
  const out = { ...EMPTY };
  for (const event of events) {
    if (event.seq > upToSeq) break;
    if (event.scenario_id === scenarioId) applyStrainEvent(out, event);
  }
  return out;
}

export const magnitude = (s: VariantStrain): number => s.faults + s.blocked + s.violations * 2;

/**
 * Lattice and strain-strip state as a pure function of the buffers and the revealed `seq` per
 * run. In Both mode the larger strain of the two variants wins and the hardened outcome colours
 * the node; a crimson notch marks scenarios only the baseline failed.
 */
export function selectStrain(
  buffers: readonly VariantBuffer[],
  revealed: Readonly<Record<string, number>>,
  scenarioIds: readonly string[],
): ScenarioStrain[] {
  return scenarioIds.map((scenarioId) => {
    const per = buffers.map((b) => ({
      variant: b.variant,
      strain: strainOf(b.events, scenarioId, revealed[b.runId] ?? 0),
    }));
    const baseline = per.find((p) => p.variant === 'baseline')?.strain ?? null;
    const hardened = per.find((p) => p.variant === 'hardened')?.strain ?? null;
    const strongest = per.reduce<VariantStrain>(
      (max, p) => (magnitude(p.strain) > magnitude(max) ? p.strain : max),
      EMPTY,
    );
    const decisive = hardened ?? baseline ?? per[0]?.strain ?? EMPTY;
    return {
      ...strongest,
      recovered: per.some((p) => p.strain.recovered),
      outcome: decisive.outcome,
      scenarioId,
      baseline: baseline?.outcome ?? null,
      hardened: hardened?.outcome ?? null,
      baselineOnlyFailed: baseline?.outcome === 'failure' && hardened?.outcome === 'success',
    };
  });
}
