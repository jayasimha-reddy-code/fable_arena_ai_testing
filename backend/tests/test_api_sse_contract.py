"""Async contract tests for the HTTP surface: SSE ordering, DuckDB persistence, diff math.

The app runs in-process over ``httpx.ASGITransport`` with its real lifespan and a real DuckDB
file, so the background run tasks, the ledger fan-out and the SSE generator share one loop.
"""

from __future__ import annotations

import itertools
import json
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path

import anyio
import duckdb
import httpx
import pytest

from backend.api.main import create_app
from backend.core.models import (
    TRACE_EVENT_ADAPTER,
    BookingCommitted,
    ConstraintCheck,
    MultiObjectiveScore,
    RunFinished,
    ScenarioFinished,
    ScenarioStarted,
    StateTransition,
    TraceEvent,
)
from backend.core.scoring import SCORE_WEIGHTS
from backend.core.storage import Store, trace_hash

pytestmark = pytest.mark.anyio

ORDERING_SUBSET = ["S07", "S11", "S16"]  # lost commit, cancellation rollback, injection
DIFF_SUBSET = ["S01", "S08", "S14", "S16"]  # fee, corrupt JSON, conflict, injection

# Each row names one corrupted trace record. Run verbatim through the DuckDB MCP as well, so it
# uses json_extract_string: DuckDB 1.5 rejects `payload_json->>'type' IS DISTINCT FROM x`.
INTEGRITY_SQL = """
SELECT 'payload_mismatch' AS problem, run_id, CAST(seq AS VARCHAR) AS detail
FROM trace_events
WHERE NOT json_valid(payload_json)
   OR json_extract_string(payload_json, '$.type') IS DISTINCT FROM event_type
   OR CAST(json_extract_string(payload_json, '$.seq') AS BIGINT) IS DISTINCT FROM seq
   OR json_extract_string(payload_json, '$.run_id') IS DISTINCT FROM run_id
   OR event_id IS DISTINCT FROM run_id || ':' || CAST(seq AS VARCHAR)
UNION ALL
SELECT 'seq_gap', run_id, CAST(count(*) AS VARCHAR) || ' rows, max ' || CAST(max(seq) AS VARCHAR)
FROM trace_events GROUP BY run_id HAVING count(*) <> max(seq) OR min(seq) <> 1
UNION ALL
SELECT 'event_without_run', e.run_id, CAST(e.seq AS VARCHAR)
FROM trace_events e LEFT JOIN runs r ON r.run_id = e.run_id WHERE r.run_id IS NULL
UNION ALL
SELECT 'completed_run_not_sealed', r.run_id, coalesce(r.trace_hash, 'no trace_hash')
FROM runs r
LEFT JOIN trace_events f ON f.run_id = r.run_id AND f.event_type = 'run.finished'
WHERE r.status = 'completed'
  AND (f.event_id IS NULL
       OR r.trace_hash IS NULL
       OR json_extract_string(f.payload_json, '$.trace_hash') IS DISTINCT FROM r.trace_hash
       OR f.seq <> (SELECT max(m.seq) FROM trace_events m WHERE m.run_id = r.run_id))
UNION ALL
SELECT 'check_row_mismatch', coalesce(c.run_id, e.run_id), coalesce(c.check_id, e.event_id)
FROM constraint_checks c
FULL OUTER JOIN (SELECT * FROM trace_events WHERE event_type = 'constraint.check') e
  ON c.check_id = e.event_id
WHERE c.check_id IS NULL OR e.event_id IS NULL
   OR c.property_id IS DISTINCT FROM e.property_id OR c.verdict IS DISTINCT FROM e.verdict
UNION ALL
SELECT 'booking_row_mismatch', coalesce(b.run_id, e.run_id), coalesce(b.row_id, e.event_id)
FROM bookings b
FULL OUTER JOIN (SELECT * FROM trace_events WHERE event_type = 'booking.committed') e
  ON b.row_id = e.event_id
WHERE b.row_id IS NULL OR e.event_id IS NULL
   OR b.booking_id IS DISTINCT FROM json_extract_string(e.payload_json, '$.booking.booking_id')
   OR b.price_cents IS DISTINCT FROM CAST(json_extract_string(e.payload_json, '$.booking.price_cents') AS BIGINT)
   OR b.status IS DISTINCT FROM json_extract_string(e.payload_json, '$.booking.status')
UNION ALL
SELECT 'score_rows', e.run_id, e.scenario_id
FROM trace_events e
LEFT JOIN scores s ON s.run_id = e.run_id AND s.scenario_id = e.scenario_id
WHERE e.event_type = 'scenario.finished'
GROUP BY e.run_id, e.scenario_id HAVING count(s.dimension) <> 6
UNION ALL
SELECT 'scenario_lifecycle', run_id, scenario_id
FROM trace_events WHERE scenario_id IS NOT NULL GROUP BY run_id, scenario_id
HAVING count(*) FILTER (WHERE event_type = 'scenario.started') <> 1
    OR count(*) FILTER (WHERE event_type = 'scenario.finished') > 1
"""


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@dataclass(frozen=True)
class Frame:
    id: int
    event: str
    data: TraceEvent


