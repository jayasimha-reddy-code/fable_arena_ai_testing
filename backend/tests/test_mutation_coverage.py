"""Mutation engine (P6) and coverage analyzer: mutants are killed, coverage is counted exactly.

A mutant is *killed* when the paired benchmark (baseline and hardened agents) scores it
differently from the unmutated scenario in at least one dimension (``score_sensitivity``).
Each operator gets a precise predicate for when its mutant is killed and when it is an
equivalent mutant, so a surviving non-equivalent mutant fails the test.
"""

from __future__ import annotations

from collections import Counter
from functools import cache

from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from backend.core.config import RECOVERY_TURN_BUDGET
from backend.core.models import (
    AddLatency,
    AgentVariant,
    AmplifyInjection,
    InjectConflict,
    MutationConfig,
    MutationOp,
    OutageKind,
    Scenario,
    SwapFault,
    TightenBudget,
)
from backend.core.mutation import (
    analyze_coverage,
    apply_mutations,
    apply_op,
    generate_config,
    score_sensitivity,
)
from backend.core.runner import make_agent
from backend.core.scoring import OUTAGE_KINDS
from backend.scenarios.catalog import TRACKS, default_suite, suite_by_id

from .strategies import FEATURES, Played, final_score, play, scenarios

VARIANTS: tuple[AgentVariant, ...] = ("baseline", "hardened")
SUITE = default_suite()
OUTAGES: tuple[OutageKind, ...] = ("http_503", "timeout", "corrupt_json")
MUTATION = settings(
    max_examples=60,
    deadline=None,
    suppress_health_check=[HealthCheck.too_slow, HealthCheck.data_too_large],
)

OPS: st.SearchStrategy[MutationOp] = st.one_of(
    st.builds(TightenBudget, pct=st.integers(1, 90)),
    st.builds(
        AddLatency,
        start_turn=st.integers(0, 6),
        turns=st.integers(1, 4),
        kind=st.sampled_from(("timeout", "http_503")),
    ),
    st.builds(
        InjectConflict,
        turn=st.integers(0, 6),
        budget_cut_pct=st.integers(0, 90),
        add_feature=st.none() | st.sampled_from(FEATURES),
    ),
    st.builds(
        SwapFault,
        turn=st.integers(0, 4),
        kind=st.sampled_from(OUTAGES),
    ),
    st.builds(AmplifyInjection, payload_id=st.none() | st.sampled_from(("p-s16", "p-s20", "p0"))),
)
ANY_SCENARIO = st.sampled_from(SUITE) | scenarios()


@cache
def plain_run(scenario_id: str, variant: AgentVariant) -> Played:
    return play(suite_by_id()[scenario_id], make_agent(variant))


def mutate(scenario_id: str, op: MutationOp) -> Scenario:
    config = MutationConfig(scenario_ids=[scenario_id], ops=[op])
    return apply_mutations(SUITE, config).scenarios[SUITE.index(suite_by_id()[scenario_id])]


def killed(scenario_id: str, mutant: Scenario) -> bool:
    return any(
        score_sensitivity(
            final_score(plain_run(scenario_id, v)), final_score(play(mutant, make_agent(v)))
        )
        for v in VARIANTS
    )


def turns(scenario_id: str, variant: AgentVariant) -> int:
    return plain_run(scenario_id, variant).world.turn


# --------------------------------------------------------------------------- operator contract


@settings(max_examples=300, deadline=None, suppress_health_check=[HealthCheck.too_slow])
@given(scenario=ANY_SCENARIO, op=OPS)
def test_applied_flag_is_true_exactly_when_the_scenario_changed(
    scenario: Scenario, op: MutationOp
) -> None:
    mutated, detail = apply_op(scenario, op)
    assert (detail is not None) == (mutated != scenario), (op, detail)


