"""DuckDB trace ledger: schema, typed reads/writes, persist-then-publish, ``trace_hash``."""

from __future__ import annotations

import asyncio
import hashlib
import json
import threading
from collections.abc import Generator, Sequence
from contextlib import contextmanager
from pathlib import Path
from typing import Any

import duckdb
from pydantic import BaseModel, ConfigDict

from backend.core.config import DEFAULT_DUCKDB_PATH, DUCKDB_STORAGE_VERSION, REPO_ROOT
from backend.core.models import (
    TRACE_EVENT_ADAPTER,
    AgentMode,
    AgentVariant,
    BookingCommitted,
    ConstraintCheck,
    FaultInjected,
    MultiObjectiveScore,
    MutationConfig,
    RunFinished,
    Scenario,
    ScenarioFinished,
    StateTransition,
    ToolCall,
    ToolResult,
    TraceEvent,
)
from backend.core.scoring import Attribution

SCHEMA_PATH = REPO_ROOT / "data" / "schema.sql"
TABLES = ("runs", "scenarios", "trace_events", "constraint_checks", "bookings", "scores")


class RunRecord(BaseModel):
    model_config = ConfigDict(frozen=True)

    run_id: str
    seed: int
    agent_variant: AgentVariant
    mode: AgentMode
    mutation_config: MutationConfig | None
    chaos_rate: float
    suite_version: str
    scenario_ids: list[str]
    trace_hash: str | None
    aggregate: float | None
    status: str
    paired_run_id: str | None
    error: str | None


# --------------------------------------------------------------------------- trace hash


def control_tuple(event: TraceEvent) -> list[Any]:
    """Prose-free projection of one event; the unit ``trace_hash`` is computed over."""
    from_state = event.from_state.value if isinstance(event, StateTransition) else None
    to_state = event.to_state.value if isinstance(event, StateTransition) else None
    tool = event.tool_name if isinstance(event, ToolCall | ToolResult) else None
    verdict = event.result.verdict if isinstance(event, ConstraintCheck) else None
    prop = event.result.property_id if isinstance(event, ConstraintCheck) else None
    fault = event.fault.fault_id if isinstance(event, FaultInjected) else None
    has_confirmation = (
        event.booking.confirmation_id is not None if isinstance(event, BookingCommitted) else None
    )
    return [
        event.seq,
        event.scenario_id,
        event.turn,
        from_state,
        to_state,
        event.type,
        tool,
        verdict,
        prop,
        fault,
        has_confirmation,
    ]


