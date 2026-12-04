# Project FABLE — Backend & Simulation Invariants
- **Core Properties:**
  - `P1 (Constraint Safety):` Any tool call violating budget, accessibility, or safety constraints MUST be flagged and blocked/recorded in the trace ledger.
  - `P2 (Fault Injection):` Injected tool outages, conflicting instructions, and mid-run cancellations MUST transition the state machine deterministically.
  - `P3 (Reproducibility):` Every 20-scenario run MUST store its random seed, mutation config, and full step-by-step trace in DuckDB (`./data/fable_traces.duckdb`) for exact replay and baseline-vs-patched diffing.
- **Streaming:** Stream scenario execution events to the frontend via FastAPI `EventSourceResponse` (SSE) with typed Pydantic schemas.