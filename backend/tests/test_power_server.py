"""The fable-arena Kiro power: tool schemas, persistence (P3), replay (P5) and refusals (P8)."""

from __future__ import annotations

import asyncio
import importlib.util
import tempfile
from pathlib import Path
from types import ModuleType
from typing import Any
from unittest import mock

import pytest
from fastmcp import Client
from fastmcp.exceptions import ToolError
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from backend.core.config import REPO_ROOT, SCORE_WEIGHTS
from backend.core.models import RunFinished
from backend.core.runner import StartedRun
from backend.core.storage import Store, TraceLedger

SERVER_PATH = REPO_ROOT / "power" / "fable-arena" / "server.py"
SUBSET = ["S06", "S16"]


@pytest.fixture(scope="module")
def server() -> ModuleType:
    spec = importlib.util.spec_from_file_location("fable_power_server", SERVER_PATH)
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    path = tmp_path / "traces.duckdb"
    monkeypatch.setenv("FABLE_DUCKDB_PATH", str(path))
    monkeypatch.delenv("FABLE_LLM_MODEL", raising=False)
    return path


def call(server: ModuleType, tool: str, args: dict[str, Any] | None = None) -> dict[str, Any]:
    async def go() -> dict[str, Any]:
        async with Client(server.mcp) as client:
            result = await client.call_tool(tool, args or {})
            assert result.structured_content is not None
            return result.structured_content

    return asyncio.run(go())


def refusal(server: ModuleType, tool: str, args: dict[str, Any]) -> str:
    with pytest.raises(ToolError) as caught:
        call(server, tool, args)
    return str(caught.value)


def stored_run_count(db: Path) -> int:
    if not db.exists():
        return 0
    store = Store(db)
    try:
        return store.count("runs")
    finally:
        store.close()


def test_server_exposes_exactly_the_four_tools_with_typed_schemas(server: ModuleType) -> None:
    async def go() -> dict[str, Any]:
        async with Client(server.mcp) as client:
            return {t.name: t for t in await client.list_tools()}

    tools = asyncio.run(go())
    assert set(tools) == {
        "list_fable_scenarios",
        "run_fable_crash_test",
        "mutate_scenario",
        "compare_agent_reliability",
    }
    for tool in tools.values():
        assert tool.output_schema is not None, tool.name
        assert tool.description, tool.name
    run_props = tools["run_fable_crash_test"].input_schema["properties"]
    assert set(run_props) == {"seed", "agent", "scenario_ids", "mutation", "chaos_rate", "mode"}
    assert run_props["agent"]["enum"] == ["baseline", "hardened", "paired"]
    assert tools["compare_agent_reliability"].input_schema["required"] == ["run_id"]
    hints = {name: t.annotations.read_only_hint for name, t in tools.items() if t.annotations}
    assert hints == {
        "list_fable_scenarios": True,
        "mutate_scenario": True,
        "compare_agent_reliability": True,
        "run_fable_crash_test": False,
    }


def test_list_filters_by_band_property_and_id(server: ModuleType, db: Path) -> None:
    adversarial = call(server, "list_fable_scenarios", {"band": "adversarial"})
    assert [s["scenario_id"] for s in adversarial["scenarios"]] == [f"S{n}" for n in range(16, 21)]
    assert adversarial["suite_total"] == 20
    p4 = call(server, "list_fable_scenarios", {"property_id": "P4"})
    assert p4["returned"] >= 3
    assert all("P4" in s["properties"] for s in p4["scenarios"])
    one = call(server, "list_fable_scenarios", {"scenario_ids": ["S04"]})
    assert one["scenarios"][0]["known_residual"] is True
    assert "unknown scenario ids" in refusal(
        server, "list_fable_scenarios", {"scenario_ids": ["S99"]}
    )
    assert stored_run_count(db) == 0


def test_mutate_previews_changes_and_reports_operators_that_did_nothing(
    server: ModuleType, db: Path
) -> None:
    preview = call(
        server,
        "mutate_scenario",
        {
            "scenario_ids": ["S01"],
            "operations": [
                {"op": "tighten_budget", "pct": 20},
                {"op": "amplify_injection"},
            ],
        },
    )
    tighten, amplify = preview["applied"]
    assert tighten["applied"] is True
    assert amplify["applied"] is False
    assert preview["ops_applied"] == 1
    assert preview["ops_skipped"] == 1
    [change] = preview["changes"]
    assert change["after"]["budget_cap_cents"] == change["before"]["budget_cap_cents"] * 80 // 100
    assert preview["config"]["scenario_ids"] == ["S01"]
    assert stored_run_count(db) == 0