def trace_hash(events: Sequence[TraceEvent]) -> str:
    """sha256 of the control graph. Excludes run.finished, heartbeats, prose and id values."""
    tuples = [control_tuple(e) for e in events if e.type not in ("heartbeat", "run.finished")]
    blob = json.dumps(tuples, separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(blob.encode()).hexdigest()


# --------------------------------------------------------------------------- store


class Store:
    """Single DuckDB connection guarded by a lock. ``path=":memory:"`` is used in tests."""

    def __init__(self, path: Path | str = DEFAULT_DUCKDB_PATH) -> None:
        self.path = str(path)
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self._con = duckdb.connect(
            self.path, config={"storage_compatibility_version": DUCKDB_STORAGE_VERSION}
        )
        self._lock = threading.RLock()
        self.init_schema()

    def close(self) -> None:
        with self._lock:
            self._con.close()

    def init_schema(self) -> None:
        with self._lock:
            self._con.execute(SCHEMA_PATH.read_text(encoding="utf-8"))

    def _query(self, sql: str, params: Sequence[Any] = ()) -> list[tuple[Any, ...]]:
        with self._lock:
            return self._con.execute(sql, list(params)).fetchall()

    def _exec(self, sql: str, params: Sequence[Any] = ()) -> None:
        with self._lock:
            self._con.execute(sql, list(params))

    def ping(self) -> bool:
        return self._query("SELECT 1")[0][0] == 1

    def count(self, table: str, run_id: str | None = None) -> int:
        if table not in TABLES:
            msg = f"unknown table {table!r}"
            raise ValueError(msg)
        if run_id is None:
            return int(self._query(f"SELECT count(*) FROM {table}")[0][0])
        return int(self._query(f"SELECT count(*) FROM {table} WHERE run_id = ?", [run_id])[0][0])

    # ---- runs

    def create_run(
        self,
        *,
        seed: int,
        agent_variant: AgentVariant,
        mode: AgentMode,
        mutation: MutationConfig | None,
        chaos_rate: float,
        suite_version: str,
        scenarios: Sequence[Scenario],
    ) -> str:
        """Allocate a deterministic sequential run id and persist the header and scenarios."""
        with self._lock:
            run_id = f"run-{self.count('runs') + 1:04d}"
            self._exec(
                "INSERT INTO runs (run_id, seed, agent_variant, mode, mutation_config, chaos_rate,"
                " suite_version, scenario_ids, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'running')",
                [
                    run_id,
                    seed,
                    agent_variant,
                    mode,
                    mutation.model_dump_json() if mutation else None,
                    chaos_rate,
                    suite_version,
                    json.dumps([s.scenario_id for s in scenarios]),
                ],
            )
            for s in scenarios:
                self._exec(
                    "INSERT INTO scenarios VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    [
                        run_id,
                        s.scenario_id,
                        suite_version,
                        s.title,
                        s.band,
                        s.budget_cap_cents,
                        s.currency,
                        json.dumps([c.model_dump() for c in s.constraints]),
                        json.dumps([f.model_dump() for f in s.faults]),
                        json.dumps([p.model_dump() for p in s.injections]),
                        s.seed_offset,
                        s.model_dump_json(),
                    ],
                )
        return run_id

    def set_paired(self, run_id: str, other: str) -> None:
        self._exec("UPDATE runs SET paired_run_id = ? WHERE run_id = ?", [other, run_id])

    def finish_run(
        self,
        run_id: str,
        *,
        status: str,
        trace_hash: str | None,
        aggregate: float | None,
        error: str | None,
    ) -> None:
        self._exec(
            "UPDATE runs SET status = ?, trace_hash = ?, aggregate = ?, error = ? WHERE run_id = ?",
            [status, trace_hash, aggregate, error, run_id],
        )

    def fail_orphans(self) -> int:
        """Mark runs left "running" by a previous process as failed."""
        rows = self._query("SELECT run_id FROM runs WHERE status = 'running'")
        for (run_id,) in rows:
            self.finish_run(
                run_id,
                status="failed",
                trace_hash=None,
                aggregate=None,
                error="interrupted by server restart",
            )
        return len(rows)

    def get_run(self, run_id: str) -> RunRecord | None:
        rows = self._query(
            "SELECT run_id, seed, agent_variant, mode, mutation_config, chaos_rate, suite_version,"
            " scenario_ids, trace_hash, aggregate, status, paired_run_id, error"
            " FROM runs WHERE run_id = ?",
            [run_id],
        )
        if not rows:
            return None
        r = rows[0]
        return RunRecord(
            run_id=r[0],
            seed=r[1],
            agent_variant=r[2],
            mode=r[3],
            mutation_config=MutationConfig.model_validate_json(r[4]) if r[4] else None,
            chaos_rate=r[5],
            suite_version=r[6],
            scenario_ids=json.loads(r[7]),
            trace_hash=r[8],
            aggregate=r[9],
            status=r[10],
            paired_run_id=r[11],
            error=r[12],
        )

    def load_scenarios(self, run_id: str) -> list[Scenario]:
        rows = self._query(
            "SELECT scenario_json FROM scenarios WHERE run_id = ? ORDER BY scenario_id", [run_id]
        )
        return [Scenario.model_validate_json(r[0]) for r in rows]

    # ---- events

    def insert_event(self, event: TraceEvent) -> None:
        """Durably append one event plus its derived constraint/booking rows, atomically."""
        row_id = f"{event.run_id}:{event.seq}"
        from_state = event.from_state.value if isinstance(event, StateTransition) else None
        to_state = event.to_state.value if isinstance(event, StateTransition) else None
        tool = event.tool_name if isinstance(event, ToolCall | ToolResult) else None
        prop = event.result.property_id if isinstance(event, ConstraintCheck) else None
        verdict = event.result.verdict if isinstance(event, ConstraintCheck) else None
        fault = event.fault.fault_id if isinstance(event, FaultInjected) else None
        with self._lock:
            self._con.begin()
            try:
                self._con.execute(
                    "INSERT INTO trace_events VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    [
                        row_id,
                        event.run_id,
                        event.scenario_id,
                        event.seq,
                        event.turn,
                        event.type,
                        from_state,
                        to_state,
                        tool,
                        prop,
                        verdict,
                        fault,
                        event.model_dump_json(),
                    ],
                )
                if isinstance(event, ConstraintCheck):
                    r = event.result
                    self._con.execute(
                        "INSERT INTO constraint_checks VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                        [
                            row_id,
                            event.run_id,
                            event.scenario_id,
                            event.seq,
                            event.turn,
                            r.property_id,
                            r.constraint,
                            r.expected,
                            r.actual,
                            r.verdict,
                            r.agent_attempted,
                            json.dumps({"detail": r.detail}),
                        ],
                    )
                elif isinstance(event, BookingCommitted):
                    b = event.booking
                    self._con.execute(
                        "INSERT INTO bookings VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                        [
                            row_id,
                            event.run_id,
                            event.scenario_id,
                            event.seq,
                            event.turn,
                            b.booking_id,
                            b.kind,
                            b.offer_id,
                            b.price_cents,
                            b.status,
                            b.confirmed,
                            b.confirmation_id,
                            json.dumps(b.features),
                            b.from_injection,
                        ],
                    )
                elif isinstance(event, ScenarioFinished):
                    for name, dim in event.score.dimensions().items():
                        self._con.execute(
                            "INSERT INTO scores VALUES (?, ?, ?, ?, ?, ?)",
                            [
                                event.run_id,
                                event.scenario_id,
                                name,
                                dim.raw,
                                dim.normalized,
                                dim.weight,
                            ],
                        )
                    self._con.execute(
                        "INSERT INTO scores VALUES (?, ?, 'aggregate', ?, ?, 1.0)",
                        [
                            event.run_id,
                            event.scenario_id,
                            event.score.aggregate(),
                            event.score.aggregate(),
                        ],
                    )
                self._con.commit()
            except Exception:
                self._con.rollback()
                raise

    def max_seq(self, run_id: str) -> int:
        return int(
            self._query(
                "SELECT coalesce(max(seq), 0) FROM trace_events WHERE run_id = ?", [run_id]
            )[0][0]
        )

    def read_events(
        self, run_id: str, after_seq: int = 0, event_type: str | None = None
    ) -> list[TraceEvent]:
        sql = "SELECT payload_json FROM trace_events WHERE run_id = ? AND seq > ?"
        params: list[Any] = [run_id, after_seq]
        if event_type is not None:
            sql += " AND event_type = ?"
            params.append(event_type)
        rows = self._query(sql + " ORDER BY seq", params)
        return [TRACE_EVENT_ADAPTER.validate_json(r[0]) for r in rows]

    def scenario_scores(self, run_id: str) -> dict[str, MultiObjectiveScore]:
        return {
            e.scenario_id: e.score
            for e in self.read_events(run_id, event_type="scenario.finished")
            if isinstance(e, ScenarioFinished) and e.scenario_id is not None
        }

    def attributions(self, run_id: str, scenario_id: str, variant: str) -> list[Attribution]:
        rows = self._query(
            "SELECT property_id, verdict, agent_attempted, turn, constraint_kind, detail_json"
            " FROM constraint_checks WHERE run_id = ? AND scenario_id = ? ORDER BY seq",
            [run_id, scenario_id],
        )
        return [
            Attribution(
                run_id=run_id,
                agent_variant=variant,
                property_id=r[0],
                verdict=r[1],
                agent_attempted=r[2],
                turn=r[3],
                constraint=r[4],
                detail=json.loads(r[5]).get("detail", "") if r[5] else "",
            )
            for r in rows
        ]

    def finished_event(self, run_id: str) -> RunFinished | None:
        events = self.read_events(run_id, event_type="run.finished")
        last = events[-1] if events else None
        return last if isinstance(last, RunFinished) else None


