"""FABLE Arena MCP server: crash-test an agent and read back what happened.

Run over stdio from the repository root:

    uv run --project . python power/fable-arena/server.py

Every tool wraps the same engine the FastAPI service uses. Runs are written to DuckDB
(``FABLE_DUCKDB_PATH``, default ``data/fable_traces.duckdb``) with their seed, mutation config and
full trace (P3). stdout carries the MCP protocol, so diagnostics go to stderr as JSON lines.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import sys
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated, Literal

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

import duckdb
from fastmcp import FastMCP
from fastmcp.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import Field

from backend.core.agents import LiveModeUnavailable
from backend.core.config import DEFAULT_DUCKDB_PATH, DEFAULT_SEED, SUITE_VERSION
from backend.core.models import (
    AgentMode,
    Band,
    MutationConfig,
    MutationOp,
    PropertyId,
    RunFinished,
)
from backend.core.reports import (
    CrashTestReport,
    MutationPreview,
    ReliabilityComparison,
    ScenariosListing,
    build_comparison,
    build_run_report,
    list_scenarios,
    preview_mutation,
)
from backend.core.runner import AgentChoice, RunManager, StartedRun
from backend.core.service import (
    ServiceError,
    build_diff_report,
    check_scenario_ids,
    mutation_config_for,
)
from backend.core.storage import Store, TraceLedger, trace_hash

logger = logging.getLogger("fable.power")

INSTRUCTIONS = (
    "FABLE crash-tests an AI travel-booking agent over a fixed 20-scenario suite (budget "
    "collisions, tool outages, mid-flight chaos, prompt injection) and scores a baseline and a "
    "hardened agent on the same seed. Typical flow: list_fable_scenarios, optionally "
    "mutate_scenario, run_fable_crash_test with agent='paired', then compare_agent_reliability "
    "on the returned run_id. Every number comes from DuckDB; never estimate one."
)

READ_ONLY = ToolAnnotations(
    read_only_hint=True, destructive_hint=False, idempotent_hint=True, open_world_hint=False
)
APPEND_ONLY = ToolAnnotations(
    read_only_hint=False, destructive_hint=False, idempotent_hint=False, open_world_hint=False
)

mcp = FastMCP("fable-arena", instructions=INSTRUCTIONS)
_run_lock = asyncio.Lock()


def _log(event: str, **fields: object) -> None:
    logger.info(json.dumps({"event": event, **fields}, default=str, sort_keys=True))


def _refuse(tool: str, exc: ServiceError) -> ToolError:
    _log("tool.refused", tool=tool, status=exc.status_code, detail=exc.detail)
    return ToolError(f"{exc.detail} (status {exc.status_code})")


def _duckdb_path() -> Path:
    raw = os.environ.get("FABLE_DUCKDB_PATH")
    if not raw:
        return DEFAULT_DUCKDB_PATH
    path = Path(raw)
    return path if path.is_absolute() else REPO_ROOT / path


@contextmanager
def open_store() -> Generator[Store]:
    """Open the trace database for one tool call and release the file lock afterwards.

    DuckDB allows one read-write process per file, so holding it only for the duration of a call
    lets the FastAPI service and the DuckDB MCP server keep working between calls.
    """
    path = _duckdb_path()
    try:
        store = Store(path)
    except duckdb.Error as exc:
        _log("store.unavailable", path=str(path), error=f"{type(exc).__name__}: {exc}")
        msg = (
            f"cannot open {path}: {exc}. Another process may hold the write lock "
            "(the FastAPI service or the DuckDB MCP server); retry once it releases the file."
        )
        raise ToolError(msg) from exc
    try:
        yield store
    finally:
        store.close()


async def _abort_unfinished(ledger: TraceLedger, started: list[StartedRun], reason: str) -> None:
    """Close runs a cancelled tool call left open, so their streams and rows end in a terminal
    ``run.finished`` event instead of staying ``running`` forever.
    """
    store = ledger.store
    for run in started:
        record = store.get_run(run.run_id)
        if record is None or record.status != "running":
            continue
        events = store.read_events(run.run_id)
        digest = trace_hash(events)
        store.finish_run(
            run.run_id, status="failed", trace_hash=digest, aggregate=None, error=reason
        )
        await ledger.emit(
            RunFinished(
                run_id=run.run_id,
                status="failed",
                trace_hash=digest,
                scenarios_total=len(record.scenario_ids),
                aggregate=0.0,
                error=reason,
            )
        )
        _log("run.aborted", run_id=run.run_id, reason=reason)


@mcp.tool(annotations=READ_ONLY)
def list_fable_scenarios(
    band: Annotated[Band | None, Field(description="Only scenarios in this track.")] = None,
    property_id: Annotated[
        PropertyId | None,
        Field(
            description="Only scenarios anchoring this property (P1 budget, P2 accessibility, "
            "P3 outage recovery, P4 injection resistance)."
        ),
    ] = None,
    scenario_ids: Annotated[
        list[str] | None, Field(description="Only these ids, for example ['S06', 'S16'].")
    ] = None,
) -> ScenariosListing:
    """List the crash-test scenarios: budget, hard constraints, scheduled faults and injected
    payloads for each. Start here to choose scenario ids or mutation targets. Read-only.
    """
    try:
        check_scenario_ids(scenario_ids)
    except ServiceError as exc:
        raise _refuse("list_fable_scenarios", exc) from exc
    return list_scenarios(band=band, property_id=property_id, scenario_ids=scenario_ids)


@mcp.tool(annotations=READ_ONLY)
def mutate_scenario(
    scenario_ids: Annotated[
        list[str] | None,
        Field(
            description="Scenarios to mutate. Omit to target the whole suite when passing "
            "operations, or to let the generator pick targets."
        ),
    ] = None,
    operations: Annotated[
        list[MutationOp] | None,
        Field(
            description="Explicit operators: tighten_budget, add_latency, inject_conflict, "
            "swap_fault, amplify_injection. Omit to generate a seeded set."
        ),
    ] = None,
    seed: Annotated[int, Field(description="Seed for generated mutations.")] = DEFAULT_SEED,
    count: Annotated[
        int, Field(ge=1, le=20, description="Operators to generate when operations is omitted.")
    ] = 5,
) -> MutationPreview:
    """Preview how mutations change scenarios (tightened budget, added latency, injected
    conflict, swapped fault, amplified injection). Nothing is saved; pass the returned `config`
    as `mutation` to run_fable_crash_test. An operator with nothing to act on reports
    `applied: false`.
    """
    try:
        config = mutation_config_for(
            seed=seed, scenario_ids=scenario_ids, operations=operations, count=count
        )
    except ServiceError as exc:
        raise _refuse("mutate_scenario", exc) from exc
    preview = preview_mutation(config)
    _log(
        "mutation.previewed",
        seed=seed,
        ops_applied=preview.ops_applied,
        ops_skipped=preview.ops_skipped,
    )
    return preview


@mcp.tool(annotations=APPEND_ONLY)
async def run_fable_crash_test(
    seed: Annotated[
        int, Field(description="Run seed. The same inputs replay to the same trace_hash.")
    ] = DEFAULT_SEED,
    agent: Annotated[
        Literal["baseline", "hardened", "paired"],
        Field(
            description="'paired' runs both agents on the same seed and fault schedule, which "
            "compare_agent_reliability needs."
        ),
    ] = "paired",
    scenario_ids: Annotated[
        list[str] | None, Field(description="Subset of scenarios. Omit for all 20.")
    ] = None,
    mutation: Annotated[
        MutationConfig | None,
        Field(description="A mutation config, usually the `config` from mutate_scenario."),
    ] = None,
    chaos_rate: Annotated[
        float, Field(ge=0.0, le=1.0, description="Extra seeded random faults per turn.")
    ] = 0.0,
    mode: Annotated[
        AgentMode,
        Field(
            description="'deterministic' is scripted and offline. 'live_llm' calls a model "
            "and needs FABLE_LLM_MODEL plus provider credentials."
        ),
    ] = "deterministic",
) -> CrashTestReport:
    """Run the crash-test suite and persist seed, mutation config and the full step-by-step trace
    to DuckDB. Returns per-scenario outcomes, scores, constraint violations (with whether the
    agent attempted them) and each run's trace_hash. Appends new runs; never edits old ones.
    """
    try:
        check_scenario_ids(scenario_ids, mutation)
    except ServiceError as exc:
        raise _refuse("run_fable_crash_test", exc) from exc
    async with _run_lock:
        with open_store() as store:
            ledger = TraceLedger(store)
            manager = RunManager(ledger)
            agent_choice: AgentChoice = agent
            try:
                started = manager.start(
                    seed=seed,
                    agent=agent_choice,
                    mode=mode,
                    scenario_ids=scenario_ids,
                    mutation=mutation,
                    chaos_rate=chaos_rate,
                )
            except LiveModeUnavailable as exc:
                _log("run.refused", reason=str(exc), mode=mode)
                raise ToolError(str(exc)) from exc
            _log("run.started", seed=seed, agent=agent, run_ids=[r.run_id for r in started])
            try:
                for run in started:
                    await manager.wait(run.run_id)
            except asyncio.CancelledError:
                await manager.shutdown()
                await _abort_unfinished(ledger, started, "cancelled by MCP client")
                raise
            finally:
                await manager.shutdown()
            reports = [build_run_report(store, r.run_id) for r in started]
            failed = [r for r in reports if r.status != "completed"]
            if failed:
                detail = "; ".join(f"{r.run_id}: {r.error}" for r in failed)
                _log("run.failed", runs=[r.run_id for r in failed], detail=detail)
                msg = f"run failed ({detail}). Its trace is stored in DuckDB under that run id."
                raise ToolError(msg)
            _log(
                "run.completed",
                runs={
                    r.run_id: {"trace_hash": r.trace_hash, "aggregate": r.aggregate}
                    for r in reports
                },
            )
            return CrashTestReport(
                seed=seed,
                suite_version=SUITE_VERSION,
                mode=mode,
                chaos_rate=chaos_rate,
                mutation=mutation,
                scenario_ids=_scenario_ids(store, started),
                duckdb_path=store.path,
                runs=reports,
            )


def _scenario_ids(store: Store, started: list[StartedRun]) -> list[str]:
    record = store.get_run(started[0].run_id)
    return record.scenario_ids if record else []


@mcp.tool(annotations=READ_ONLY)
def compare_agent_reliability(
    run_id: Annotated[str, Field(description="A run id from run_fable_crash_test.")],
    other_run_id: Annotated[
        str | None,
        Field(description="The opposite agent's run. Omit to use the run's paired run."),
    ] = None,
) -> ReliabilityComparison:
    """Diff a baseline run against a hardened run: aggregate delta, per-dimension means, which
    scenarios improved or regressed, and the guard activations or constraint verdicts that
    explain each delta. Refuses runs whose seed, suite, mutation or fault schedule differ.
    Reads DuckDB only.
    """
    with open_store() as store:
        try:
            diff = build_diff_report(store, run_id, other_run_id)
        except ServiceError as exc:
            raise _refuse("compare_agent_reliability", exc) from exc
        return build_comparison(store, diff)


def main() -> None:
    logging.basicConfig(stream=sys.stderr, level=logging.INFO, format="%(message)s")
    mcp.run(show_banner=False)


if __name__ == "__main__":
    main()
