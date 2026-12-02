"""FastAPI app: REST endpoints plus typed SSE streaming of the trace ledger."""

from __future__ import annotations

import asyncio
import logging
import os
from collections.abc import AsyncGenerator, AsyncIterable
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import duckdb
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.sse import EventSourceResponse, ServerSentEvent

from backend.api.schemas import (
    HealthResponse,
    MutationGenerateRequest,
    MutationGenerateResponse,
    ScenariosResponse,
    StartedRunInfo,
    StartRunRequest,
    StartRunResponse,
)
from backend.core.agents import LiveModeUnavailable, live_model_name
from backend.core.config import DEFAULT_DUCKDB_PATH, SSE_HEARTBEAT_SECONDS, SUITE_VERSION
from backend.core.models import Heartbeat, TraceEvent
from backend.core.mutation import analyze_coverage, apply_mutations, generate_config
from backend.core.runner import RunManager
from backend.core.scoring import DiffReport, build_dimension_diffs
from backend.core.storage import RunRecord, Store, TraceLedger
from backend.scenarios.catalog import default_suite

VERSION = "0.1.0"
DEFAULT_CORS_ORIGINS = ("http://localhost:3000", "http://127.0.0.1:3000")
logger = logging.getLogger(__name__)


def _cors_origins() -> list[str]:
    raw = os.environ.get("FABLE_CORS_ORIGINS")
    return [o.strip() for o in raw.split(",") if o.strip()] if raw else list(DEFAULT_CORS_ORIGINS)


def create_app(db_path: Path | str | None = None) -> FastAPI:
    path = db_path or os.environ.get("FABLE_DUCKDB_PATH") or DEFAULT_DUCKDB_PATH

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        store = Store(path)
        ledger = TraceLedger(store)
        app.state.store = store
        app.state.ledger = ledger
        app.state.manager = RunManager(ledger)
        store.fail_orphans()
        try:
            yield
        finally:
            await app.state.manager.shutdown()
            store.close()

    app = FastAPI(title="FABLE crash-test arena", version=VERSION, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_cors_origins(),
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )
    _register_routes(app)
    return app


def get_store(request: Request) -> Store:
    return request.app.state.store


def get_ledger(request: Request) -> TraceLedger:
    return request.app.state.ledger


def get_manager(request: Request) -> RunManager:
    return request.app.state.manager


StoreDep = Annotated[Store, Depends(get_store)]
LedgerDep = Annotated[TraceLedger, Depends(get_ledger)]
ManagerDep = Annotated[RunManager, Depends(get_manager)]


def require_run(run_id: str, store: StoreDep) -> RunRecord:
    run = store.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"unknown run {run_id}")
    return run


RunDep = Annotated[RunRecord, Depends(require_run)]


def _sse(event: TraceEvent) -> ServerSentEvent:
    return ServerSentEvent(data=event, event=event.type, id=str(event.seq))


def _mismatches(a: RunRecord, b: RunRecord, store: Store) -> list[str]:
    problems: list[str] = []
    for field in ("seed", "suite_version", "mode", "chaos_rate", "scenario_ids", "mutation_config"):
        if getattr(a, field) != getattr(b, field):
            problems.append(field)
    if store.load_scenarios(a.run_id) != store.load_scenarios(b.run_id):
        problems.append("scenario/fault_schedule")
    return problems


