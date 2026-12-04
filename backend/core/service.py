"""Rules shared by every front door to the engine (HTTP API, Kiro power).

Each failure carries an HTTP-style status so the API can map it to a response and the power can
surface the same message. Nothing here is swallowed: callers either re-raise or report it.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence

from backend.core.models import MutationConfig, MutationOp
from backend.core.mutation import generate_config
from backend.core.scoring import DiffReport, build_dimension_diffs
from backend.core.storage import RunRecord, Store
from backend.scenarios.catalog import default_suite

COMPARABLE_FIELDS = (
    "seed",
    "suite_version",
    "mode",
    "chaos_rate",
    "scenario_ids",
    "mutation_config",
)


class ServiceError(Exception):
    """A request the engine refuses. ``status_code`` follows the HTTP API's convention."""

    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def unknown_scenario_ids(
    scenario_ids: Iterable[str] | None, mutation: MutationConfig | None = None
) -> list[str]:
    """Scenario ids named by a run request (directly or through a mutation) that do not exist."""
    known = {s.scenario_id for s in default_suite()}
    named = {*(scenario_ids or []), *((mutation.scenario_ids if mutation else None) or [])}
    return sorted(named - known)


def check_scenario_ids(
    scenario_ids: Iterable[str] | None, mutation: MutationConfig | None = None
) -> None:
    unknown = unknown_scenario_ids(scenario_ids, mutation)
    if unknown:
        raise ServiceError(422, f"unknown scenario ids: {unknown}")


def mutation_config_for(
    *,
    seed: int,
    scenario_ids: Sequence[str] | None,
    operations: Sequence[MutationOp] | None,
    count: int,
) -> MutationConfig:
    """Explicit `operations` when given, otherwise a seeded config covering `count` operators.

    `scenario_ids=None` with explicit operations targets the whole suite.
    """
    check_scenario_ids(scenario_ids)
    if operations:
        return MutationConfig(
            seed=seed,
            scenario_ids=list(scenario_ids) if scenario_ids is not None else None,
            ops=list(operations),
        )
    return generate_config(default_suite(), seed=seed, count=count, scenario_ids=scenario_ids)


def mismatches(a: RunRecord, b: RunRecord, store: Store) -> list[str]:
    """Fields that make two runs incomparable (P8). Empty means the diff is legitimate."""
    problems = [f for f in COMPARABLE_FIELDS if getattr(a, f) != getattr(b, f)]
    if store.load_scenarios(a.run_id) != store.load_scenarios(b.run_id):
        problems.append("scenario/fault_schedule")
    return problems


def build_diff_report(store: Store, run_id: str, other_run_id: str | None = None) -> DiffReport:
    """Baseline-vs-hardened diff for ``run_id`` and its pair (or ``other_run_id``).

    Raises ``ServiceError`` 404 for an unknown run and 409 when the pair is not comparable.
    """
    run = store.get_run(run_id)
    if run is None:
        raise ServiceError(404, f"unknown run {run_id}")
    other_id = other_run_id or run.paired_run_id
    if other_id is None:
        raise ServiceError(409, "run has no paired run; pass ?other=<run_id>")
    other = store.get_run(other_id)
    if other is None:
        raise ServiceError(404, f"unknown run {other_id}")
    if {run.agent_variant, other.agent_variant} != {"baseline", "hardened"}:
        raise ServiceError(409, "compare needs one baseline and one hardened run")
    unfinished = [r.run_id for r in (run, other) if r.status != "completed"]
    if unfinished:
        raise ServiceError(409, f"runs not completed: {unfinished}")
    problems = mismatches(run, other, store)
    if problems:
        raise ServiceError(409, f"runs are not comparable: {problems}")
    base, hard = (run, other) if run.agent_variant == "baseline" else (other, run)
    base_scores, hard_scores = (
        store.scenario_scores(base.run_id),
        store.scenario_scores(hard.run_id),
    )
    diffs = []
    for scenario_id in sorted(base_scores.keys() & hard_scores.keys()):
        attributions = [
            *store.attributions(base.run_id, scenario_id, "baseline"),
            *store.attributions(hard.run_id, scenario_id, "hardened"),
        ]
        diffs += build_dimension_diffs(
            scenario_id, base_scores[scenario_id], hard_scores[scenario_id], attributions
        )
    base_agg, hard_agg = base.aggregate or 0.0, hard.aggregate or 0.0
    return DiffReport(
        baseline_run_id=base.run_id,
        hardened_run_id=hard.run_id,
        seed=base.seed,
        suite_version=base.suite_version,
        baseline_aggregate=base_agg,
        hardened_aggregate=hard_agg,
        delta_aggregate=hard_agg - base_agg,
        dimensions=diffs,
    )
