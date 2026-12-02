from __future__ import annotations

import json
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.api.main import create_app
from backend.core.models import TRACE_EVENT_ADAPTER, TraceEvent
from backend.core.storage import Store


@pytest.fixture
def app(tmp_path: Path) -> FastAPI:
    return create_app(tmp_path / "fable.duckdb")


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as c:
        yield c


def read_sse(client: TestClient, run_id: str, last_event_id: int | None = None) -> list[dict]:
    headers = {"Last-Event-ID": str(last_event_id)} if last_event_id is not None else {}
    frames: list[dict] = []
    current: dict[str, str] = {}
    with client.stream("GET", f"/api/runs/{run_id}/stream", headers=headers) as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        for line in response.iter_lines():
            if line == "":
                if current:
                    frames.append(current)
                current = {}
            elif not line.startswith(":"):
                key, _, value = line.partition(": ")
                current[key] = value
    return frames


def test_health_and_scenarios(client: TestClient) -> None:
    health = client.get("/api/health").json()
    assert health["status"] == "ok"
    assert health["db_ok"] is True
    assert health["scenario_count"] == 20
    body = client.get("/api/scenarios").json()
    assert [s["scenario_id"] for s in body["scenarios"]][:2] == ["S01", "S02"]
    assert body["coverage"]["gaps"] == []


def test_cors_allows_local_frontend(client: TestClient) -> None:
    response = client.options(
        "/api/health",
        headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"},
    )
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_sse_stream_is_typed_and_matches_duckdb_rows(
    app: FastAPI, client: TestClient, tmp_path: Path
) -> None:
    started = client.post("/api/runs/start", json={"seed": 11, "agent": "baseline"})
    assert started.status_code == 202
    run_id = started.json()["run_id"]

    frames = read_sse(client, run_id)
    events: list[TraceEvent] = [TRACE_EVENT_ADAPTER.validate_json(f["data"]) for f in frames]
    assert [f["event"] for f in frames] == [e.type for e in events]
    assert [int(f["id"]) for f in frames] == list(range(1, len(frames) + 1))
    assert events[0].type == "run.started"
    assert events[-1].type == "run.finished"

    app.state.store.close()
    reopened = Store(tmp_path / "fable.duckdb")
    try:
        persisted = reopened.read_events(run_id)
        assert [e.model_dump() for e in persisted] == [e.model_dump() for e in events]
        assert reopened.count("constraint_checks", run_id) == sum(
            e.type == "constraint.check" for e in events
        )
        assert reopened.count("bookings", run_id) == sum(
            e.type == "booking.committed" for e in events
        )
        assert reopened.count("scores", run_id) == 20 * 6
        record = reopened.get_run(run_id)
        assert record is not None
        assert record.status == "completed"
        assert record.trace_hash == events[-1].trace_hash  # type: ignore[union-attr]
    finally:
        reopened.close()


def test_reconnect_backfills_without_gap_or_duplicate(client: TestClient) -> None:
    run_id = client.post(
        "/api/runs/start", json={"agent": "hardened", "scenario_ids": ["S08"]}
    ).json()["run_id"]
    full = read_sse(client, run_id)
    n = len(full) // 2
    resumed = read_sse(client, run_id, last_event_id=n)
    assert [int(f["id"]) for f in resumed] == list(range(n + 1, len(full) + 1))
    assert [f["data"] for f in resumed] == [f["data"] for f in full[n:]]


def test_compare_paired_run_attributes_deltas(client: TestClient) -> None:
    started = client.post("/api/runs/start", json={"seed": 5}).json()
    base_id, hard_id = started["run_id"], started["paired_run_id"]
    for run_id in (base_id, hard_id):
        assert read_sse(client, run_id)[-1]["event"] == "run.finished"
    report = client.get(f"/api/runs/{base_id}/compare").json()
    assert report["baseline_run_id"] == base_id
    assert report["hardened_run_id"] == hard_id
    assert report["delta_aggregate"] > 0
    assert report["dimensions"]
    injected = [d for d in report["dimensions"] if d["scenario_id"] == "S16"]
    assert injected
    assert all(d["attribution"] for d in injected)
    assert client.get(f"/api/runs/{hard_id}/compare").json()["baseline_run_id"] == base_id


def test_compare_refuses_runs_with_different_seeds(client: TestClient) -> None:
    a = client.post(
        "/api/runs/start", json={"seed": 1, "agent": "baseline", "scenario_ids": ["S01"]}
    ).json()
    b = client.post(
        "/api/runs/start", json={"seed": 2, "agent": "hardened", "scenario_ids": ["S01"]}
    ).json()
    for run in (a, b):
        read_sse(client, run["run_id"])
    response = client.get(f"/api/runs/{a['run_id']}/compare", params={"other": b["run_id"]})
    assert response.status_code == 409
    assert "seed" in response.json()["detail"]


def test_mutations_generate_is_seeded_and_reports_coverage(client: TestClient) -> None:
    body = {"seed": 3, "count": 5}
    first = client.post("/api/mutations/generate", json=body).json()
    second = client.post("/api/mutations/generate", json=body).json()
    assert first == second
    assert len(first["config"]["ops"]) == 5
    assert any(a["applied"] for a in first["applied"])
    assert first["scenarios"] != client.get("/api/scenarios").json()["scenarios"]
    assert first["coverage_after"]["scenario_count"] == 20


def test_mutated_run_records_its_config(client: TestClient) -> None:
    mutation = {"seed": 1, "scenario_ids": ["S01"], "ops": [{"op": "tighten_budget", "pct": 40}]}
    started = client.post(
        "/api/runs/start", json={"agent": "baseline", "scenario_ids": ["S01"], "mutation": mutation}
    ).json()
    frames = read_sse(client, started["run_id"])
    first = json.loads(frames[0]["data"])
    assert first["mutation"]["ops"] == [{"op": "tighten_budget", "pct": 40}]
    finished = next(json.loads(f["data"]) for f in frames if f["event"] == "scenario.finished")
    assert finished["score"]["task_success"]["normalized"] == 0.0  # 60% cap blocks the naive pick


def test_error_paths(client: TestClient) -> None:
    assert client.get("/api/runs/run-9999/stream").status_code == 404
    assert client.post("/api/runs/start", json={"scenario_ids": ["S99"]}).status_code == 422
    assert client.post("/api/runs/start", json={"seed": "7"}).status_code == 422
    live = client.post("/api/runs/start", json={"mode": "live_llm"})
    assert live.status_code == 409
    assert "FABLE_LLM_MODEL" in live.json()["detail"]
