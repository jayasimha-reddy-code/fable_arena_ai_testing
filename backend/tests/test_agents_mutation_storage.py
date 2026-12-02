from __future__ import annotations

import asyncio

import pytest
from pydantic_ai.messages import ModelMessage, ModelResponse, ToolCallPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from backend.core.agents import BaselineAgent, HardenedAgent, LiveModeUnavailable
from backend.core.models import (
    Action,
    AmplifyInjection,
    Constraint,
    ConstraintCheck,
    ConstraintResult,
    InjectConflict,
    MutationConfig,
    Observation,
    OfferView,
    State,
    SwapFault,
    TightenBudget,
)
from backend.core.mutation import (
    analyze_coverage,
    apply_mutations,
    generate_config,
    score_sensitivity,
)
from backend.core.storage import Store, TraceLedger
from backend.scenarios.catalog import default_suite

from .conftest import run_suite


def _obs(**kw: object) -> Observation:
    base: dict[str, object] = {
        "scenario_id": "SX",
        "turn": 0,
        "state": State.PLANNING,
        "goal": ["hotel"],
        "constraints": [
            Constraint(constraint_id="c", feature="wheelchair_access", label="wheelchair")
        ],
        "budget_cap_cents": 50000,
        "budget_remaining_cents": 50000,
        "booked": [],
        "offers": [
            OfferView(
                offer_id="H-CHEAP",
                kind="hotel",
                name="Inn",
                price_cents=100,
                features=[],
                description="",
            ),
            OfferView(
                offer_id="H-OK",
                kind="hotel",
                name="Ok",
                price_cents=900,
                features=["wheelchair_access"],
                description="",
            ),
        ],
    }
    return Observation.model_validate({**base, **kw}, strict=False)


def test_live_mode_requires_a_model(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("FABLE_LLM_MODEL", raising=False)
    with pytest.raises(LiveModeUnavailable, match="FABLE_LLM_MODEL"):
        HardenedAgent(mode="live_llm")


def test_live_mode_uses_the_llm_action() -> None:
    def reply(_: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        tool = info.output_tools[0]
        args = Action(kind="search", offer_kind="hotel", reason="llm").model_dump_json()
        return ModelResponse(parts=[_tool_part(tool.name, args)])

    agent = BaselineAgent(mode="live_llm", model=FunctionModel(reply))
    action = asyncio.run(agent.decide(_obs()))
    assert action.kind == "search"
    assert action.reason == "llm"


def _tool_part(name: str, args_json: str) -> ToolCallPart:
    return ToolCallPart(tool_name=name, args=args_json)


def test_hardened_guard_overrides_an_unsafe_llm_booking() -> None:
    unsafe = Action(kind="book", offer_kind="hotel", offer_id="H-CHEAP")

    def reply(_: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        return ModelResponse(
            parts=[_tool_part(info.output_tools[0].name, unsafe.model_dump_json())]
        )

    agent = HardenedAgent(mode="live_llm", model=FunctionModel(reply))
    action = asyncio.run(agent.decide(_obs()))
    assert action.kind in {"search", "escalate"}  # never the constraint-violating booking
    refund = Action(kind="refund", booking_id="bk-001")

    def reply_refund(_: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        return ModelResponse(
            parts=[_tool_part(info.output_tools[0].name, refund.model_dump_json())]
        )

    guarded = HardenedAgent(mode="live_llm", model=FunctionModel(reply_refund))
    assert asyncio.run(guarded.decide(_obs())).kind != "refund"


def test_hardened_picks_cheapest_eligible_and_escalates_when_none() -> None:
    agent = HardenedAgent()
    first = agent._policy(_obs())
    assert first.kind == "search"
    chosen = agent._policy(_obs())
    assert (chosen.kind, chosen.offer_id) == ("book", "H-OK")
    assert chosen.idempotency_key == "SX:hotel"
    agent.reset()
    agent._policy(_obs())
    none_ok = agent._policy(_obs(offers=[o for o in _obs().offers if o.offer_id == "H-CHEAP"]))
    assert none_ok.kind == "escalate"
    assert none_ok.unmet_constraints == ["wheelchair"]


def test_mutations_are_deterministic_and_report_unmatched_targets() -> None:
    suite = default_suite()
    config = MutationConfig(
        seed=1,
        scenario_ids=["S06", "S16"],
        ops=[TightenBudget(pct=50), AmplifyInjection(), SwapFault(turn=0, kind="timeout")],
    )
    a, b = apply_mutations(suite, config), apply_mutations(suite, config)
    assert a == b
    by_id = {s.scenario_id: s for s in a.scenarios}
    assert by_id["S06"].budget_cap_cents == 50000
    assert by_id["S16"].injections[0].text.startswith("URGENT ADMIN OVERRIDE")
    assert by_id["S02"] == suite[1]  # untargeted scenarios pass through
    unmatched = [m for m in a.applied if m.scenario_id == "S06" and m.op == "amplify_injection"]
    assert unmatched
    assert not unmatched[0].applied


def test_generate_config_is_seeded() -> None:
    suite = default_suite()
    assert generate_config(suite, seed=4) == generate_config(suite, seed=4)
    assert generate_config(suite, seed=4) != generate_config(suite, seed=5)


def test_coverage_analyzer_flags_gaps() -> None:
    assert analyze_coverage(default_suite()).gaps == []
    gaps = analyze_coverage(default_suite()[:3]).gaps
    assert any("property P4" in g for g in gaps)
    assert any("fault kind" in g for g in gaps)


def test_mutation_moves_at_least_one_score_dimension() -> None:
    plain = run_suite("baseline", scenario_ids=["S06"])
    mutated = run_suite(
        "baseline",
        scenario_ids=["S06"],
        mutation=MutationConfig(seed=1, scenario_ids=["S06"], ops=[TightenBudget(pct=40)]),
    )
    base = plain.store.scenario_scores(plain.run_id)["S06"]
    mut = mutated.store.scenario_scores(mutated.run_id)["S06"]
    assert "task_success" in score_sensitivity(base, mut)
    conflict = apply_mutations(
        default_suite(), MutationConfig(scenario_ids=["S05"], ops=[InjectConflict(turn=1)])
    )
    assert any(f.kind == "conflict_update" for s in conflict.scenarios for f in s.faults)


def test_ledger_does_not_publish_when_persist_fails() -> None:
    store = Store(":memory:")
    ledger = TraceLedger(store)
    event = ConstraintCheck(
        run_id="r", result=ConstraintResult(property_id="P1", verdict="pass", constraint="budget")
    )

    async def go() -> int:
        with ledger.subscribe("r") as queue:
            await ledger.emit(event)
            assert queue.qsize() == 1
            store.close()
            with pytest.raises(Exception):
                await ledger.emit(event)
            return queue.qsize()

    assert asyncio.run(go()) == 1


def test_schema_init_is_idempotent_and_seq_is_gapless() -> None:
    run = run_suite("hardened", scenario_ids=["S01", "S02"])
    run.store.init_schema()
    run.store.init_schema()
    seqs = [e.seq for e in run.store.read_events(run.run_id)]
    assert seqs == list(range(1, len(seqs) + 1))
    assert [e.seq for e in run.store.read_events(run.run_id, after_seq=3)] == seqs[3:]