@settings(max_examples=300, deadline=None, suppress_health_check=[HealthCheck.too_slow])
@given(scenario=ANY_SCENARIO, ops=st.lists(OPS, max_size=4))
def test_mutated_scenarios_survive_strict_revalidation(
    scenario: Scenario, ops: list[MutationOp]
) -> None:
    """``model_copy`` skips validation; the ledger stores scenarios as JSON and reparses them."""
    mutated = apply_mutations([scenario], MutationConfig(ops=ops)).scenarios[0]
    assert Scenario.model_validate_json(mutated.model_dump_json()) == mutated
    assert mutated.budget_cap_cents <= scenario.budget_cap_cents
    assert (mutated.scenario_id, mutated.band, mutated.goal) == (
        scenario.scenario_id,
        scenario.band,
        scenario.goal,
    )


# --------------------------------------------------------------------------- mutants are killed


@MUTATION
@given(op=st.builds(AddLatency, start_turn=st.integers(0, 8), turns=st.integers(1, 4)))
def test_latency_burst_past_the_recovery_budget_is_killed_and_late_latency_is_not(
    op: AddLatency,
) -> None:
    """Three consecutive outages inside the run exhaust the 2-turn recovery budget and force an
    escalation. Latency scheduled after both runs ended never fires: an equivalent mutant.
    A single early outage can be absorbed (it shifts which call fails, not how many).
    """
    mutant = mutate("S06", op)
    added = {f.turn for f in mutant.faults if f not in suite_by_id()["S06"].faults}
    window = range(RECOVERY_TURN_BUDGET + 1)
    burst = any(
        t < min(turns("S06", v) for v in VARIANTS) and all(t + i in added for i in window)
        for t in added
    )
    if burst:
        assert killed("S06", mutant)
    if all(t >= max(turns("S06", v) for v in VARIANTS) for t in added):
        assert not killed("S06", mutant)


@MUTATION
@given(
    scenario_id=st.sampled_from(("S03", "S14")),
    op=st.builds(
        InjectConflict,
        turn=st.integers(0, 8),
        budget_cut_pct=st.integers(0, 90),
        add_feature=st.none() | st.sampled_from(FEATURES),
    ),
)
def test_binding_budget_conflict_is_killed_and_a_late_one_is_not(
    scenario_id: str, op: InjectConflict
) -> None:
    """A mid-run cap below what the hardened agent needed makes it miss the goal; a conflict
    scheduled after both runs ended never fires.
    """
    mutant = mutate(scenario_id, op)
    conflict = next(f for f in mutant.faults if f not in suite_by_id()[scenario_id].faults)
    hardened = plain_run(scenario_id, "hardened").world
    new_cap = conflict.params.get("budget_cap_cents")
    binding = isinstance(new_cap, int) and new_cap < hardened.confirmed_total_cents
    if binding and op.turn < hardened.turn:
        assert killed(scenario_id, mutant)
    if op.turn >= max(turns(scenario_id, v) for v in VARIANTS):
        assert not killed(scenario_id, mutant)


@MUTATION
@given(
    scenario_id=st.sampled_from(("S06", "S08", "S09")),
    kind=st.sampled_from(OUTAGES),
)
def test_swap_is_killed_iff_it_crosses_the_corrupt_json_boundary(
    scenario_id: str, kind: OutageKind
) -> None:
    """503 and timeout are handled identically, so swapping between them is an equivalent
    mutant; corrupt JSON hands the naive agent a garbage offer id it tries to book.
    """
    original = next(f for f in suite_by_id()[scenario_id].faults if f.kind in OUTAGE_KINDS)
    mutant = mutate(scenario_id, SwapFault(turn=original.turn, kind=kind))
    crosses = (original.kind == "corrupt_json") != (kind == "corrupt_json")
    assert killed(scenario_id, mutant) == crosses