def _register_routes(app: FastAPI) -> None:
    @app.get("/api/health")
    def health(store: StoreDep) -> HealthResponse:
        try:
            db_ok = store.ping()
        except duckdb.Error:
            logger.warning("trace ledger ping failed", exc_info=True)
            db_ok = False
        return HealthResponse(
            status="ok" if db_ok else "degraded",
            version=VERSION,
            suite_version=SUITE_VERSION,
            scenario_count=len(default_suite()),
            duckdb_path=store.path,
            db_ok=db_ok,
            live_llm_configured=live_model_name() is not None,
        )

    @app.get("/api/scenarios")
    def scenarios() -> ScenariosResponse:
        suite = default_suite()
        return ScenariosResponse(
            suite_version=SUITE_VERSION, scenarios=suite, coverage=analyze_coverage(suite)
        )

    @app.post("/api/runs/start", status_code=202)
    async def start_run(body: StartRunRequest, manager: ManagerDep) -> StartRunResponse:
        known = {s.scenario_id for s in default_suite()}
        targets = body.mutation.scenario_ids if body.mutation else None
        unknown = sorted({*(body.scenario_ids or []), *(targets or [])} - known)
        if unknown:
            raise HTTPException(status_code=422, detail=f"unknown scenario ids: {unknown}")
        try:
            started = manager.start(
                seed=body.seed,
                agent=body.agent,
                mode=body.mode,
                scenario_ids=body.scenario_ids,
                mutation=body.mutation,
                chaos_rate=body.chaos_rate,
            )
        except LiveModeUnavailable as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        runs = [
            StartedRunInfo(
                variant=s.variant, run_id=s.run_id, stream_url=f"/api/runs/{s.run_id}/stream"
            )
            for s in started
        ]
        return StartRunResponse(
            seed=body.seed,
            run_id=runs[0].run_id,
            paired_run_id=runs[1].run_id if len(runs) > 1 else None,
            runs=runs,
        )

    @app.get("/api/runs/{run_id}/stream", response_class=EventSourceResponse)
    async def stream_run(
        run: RunDep,
        store: StoreDep,
        ledger: LedgerDep,
        manager: ManagerDep,
        last_event_id: Annotated[int | None, Header()] = None,
    ) -> AsyncIterable[ServerSentEvent]:
        """Backfill persisted events after ``Last-Event-ID``, then tail live events."""
        run_id = run.run_id
        cursor = last_event_id or 0
        with ledger.subscribe(run_id) as queue:
            for event in store.read_events(run_id, after_seq=cursor):
                cursor = event.seq
                yield _sse(event)
                if event.type == "run.finished":
                    return
            while True:
                if queue.empty() and not manager.is_active(run_id):
                    return
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=SSE_HEARTBEAT_SECONDS)
                except TimeoutError:
                    if not manager.is_active(run_id):
                        return
                    yield ServerSentEvent(
                        data=Heartbeat(run_id=run_id, seq=cursor), event="heartbeat"
                    )
                    continue
                if event.seq <= cursor:
                    continue
                if event.seq > cursor + 1:
                    for missed in store.read_events(run_id, after_seq=cursor):
                        cursor = missed.seq
                        yield _sse(missed)
                        if missed.type == "run.finished":
                            return
                    continue
                cursor = event.seq
                yield _sse(event)
                if event.type == "run.finished":
                    return

    @app.get("/api/runs/{run_id}/compare")
    def compare_runs(run: RunDep, store: StoreDep, other: str | None = None) -> DiffReport:
        other_id = other or run.paired_run_id
        if other_id is None:
            raise HTTPException(
                status_code=409, detail="run has no paired run; pass ?other=<run_id>"
            )
        other_run = store.get_run(other_id)
        if other_run is None:
            raise HTTPException(status_code=404, detail=f"unknown run {other_id}")
        if {run.agent_variant, other_run.agent_variant} != {"baseline", "hardened"}:
            raise HTTPException(
                status_code=409, detail="compare needs one baseline and one hardened run"
            )
        unfinished = [r.run_id for r in (run, other_run) if r.status != "completed"]
        if unfinished:
            raise HTTPException(status_code=409, detail=f"runs not completed: {unfinished}")
        problems = _mismatches(run, other_run, store)
        if problems:
            raise HTTPException(status_code=409, detail=f"runs are not comparable: {problems}")
        base, hard = (run, other_run) if run.agent_variant == "baseline" else (other_run, run)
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

    @app.post("/api/mutations/generate")
    def generate_mutations(body: MutationGenerateRequest) -> MutationGenerateResponse:
        suite = default_suite()
        known = {s.scenario_id for s in suite}
        unknown = sorted(set(body.scenario_ids or []) - known)
        if unknown:
            raise HTTPException(status_code=422, detail=f"unknown scenario ids: {unknown}")
        config = generate_config(
            suite, seed=body.seed, count=body.count, scenario_ids=body.scenario_ids
        )
        result = apply_mutations(suite, config)
        return MutationGenerateResponse(
            config=config,
            scenarios=result.scenarios,
            applied=result.applied,
            coverage_before=analyze_coverage(suite),
            coverage_after=analyze_coverage(result.scenarios),
        )


app = create_app()
