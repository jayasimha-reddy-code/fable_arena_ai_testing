"""``scripts.benchmarks`` reports what the engine itself computes from the same DuckDB rows."""

from __future__ import annotations

import asyncio
import re
from pathlib import Path

import pytest

from backend.core.reports import build_run_report
from backend.core.runner import RunManager
from backend.core.storage import Store, TraceLedger
from scripts import benchmarks


@pytest.fixture(scope="module")
def paired(tmp_path_factory: pytest.TempPathFactory) -> tuple[Path, str, str]:
    db = tmp_path_factory.mktemp("bench") / "traces.duckdb"

    async def go() -> tuple[str, str]:
        store = Store(db)
        try:
            manager = RunManager(TraceLedger(store))
            base, hard = manager.start(seed=benchmarks.DEFAULT_SEED, agent="paired")
            await manager.wait(base.run_id)
            await manager.wait(hard.run_id)
            return base.run_id, hard.run_id
        finally:
            store.close()

    base_id, hard_id = asyncio.run(go())
    return db, base_id, hard_id


def generate(db: Path, out: Path) -> str:
    assert benchmarks.main(["--db", str(db), "--out", str(out)]) == 0
    return out.read_text(encoding="utf-8")


def row(text: str, label: str) -> list[str]:
    [line] = [ln for ln in text.splitlines() if ln.startswith(f"| {label}")]
    return [c.strip() for c in line.strip("|").split("|")]


def test_headline_numbers_equal_the_engine_reports(
    paired: tuple[Path, str, str], tmp_path: Path
) -> None:
    db, base_id, hard_id = paired
    text = generate(db, tmp_path / "b.md")
    store = Store(db)
    try:
        base, hard = build_run_report(store, base_id), build_run_report(store, hard_id)
    finally:
        store.close()
    reliable = row(text, "Scenarios reliable")
    assert reliable[1:3] == [str(base.scenarios_reliable), str(hard.scenarios_reliable)]
    aggregate = row(text, "Aggregate score")
    assert base.aggregate is not None
    assert hard.aggregate is not None
    assert aggregate[1:3] == [f"{base.aggregate:.4f}", f"{hard.aggregate:.4f}"]
    attempted = row(text, "Blocked or violating")
    for cell, report in zip(attempted[1:3], (base, hard), strict=True):
        assert cell == str(sum(v.agent_attempted for s in report.scenarios for v in s.violations))
    events = row(text, "Trace events persisted")
    assert events[1:3] == [str(base.events_total), str(hard.events_total)]
    hashes = row(text, "Trace hash")
    assert base.trace_hash is not None
    assert hard.trace_hash is not None
    assert hashes[1:3] == [f"`{base.trace_hash[:12]}`", f"`{hard.trace_hash[:12]}`"]


def test_per_scenario_reliability_matches_is_reliable(
    paired: tuple[Path, str, str], tmp_path: Path
) -> None:
    db, base_id, hard_id = paired
    text = generate(db, tmp_path / "b.md")
    store = Store(db)
    try:
        base, hard = build_run_report(store, base_id), build_run_report(store, hard_id)
    finally:
        store.close()
    rows = [ln.strip("| ").split(" | ") for ln in text.splitlines() if re.match(r"\| S\d\d ", ln)]
    cells = {r[0]: r for r in rows}
    assert len(cells) == benchmarks.SCENARIO_COUNT
    yes_no = {True: "yes", False: "no"}
    for b, h in zip(base.scenarios, hard.scenarios, strict=True):
        got = cells[b.scenario_id]
        assert got[2:4] == [yes_no[b.reliable], yes_no[h.reliable]], b.scenario_id
        assert got[4:6] == [f"{b.aggregate:.4f}", f"{h.aggregate:.4f}"], b.scenario_id


def test_refuses_to_report_without_a_comparable_pair(tmp_path: Path) -> None:
    db = tmp_path / "empty.duckdb"
    Store(db).close()
    out = tmp_path / "b.md"
    assert benchmarks.main(["--db", str(db), "--out", str(out)]) == 1
    assert not out.exists()
    assert benchmarks.main(["--db", str(tmp_path / "missing.duckdb"), "--out", str(out)]) == 1


def test_regression_table_lists_exactly_where_hardened_scores_lower(
    paired: tuple[Path, str, str], tmp_path: Path
) -> None:
    db, base_id, hard_id = paired
    text = generate(db, tmp_path / "b.md")
    store = Store(db)
    try:
        base, hard = build_run_report(store, base_id), build_run_report(store, hard_id)
    finally:
        store.close()
    expected = sorted(
        (b.scenario_id, dim)
        for b, h in zip(base.scenarios, hard.scenarios, strict=True)
        for dim in b.dimensions
        if h.dimensions[dim] < b.dimensions[dim] - 1e-9
    )
    section = text.split("## Where hardened v2 scores below baseline v1")[1].split(
        "## Per scenario"
    )[0]
    listed = sorted(
        (cells[0], cells[1])
        for cells in (
            ln.strip("| ").split(" | ") for ln in section.splitlines() if re.match(r"\| S\d\d ", ln)
        )
    )
    assert listed == expected
    assert expected, "the benchmark pair has known efficiency regressions"