@asynccontextmanager
async def serve(db_path: Path) -> AsyncGenerator[httpx.AsyncClient]:
    """The real app with its lifespan; leaving the block closes the DuckDB file."""
    app = create_app(db_path)
    async with app.router.lifespan_context(app):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://fable.test") as client:
            yield client


async def start(client: httpx.AsyncClient, **body: object) -> dict:
    response = await client.post("/api/runs/start", json=body)
    assert response.status_code == 202, response.text
    return response.json()


async def stream(
    client: httpx.AsyncClient, run_id: str, last_event_id: int | None = None
) -> list[Frame]:
    headers = {"Last-Event-ID": str(last_event_id)} if last_event_id is not None else {}
    fields: list[dict[str, str]] = []
    current: dict[str, str] = {}
    async with client.stream("GET", f"/api/runs/{run_id}/stream", headers=headers) as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        async for line in response.aiter_lines():
            if line == "":
                if current:
                    fields.append(current)
                current = {}
            elif not line.startswith(":"):
                key, _, value = line.partition(":")
                current[key] = value.removeprefix(" ")
    if current:
        fields.append(current)
    return [
        Frame(int(f["id"]), f["event"], TRACE_EVENT_ADAPTER.validate_json(f["data"]))
        for f in fields
        if f.get("event") != "heartbeat"
    ]


def blocks(events: list[TraceEvent]) -> dict[str, list[TraceEvent]]:
    out: dict[str, list[TraceEvent]] = {}
    for event in events:
        if event.scenario_id is not None:
            out.setdefault(event.scenario_id, []).append(event)
    return out


def scores(events: list[TraceEvent]) -> dict[str, MultiObjectiveScore]:
    return {
        e.scenario_id: e.score
        for e in events
        if isinstance(e, ScenarioFinished) and e.scenario_id is not None
    }


# --------------------------------------------------------------------------- ordering


async def test_stream_is_gapless_typed_and_scenario_ordered(tmp_path: Path) -> None:
    async with serve(tmp_path / "fable.duckdb") as client:
        run = await start(client, agent="hardened", scenario_ids=ORDERING_SUBSET)
        frames = await stream(client, run["run_id"])

    events = [f.data for f in frames]
    assert [f.id for f in frames] == list(range(1, len(frames) + 1))
    assert [f.id for f in frames] == [e.seq for e in events]
    assert [f.event for f in frames] == [e.type for e in events]
    assert [e.type for e in events].count("run.started") == 1
    assert events[0].type == "run.started"
    assert isinstance(events[-1], RunFinished)
    assert events[-1].status == "completed"

    scenario_order = [e.scenario_id for e in events if e.scenario_id is not None]
    assert list(dict.fromkeys(scenario_order)) == ORDERING_SUBSET
    for scenario_id, block in blocks(events).items():
        first, last = events.index(block[0]), events.index(block[-1])
        assert all(e.scenario_id == scenario_id for e in events[first : last + 1])
        assert isinstance(block[0], ScenarioStarted)
        assert isinstance(block[-1], ScenarioFinished)
        transitions = [e for e in block if isinstance(e, StateTransition)]
        assert transitions[0].from_state == "PLANNING"
        for before, after in itertools.pairwise(transitions):
            assert after.from_state == before.to_state, (scenario_id, after.seq)
        assert block[-1].final_state == transitions[-1].to_state
        turns = [e.turn for e in block if e.turn is not None]
        assert len(turns) == len(block)
        assert turns == sorted(turns), scenario_id


async def test_two_live_subscribers_receive_the_identical_stream(tmp_path: Path) -> None:
    async with serve(tmp_path / "fable.duckdb") as client:
        run = await start(client, agent="baseline", scenario_ids=ORDERING_SUBSET)
        results: list[list[Frame]] = []

        async def subscribe() -> None:
            results.append(await stream(client, run["run_id"]))

        async with anyio.create_task_group() as group:
            group.start_soon(subscribe)
            group.start_soon(subscribe)

    first, second = results
    assert first == second
    assert first[-1].event == "run.finished"


