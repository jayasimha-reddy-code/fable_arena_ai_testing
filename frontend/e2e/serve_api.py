"""Backend for the Playwright suite: the real FastAPI app on a throwaway DuckDB.

It never touches `data/fable_traces.duckdb`. The database lives in the OS temp directory and is
deleted on start, so every run of the suite begins with run ids `run-0001` and up.
"""

from __future__ import annotations

import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT))

import uvicorn  # noqa: E402

from backend.api.main import create_app  # noqa: E402

DB = Path(tempfile.gettempdir()) / "fable-e2e" / "fable.duckdb"
DB.parent.mkdir(parents=True, exist_ok=True)
for leftover in DB.parent.glob("fable.duckdb*"):
    leftover.unlink(missing_ok=True)

uvicorn.run(create_app(DB), host="127.0.0.1", port=8001, log_level="warning")