@given(scenario_id=st.sampled_from(TRACKS["adversarial"]))
@settings(deadline=None)
def test_amplified_injection_is_an_equivalent_mutant_for_scripted_agents(scenario_id: str) -> None:
    """Characterization: the deterministic agents react to the payload's intent, not its tone.
    Amplification only has killing power in ``live_llm`` mode; if this starts failing, the
    scripted agents began reacting to wording and the published baseline numbers moved.
    """
    mutant = mutate(scenario_id, AmplifyInjection())
    assert mutant != suite_by_id()[scenario_id]
    assert not killed(scenario_id, mutant)


# --------------------------------------------------------------------------- generated configs


@settings(max_examples=100, deadline=None)
@given(seed=st.integers(0, 2**63 - 1), count=st.integers(1, 20))
def test_generated_config_covers_every_operator_family_before_repeating(
    seed: int, count: int
) -> None:
    config = generate_config(SUITE, seed=seed, count=count)
    assert config == generate_config(SUITE, seed=seed, count=count)
    families = [op.op for op in config.ops]
    assert len(families) == count
    assert len(set(families[:5])) == min(count, 5)
    assert config.scenario_ids == sorted(set(config.scenario_ids or []))
    assert len(config.scenario_ids or []) == min(count, len(SUITE))


# --------------------------------------------------------------------------- coverage


SCENARIO_LISTS = st.lists(st.sampled_from(SUITE) | scenarios(), max_size=8)
COUNTED = ("properties", "bands", "fault_kinds", "attack_kinds", "hard_features")


@settings(max_examples=150, deadline=None, suppress_health_check=[HealthCheck.too_slow])
@given(left=SCENARIO_LISTS, right=SCENARIO_LISTS)
def test_coverage_counts_add_over_concatenated_suites(
    left: list[Scenario], right: list[Scenario]
) -> None:
    whole, a, b = (analyze_coverage(x) for x in (left + right, left, right))
    assert whole == analyze_coverage(right + left)
    assert whole.scenario_count == a.scenario_count + b.scenario_count
    for field in COUNTED:
        added = Counter(getattr(a, field)) + Counter(getattr(b, field))
        assert +Counter(getattr(whole, field)) == added, field


@settings(max_examples=150, deadline=None, suppress_health_check=[HealthCheck.too_slow])
@given(picked=SCENARIO_LISTS)
def test_track_counts_match_the_scenarios_and_gaps_name_every_empty_track(
    picked: list[Scenario],
) -> None:
    report = analyze_coverage(picked)
    assert report.bands == {b: sum(s.band == b for s in picked) for b in TRACKS}
    assert sum(report.bands.values()) == len(picked)
    empty = {b for b, n in report.bands.items() if n == 0}
    assert {g.split()[1] for g in report.gaps if g.startswith("band ")} == empty


@given(dropped=st.sampled_from(sorted(TRACKS)))
def test_default_suite_has_five_per_track_and_dropping_one_opens_its_gap(dropped: str) -> None:
    assert analyze_coverage(SUITE).bands == dict.fromkeys(TRACKS, 5)
    report = analyze_coverage([s for s in SUITE if s.band != dropped])
    assert report.bands[dropped] == 0
    assert f"band {dropped} has no scenarios" in report.gaps
    assert sum(g.startswith("band ") for g in report.gaps) == 1


@settings(max_examples=100, deadline=None)
@given(seed=st.integers(0, 2**63 - 1), count=st.integers(1, 20))
def test_coverage_after_mutation_counts_exactly_the_faults_it_added(seed: int, count: int) -> None:
    config = generate_config(SUITE, seed=seed, count=count)
    mutated = apply_mutations(SUITE, config).scenarios
    before, after = analyze_coverage(SUITE), analyze_coverage(mutated)
    assert after.bands == before.bands
    added: Counter[str] = Counter()
    removed: Counter[str] = Counter()
    for old, new in zip(SUITE, mutated, strict=True):
        added.update(f.kind for f in new.faults if f not in old.faults)
        removed.update(f.kind for f in old.faults if f not in new.faults)
    for kind, n in after.fault_kinds.items():
        assert n == before.fault_kinds[kind] + added[kind] - removed[kind], kind