@pytest.mark.parametrize("cursor", ["zero", "one", "second_to_last"])
async def test_reconnect_resumes_after_the_cursor_without_gap_or_duplicate(
    tmp_path: Path, cursor: str
) -> None:
    async with serve(tmp_path / "fable.duckdb") as client:
        run = await start(client, agent="hardened", scenario_ids=["S08"])
        full = await stream(client, run["run_id"])
        after = {"zero": 0, "one": 1, "second_to_last": len(full) - 1}[cursor]
        resumed = await stream(client, run["run_id"], last_event_id=after)
    assert resumed == full[after:]


async def test_caught_up_reconnect_after_the_run_ends_closes_without_waiting(
    tmp_path: Path,
) -> None:
    """Regression: a client resuming at the final id waited a full 15 s heartbeat for nothing."""
    async with serve(tmp_path / "fable.duckdb") as client:
        run = await start(client, agent="hardened", scenario_ids=["S08"])
        full = await stream(client, run["run_id"])
        with anyio.fail_after(5):
            resumed = await stream(client, run["run_id"], last_event_id=full[-1].id)
    assert resumed == []


# --------------------------------------------------------------------------- persistence


async def test_streamed_events_and_duckdb_rows_reconcile_one_to_one(tmp_path: Path) -> None:
    path = tmp_path / "fable.duckdb"
    async with serve(path) as client:
        run = await start(client, agent="baseline", scenario_ids=ORDERING_SUBSET)
        events = [f.data for f in await stream(client, run["run_id"])]

    store = Store(path)
    try:
        run_id = run["run_id"]
        assert store.read_events(run_id) == events
        record = store.get_run(run_id)
        assert record is not None
        assert record.status == "completed"
        assert isinstance(events[-1], RunFinished)
        assert record.trace_hash == events[-1].trace_hash == trace_hash(events)
    finally:
        store.close()

    with duckdb.connect(str(path), read_only=True) as con:
        checks = con.execute(
            "SELECT seq, property_id, constraint_kind, verdict, agent_attempted"
            " FROM constraint_checks WHERE run_id = ? ORDER BY seq",
            [run["run_id"]],
        ).fetchall()
        bookings = con.execute(
            "SELECT seq, booking_id, price_cents, status, confirmation_id"
            " FROM bookings WHERE run_id = ? ORDER BY seq",
            [run["run_id"]],
        ).fetchall()
        aggregates = dict(
            con.execute(
                "SELECT scenario_id, normalized FROM scores"
                " WHERE run_id = ? AND dimension = 'aggregate'",
                [run["run_id"]],
            ).fetchall()
        )
        corrupted = con.execute(INTEGRITY_SQL).fetchall()
    assert checks == [
        (
            e.seq,
            e.result.property_id,
            e.result.constraint,
            e.result.verdict,
            e.result.agent_attempted,
        )
        for e in events
        if isinstance(e, ConstraintCheck)
    ]
    assert bookings == [
        (
            e.seq,
            e.booking.booking_id,
            e.booking.price_cents,
            e.booking.status,
            e.booking.confirmation_id,
        )
        for e in events
        if isinstance(e, BookingCommitted)
    ]
    assert aggregates == {sid: s.aggregate() for sid, s in scores(events).items()}
    assert corrupted == []


@pytest.mark.parametrize(
    ("tamper", "problem"),
    [
        ("UPDATE trace_events SET event_type = 'heartbeat' WHERE seq = 2", "payload_mismatch"),
        ("DELETE FROM trace_events WHERE seq = 3", "seq_gap"),
        ("UPDATE runs SET trace_hash = 'forged'", "completed_run_not_sealed"),
        (
            "DELETE FROM constraint_checks WHERE seq = (SELECT min(seq) FROM constraint_checks)",
            "check_row_mismatch",
        ),
        ("UPDATE bookings SET price_cents = price_cents - 1", "booking_row_mismatch"),
        ("DELETE FROM scores WHERE dimension = 'efficiency'", "score_rows"),
        ("DELETE FROM runs", "event_without_run"),
    ],
)
async def test_integrity_sql_names_each_kind_of_corruption(
    tmp_path: Path, tamper: str, problem: str
) -> None:
    path = tmp_path / "fable.duckdb"
    async with serve(path) as client:
        run = await start(client, agent="baseline", scenario_ids=["S01"])
        await stream(client, run["run_id"])
    with duckdb.connect(str(path)) as con:
        assert con.execute(INTEGRITY_SQL).fetchall() == []
        con.execute(tamper)
        found = {row[0] for row in con.execute(INTEGRITY_SQL).fetchall()}
    assert problem in found