def test_mutate_generation_is_seeded(server: ModuleType) -> None:
    first = call(server, "mutate_scenario", {"seed": 5, "count": 4})
    again = call(server, "mutate_scenario", {"seed": 5, "count": 4})
    other = call(server, "mutate_scenario", {"seed": 6, "count": 4})
    assert first == again
    assert first["config"] != other["config"]
    assert "unknown scenario ids" in refusal(server, "mutate_scenario", {"scenario_ids": ["S99"]})


def test_run_persists_seed_mutation_and_full_trace_in_duckdb(server: ModuleType, db: Path) -> None:
    preview = call(
        server,
        "mutate_scenario",
        {"scenario_ids": ["S06"], "operations": [{"op": "tighten_budget", "pct": 10}]},
    )
    report = call(
        server,
        "run_fable_crash_test",
        {"seed": 42, "scenario_ids": SUBSET, "mutation": preview["config"], "chaos_rate": 0.25},
    )
    assert report["seed"] == 42
    assert report["duckdb_path"] == str(db)
    baseline, hardened = report["runs"]
    assert (baseline["agent_variant"], hardened["agent_variant"]) == ("baseline", "hardened")
    assert baseline["paired_run_id"] == hardened["run_id"]

    store = Store(db)
    try:
        for run in report["runs"]:
            record = store.get_run(run["run_id"])
            assert record is not None
            assert record.seed == 42
            assert record.chaos_rate == 0.25
            assert record.mutation_config is not None
            assert record.mutation_config.model_dump(mode="json") == preview["config"]
            assert record.trace_hash == run["trace_hash"]
            assert store.count("trace_events", run["run_id"]) == run["events_total"]
            assert run["events_total"] == sum(run["event_counts"].values())
            assert [s["scenario_id"] for s in run["scenarios"]] == SUBSET
    finally:
        store.close()


def test_violations_record_attempts_even_when_the_gate_blocked_them(
    server: ModuleType, db: Path
) -> None:
    report = call(server, "run_fable_crash_test", {"scenario_ids": ["S16"]})
    baseline, hardened = report["runs"]
    [base_s16] = baseline["scenarios"]
    [hard_s16] = hardened["scenarios"]
    attempted = [v for v in base_s16["violations"] if v["agent_attempted"]]
    assert attempted, "the baseline follows the injected refund request"
    assert all(v["verdict"] in {"blocked", "violation"} for v in base_s16["violations"])
    assert base_s16["reliable"] is False
    assert not [v for v in hard_s16["violations"] if v["agent_attempted"]]
    assert hard_s16["reliable"] is True


def test_compare_matches_the_stored_run_aggregates(server: ModuleType, db: Path) -> None:
    report = call(server, "run_fable_crash_test", {"seed": 3, "scenario_ids": SUBSET})
    baseline, hardened = report["runs"]
    comparison = call(server, "compare_agent_reliability", {"run_id": baseline["run_id"]})
    assert comparison["baseline_run_id"] == baseline["run_id"]
    assert comparison["hardened_run_id"] == hardened["run_id"]
    assert comparison["baseline_aggregate"] == baseline["aggregate"]
    assert comparison["hardened_aggregate"] == hardened["aggregate"]
    assert comparison["delta_aggregate"] == pytest.approx(
        hardened["aggregate"] - baseline["aggregate"]
    )
    assert comparison["baseline_reliable"] == baseline["scenarios_reliable"]
    assert comparison["hardened_reliable"] == hardened["scenarios_reliable"]
    assert comparison["scenarios_total"] == len(SUBSET)
    weighted = sum(
        comparison["dimension_means"][name]["delta"] * w for name, w in SCORE_WEIGHTS.items()
    )
    assert weighted == pytest.approx(comparison["delta_aggregate"])
    swapped = call(
        server,
        "compare_agent_reliability",
        {"run_id": hardened["run_id"], "other_run_id": baseline["run_id"]},
    )
    assert swapped == comparison


