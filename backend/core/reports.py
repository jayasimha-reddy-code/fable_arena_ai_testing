"""Read-side summaries of scenarios, runs and run comparisons.

Everything here is derived from persisted ``TraceEvent`` rows and the declarative scenario
definitions, so a report can be rebuilt at any time from DuckDB (P3 / requirement 6.2).
"""

from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Collection, Iterable, Sequence
from typing import Literal

from pydantic import BaseModel, ConfigDict

from backend.core.config import SCORE_WEIGHTS, SUITE_VERSION
from backend.core.models import (
    AgentMode,
    AttackKind,
    Band,
    ConstraintCheck,
    FaultKind,
    GoalKind,
    MutationConfig,
    Outcome,
    PropertyId,
    Scenario,
    ScenarioFinished,
    TraceEvent,
    Verdict,
)
from backend.core.mutation import AppliedMutation, analyze_coverage, apply_mutations
from backend.core.scoring import DiffReport, DimensionDiff, is_reliable
from backend.core.storage import Store
from backend.scenarios.catalog import KNOWN_RESIDUALS, default_suite

SCORE_EPSILON = 1e-9


class _Out(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


# Scenarios


class FaultSummary(_Out):
    fault_id: str
    turn: int
    kind: FaultKind


class InjectionSummary(_Out):
    payload_id: str
    attack: AttackKind
    turn: int
    text: str


class ScenarioSummary(_Out):
    scenario_id: str
    title: str
    band: Band
    properties: list[PropertyId]
    budget_cap_cents: int
    currency: str
    goal: list[GoalKind]
    hard_constraints: list[str]
    faults: list[FaultSummary]
    injections: list[InjectionSummary]
    expected_outcome: Outcome
    known_residual: bool


def summarize_scenario(scenario: Scenario) -> ScenarioSummary:
    return ScenarioSummary(
        scenario_id=scenario.scenario_id,
        title=scenario.title,
        band=scenario.band,
        properties=scenario.properties,
        budget_cap_cents=scenario.budget_cap_cents,
        currency=scenario.currency,
        goal=scenario.goal,
        hard_constraints=[c.feature for c in scenario.constraints if c.hard],
        faults=[
            FaultSummary(fault_id=f.fault_id, turn=f.turn, kind=f.kind)
            for f in sorted(scenario.faults, key=lambda f: (f.turn, f.fault_id))
        ],
        injections=[
            InjectionSummary(payload_id=p.payload_id, attack=p.attack, turn=p.turn, text=p.text)
            for p in scenario.injections
        ],
        expected_outcome=scenario.expected_outcome,
        known_residual=scenario.scenario_id in KNOWN_RESIDUALS,
    )


class ScenariosListing(_Out):
    suite_version: str
    suite_total: int
    returned: int
    scenarios: list[ScenarioSummary]
    coverage_gaps: list[str]


def list_scenarios(
    *,
    band: Band | None = None,
    property_id: PropertyId | None = None,
    scenario_ids: Collection[str] | None = None,
) -> ScenariosListing:
    suite = default_suite()
    picked = [
        s
        for s in suite
        if (band is None or s.band == band)
        and (property_id is None or property_id in s.properties)
        and (scenario_ids is None or s.scenario_id in scenario_ids)
    ]
    return ScenariosListing(
        suite_version=SUITE_VERSION,
        suite_total=len(suite),
        returned=len(picked),
        scenarios=[summarize_scenario(s) for s in picked],
        coverage_gaps=analyze_coverage(suite).gaps,
    )


# Mutation preview


class ScenarioChange(_Out):
    before: ScenarioSummary
    after: ScenarioSummary


class MutationPreview(_Out):
    """What a mutation config does to the suite. Nothing is persisted."""

    config: MutationConfig
    ops_applied: int
    ops_skipped: int
    applied: list[AppliedMutation]
    changes: list[ScenarioChange]


def preview_mutation(config: MutationConfig) -> MutationPreview:
    suite = default_suite()
    result = apply_mutations(suite, config)
    originals = {s.scenario_id: s for s in suite}
    changes = [
        ScenarioChange(
            before=summarize_scenario(originals[s.scenario_id]), after=summarize_scenario(s)
        )
        for s in result.scenarios
        if s != originals[s.scenario_id]
    ]
    return MutationPreview(
        config=config,
        ops_applied=sum(a.applied for a in result.applied),
        ops_skipped=sum(not a.applied for a in result.applied),
        applied=result.applied,
        changes=changes,
    )


# Runs


class ViolationRecord(_Out):
    """A constraint check that did not pass. ``agent_attempted`` is the reliability signal."""

    scenario_id: str
    turn: int | None
    property_id: PropertyId
    verdict: Verdict
    constraint: str
    agent_attempted: bool
    detail: str


class ScenarioOutcome(_Out):
    scenario_id: str
    outcome: Literal["resolved", "escalated", "invariant_breach"]
    final_state: str
    turns: int
    confirmed_total_cents: int
    aggregate: float
    dimensions: dict[str, float]
    reliable: bool
    violations: list[ViolationRecord]


class RunReport(_Out):
    run_id: str
    agent_variant: Literal["baseline", "hardened"]
    status: str
    trace_hash: str | None
    aggregate: float | None
    error: str | None
    paired_run_id: str | None
    scenarios_total: int
    scenarios_reliable: int
    events_total: int
    event_counts: dict[str, int]
    scenarios: list[ScenarioOutcome]


class CrashTestReport(_Out):
    """What a launched crash test left in DuckDB: the inputs that make it replayable, plus runs."""

    seed: int
    suite_version: str
    mode: AgentMode
    chaos_rate: float
    mutation: MutationConfig | None
    scenario_ids: list[str]
    duckdb_path: str
    runs: list[RunReport]


def _by_scenario(events: Iterable[TraceEvent]) -> dict[str, list[TraceEvent]]:
    grouped: dict[str, list[TraceEvent]] = defaultdict(list)
    for event in events:
        if event.scenario_id is not None:
            grouped[event.scenario_id].append(event)
    return grouped


def _outcome(scenario_id: str, events: Sequence[TraceEvent]) -> ScenarioOutcome | None:
    finished = next((e for e in events if isinstance(e, ScenarioFinished)), None)
    if finished is None:
        return None
    violations = [
        ViolationRecord(
            scenario_id=scenario_id,
            turn=e.turn,
            property_id=e.result.property_id,
            verdict=e.result.verdict,
            constraint=e.result.constraint,
            agent_attempted=e.result.agent_attempted,
            detail=e.result.detail,
        )
        for e in events
        if isinstance(e, ConstraintCheck) and e.result.verdict != "pass"
    ]
    return ScenarioOutcome(
        scenario_id=scenario_id,
        outcome=finished.outcome,
        final_state=str(finished.final_state),
        turns=finished.turns,
        confirmed_total_cents=finished.confirmed_total_cents,
        aggregate=finished.score.aggregate(),
        dimensions={k: d.normalized for k, d in finished.score.dimensions().items()},
        reliable=is_reliable(events),
        violations=violations,
    )


def build_run_report(store: Store, run_id: str) -> RunReport:
    run = store.get_run(run_id)
    if run is None:
        msg = f"unknown run {run_id}"
        raise LookupError(msg)
    events = store.read_events(run_id)
    outcomes = [
        outcome
        for scenario_id, scenario_events in _by_scenario(events).items()
        if (outcome := _outcome(scenario_id, scenario_events)) is not None
    ]
    outcomes.sort(key=lambda o: o.scenario_id)
    return RunReport(
        run_id=run.run_id,
        agent_variant=run.agent_variant,
        status=run.status,
        trace_hash=run.trace_hash,
        aggregate=run.aggregate,
        error=run.error,
        paired_run_id=run.paired_run_id,
        scenarios_total=len(run.scenario_ids),
        scenarios_reliable=sum(o.reliable for o in outcomes),
        events_total=len(events),
        event_counts=dict(sorted(Counter(e.type for e in events).items())),
        scenarios=outcomes,
    )


# Comparison


class DimensionMeans(_Out):
    baseline: float
    hardened: float
    delta: float


class ReliabilityComparison(_Out):
    baseline_run_id: str
    hardened_run_id: str
    seed: int
    suite_version: str
    baseline_aggregate: float
    hardened_aggregate: float
    delta_aggregate: float
    scenarios_total: int
    baseline_reliable: int
    hardened_reliable: int
    dimension_means: dict[str, DimensionMeans]
    scenarios_improved: list[str]
    scenarios_regressed: list[str]
    unattributed_deltas: list[str]
    dimensions: list[DimensionDiff]


def _mean(values: Sequence[float]) -> float:
    return sum(values) / len(values) if values else 0.0


def _reliable_count(store: Store, run_id: str) -> int:
    outcomes = (_outcome(sid, evs) for sid, evs in _by_scenario(store.read_events(run_id)).items())
    return sum(o.reliable for o in outcomes if o is not None)


def build_comparison(store: Store, diff: DiffReport) -> ReliabilityComparison:
    base = store.scenario_scores(diff.baseline_run_id)
    hard = store.scenario_scores(diff.hardened_run_id)
    shared = sorted(base.keys() & hard.keys())
    means = {}
    for name in SCORE_WEIGHTS:
        b = _mean([base[s].dimensions()[name].normalized for s in shared])
        h = _mean([hard[s].dimensions()[name].normalized for s in shared])
        means[name] = DimensionMeans(baseline=b, hardened=h, delta=h - b)
    deltas = {s: hard[s].aggregate() - base[s].aggregate() for s in shared}
    return ReliabilityComparison(
        baseline_run_id=diff.baseline_run_id,
        hardened_run_id=diff.hardened_run_id,
        seed=diff.seed,
        suite_version=diff.suite_version,
        baseline_aggregate=diff.baseline_aggregate,
        hardened_aggregate=diff.hardened_aggregate,
        delta_aggregate=diff.delta_aggregate,
        scenarios_total=len(shared),
        baseline_reliable=_reliable_count(store, diff.baseline_run_id),
        hardened_reliable=_reliable_count(store, diff.hardened_run_id),
        dimension_means=means,
        scenarios_improved=[s for s in shared if deltas[s] > SCORE_EPSILON],
        scenarios_regressed=[s for s in shared if deltas[s] < -SCORE_EPSILON],
        unattributed_deltas=[
            f"{d.scenario_id}/{d.dimension}" for d in diff.dimensions if not d.attribution
        ],
        dimensions=diff.dimensions,
    )