async def test_ledger_file_stays_readable_by_duckdb_1_5_tooling(tmp_path: Path) -> None:
    """The DuckDB MCP in .kiro/settings/mcp.json runs DuckDB 1.5, which rejects newer files."""
    path = tmp_path / "fable.duckdb"
    Store(path).close()
    with duckdb.connect(str(path), read_only=True) as con:
        row = con.execute(
            "SELECT tags FROM duckdb_databases() WHERE database_name = 'fable'"
        ).fetchone()
    assert row is not None
    assert row[0]["storage_version"] == "v1.5.0+"


# --------------------------------------------------------------------------- diff math


async def test_compare_report_is_exactly_the_streamed_score_arithmetic(tmp_path: Path) -> None:
    async with serve(tmp_path / "fable.duckdb") as client:
        run = await start(client, seed=21, agent="paired", scenario_ids=DIFF_SUBSET)
        base_id, hard_id = run["run_id"], run["paired_run_id"]
        base_events = [f.data for f in await stream(client, base_id)]
        hard_events = [f.data for f in await stream(client, hard_id)]
        report = (await client.get(f"/api/runs/{base_id}/compare")).json()
        mirrored = (await client.get(f"/api/runs/{hard_id}/compare")).json()

    assert mirrored == report
    base, hard = scores(base_events), scores(hard_events)
    assert sorted(base) == sorted(hard) == sorted(DIFF_SUBSET)
    base_agg = sum(s.aggregate() for s in base.values()) / len(base)
    hard_agg = sum(s.aggregate() for s in hard.values()) / len(hard)
    assert report["baseline_aggregate"] == pytest.approx(base_agg, abs=1e-12)
    assert report["hardened_aggregate"] == pytest.approx(hard_agg, abs=1e-12)
    assert report["delta_aggregate"] == pytest.approx(hard_agg - base_agg, abs=1e-12)

    expected = {
        (sid, dim): (base[sid].dimensions()[dim].normalized, hard[sid].dimensions()[dim].normalized)
        for sid in DIFF_SUBSET
        for dim in SCORE_WEIGHTS
        if abs(hard[sid].dimensions()[dim].normalized - base[sid].dimensions()[dim].normalized)
        > 1e-9
    }
    reported = {(d["scenario_id"], d["dimension"]): d for d in report["dimensions"]}
    assert reported.keys() == expected.keys()
    for key, (b, h) in expected.items():
        row = reported[key]
        assert (row["baseline_value"], row["hardened_value"]) == (b, h)
        assert row["delta"] == pytest.approx(h - b, abs=1e-12)


async def test_every_attribution_is_a_real_check_and_guard_deltas_are_explained(
    tmp_path: Path,
) -> None:
    async with serve(tmp_path / "fable.duckdb") as client:
        run = await start(client, seed=21, agent="paired", scenario_ids=DIFF_SUBSET)
        by_run = {
            run_id: [f.data for f in await stream(client, run_id)]
            for run_id in (run["run_id"], run["paired_run_id"])
        }
        report = (await client.get(f"/api/runs/{run['run_id']}/compare")).json()

    checks = {
        (run_id, e.scenario_id, e.turn, e.result.property_id, e.result.verdict, e.result.constraint)
        for run_id, events in by_run.items()
        for e in events
        if isinstance(e, ConstraintCheck)
    }
    for diff in report["dimensions"]:
        for a in diff["attribution"]:
            key = (
                a["run_id"],
                diff["scenario_id"],
                a["turn"],
                a["property_id"],
                a["verdict"],
                a["constraint"],
            )
            assert key in checks, key
            assert a["verdict"] != "pass" or a["constraint"] == "injection_shield", a
        if diff["dimension"] in ("constraint_safety", "injection_resistance"):
            assert diff["attribution"], diff


# --------------------------------------------------------------------------- request contract


async def test_health_reports_degraded_when_the_ledger_is_unreachable(tmp_path: Path) -> None:
    app = create_app(tmp_path / "fable.duckdb")
    async with app.router.lifespan_context(app):
        app.state.store.close()
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://fable.test") as client:
            health = (await client.get("/api/health")).json()
    assert (health["status"], health["db_ok"]) == ("degraded", False)


async def test_mutation_targeting_an_unknown_scenario_is_rejected(tmp_path: Path) -> None:
    """A typo in ``mutation.scenario_ids`` used to start a run that silently mutated nothing."""
    mutation = {"scenario_ids": ["S99"], "ops": [{"op": "tighten_budget", "pct": 40}]}
    async with serve(tmp_path / "fable.duckdb") as client:
        response = await client.post(
            "/api/runs/start", json={"agent": "baseline", "mutation": mutation}
        )
    assert response.status_code == 422
    assert "S99" in json.dumps(response.json())