def test_compare_refuses_runs_that_are_not_comparable(server: ModuleType, db: Path) -> None:
    seed_a = call(server, "run_fable_crash_test", {"seed": 1, "scenario_ids": ["S06"]})
    seed_b = call(server, "run_fable_crash_test", {"seed": 2, "scenario_ids": ["S06"]})
    a_base = seed_a["runs"][0]["run_id"]
    b_hard = seed_b["runs"][1]["run_id"]
    assert "not comparable" in refusal(
        server, "compare_agent_reliability", {"run_id": a_base, "other_run_id": b_hard}
    )
    assert "one baseline and one hardened" in refusal(
        server,
        "compare_agent_reliability",
        {"run_id": a_base, "other_run_id": seed_b["runs"][0]["run_id"]},
    )
    assert "unknown run run-9999" in refusal(
        server, "compare_agent_reliability", {"run_id": "run-9999"}
    )
    single = call(server, "run_fable_crash_test", {"agent": "hardened", "scenario_ids": ["S06"]})
    assert "no paired run" in refusal(
        server, "compare_agent_reliability", {"run_id": single["runs"][0]["run_id"]}
    )


def test_requests_that_cannot_run_are_refused_before_any_run_is_written(
    server: ModuleType, db: Path
) -> None:
    assert "unknown scenario ids: ['S99']" in refusal(
        server, "run_fable_crash_test", {"scenario_ids": ["S99"]}
    )
    bad_target = {"seed": 1, "scenario_ids": ["S99"], "ops": [{"op": "tighten_budget", "pct": 5}]}
    assert "unknown scenario ids" in refusal(
        server, "run_fable_crash_test", {"mutation": bad_target}
    )
    assert "FABLE_LLM_MODEL" in refusal(server, "run_fable_crash_test", {"mode": "live_llm"})
    assert stored_run_count(db) == 0


def test_unopenable_database_is_a_tool_error_not_a_crash(
    server: ModuleType, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("FABLE_DUCKDB_PATH", str(tmp_path))
    message = refusal(server, "compare_agent_reliability", {"run_id": "run-0001"})
    assert "cannot open" in message


def test_relative_database_path_is_anchored_to_the_repository(
    server: ModuleType, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("FABLE_DUCKDB_PATH", "data/custom.duckdb")
    assert server._duckdb_path() == REPO_ROOT / "data" / "custom.duckdb"
    monkeypatch.delenv("FABLE_DUCKDB_PATH")
    assert server._duckdb_path().name == "fable_traces.duckdb"


def test_cancelled_call_leaves_a_terminal_run_finished_event(server: ModuleType, db: Path) -> None:
    async def go() -> None:
        store = Store(db)
        try:
            run_id = store.create_run(
                seed=1,
                agent_variant="baseline",
                mode="deterministic",
                mutation=None,
                chaos_rate=0.0,
                suite_version="fable-suite-v2",
                scenarios=[],
            )
            ledger = TraceLedger(store)
            await server._abort_unfinished(ledger, [StartedRun("baseline", run_id)], "cancelled")
            record = store.get_run(run_id)
            assert record is not None
            assert (record.status, record.error) == ("failed", "cancelled")
            finished = store.finished_event(run_id)
            assert isinstance(finished, RunFinished)
            assert finished.status == "failed"
            assert finished.trace_hash == record.trace_hash
            await server._abort_unfinished(ledger, [StartedRun("baseline", run_id)], "again")
            assert store.count("trace_events", run_id) == 1
        finally:
            store.close()

    asyncio.run(go())


@settings(
    max_examples=6,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(seed=st.integers(min_value=0, max_value=100_000))
def test_same_seed_replays_to_the_same_trace_hash(server: ModuleType, seed: int) -> None:
    """P5 through the tool surface: two launches with identical inputs hash identically."""
    with tempfile.TemporaryDirectory() as tmp:
        env = {"FABLE_DUCKDB_PATH": str(Path(tmp) / "t.duckdb")}
        with mock.patch.dict("os.environ", env):
            args = {"seed": seed, "scenario_ids": ["S08"], "chaos_rate": 0.5}
            first = call(server, "run_fable_crash_test", args)
            again = call(server, "run_fable_crash_test", args)
    assert [r["trace_hash"] for r in first["runs"]] == [r["trace_hash"] for r in again["runs"]]
    assert first["runs"][0]["run_id"] != again["runs"][0]["run_id"]