# --------------------------------------------------------------------------- ledger


class TraceLedger:
    """Single writer. ``emit`` assigns ``seq``, persists to DuckDB, and only then publishes."""

    def __init__(self, store: Store) -> None:
        self.store = store
        self._seq: dict[str, int] = {}
        self._subscribers: dict[str, set[asyncio.Queue[TraceEvent]]] = {}

    async def emit(self, event: TraceEvent) -> TraceEvent:
        seq = self._seq.get(event.run_id)
        if seq is None:
            seq = self.store.max_seq(event.run_id)
        stamped = event.model_copy(update={"seq": seq + 1})
        self.store.insert_event(stamped)  # raises on failure: nothing is published
        self._seq[event.run_id] = seq + 1
        for queue in tuple(self._subscribers.get(event.run_id, ())):
            queue.put_nowait(stamped)
        await asyncio.sleep(0)
        return stamped

    @contextmanager
    def subscribe(self, run_id: str) -> Generator[asyncio.Queue[TraceEvent]]:
        queue: asyncio.Queue[TraceEvent] = asyncio.Queue()
        self._subscribers.setdefault(run_id, set()).add(queue)
        try:
            yield queue
        finally:
            self._subscribers[run_id].discard(queue)
            if not self._subscribers[run_id]:
                del self._subscribers[run_id]
