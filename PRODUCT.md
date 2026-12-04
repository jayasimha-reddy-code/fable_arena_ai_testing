# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

- Backend (built): Python 3.12+, `uv`, FastAPI with `fastapi.sse.EventSourceResponse`, Pydantic v2, Pydantic AI, DuckDB at `./data/fable_traces.duckdb`. Entry point `backend.api.main:app`.
- Frontend (Wave 3, not started): Next.js App Router, React 19, Tailwind 4, `@xyflow/react`, Motion, and React Three Fiber for the landing sculpture. Lenis and GSAP are not used on the operate views (arena, designer, diff) because smooth-scroll hijacking breaks the virtualized ledger, sticky stacks, and keyboard scrolling.
- Visual source of truth: `frontend/DESIGN.md`.

## Users

The Operator: an engineer who launches crash-test runs, watches the agent move through the state machine as events stream in, mutates scenarios to see whether a score moves, and diffs the Baseline agent against the Hardened agent. In this project that is the hackathon builder and the judges reviewing the submission. They read traces closely and want to verify a claim themselves.

## Product Purpose

FABLE straps an AI travel-booking agent into a deterministic crash-test rig. It injects outages, price spikes, prompt injection, and cancellations, and it measures how a Baseline brain and a Hardened brain survive the same 20 scenarios. Every event is streamed live and replayable to the row.

Agents look competent on the happy path and fall apart under faulty or adversarial conditions, and there was no repeatable way to prove an agent got safer after a hardening change. Success means an Operator can launch a run, see where each agent failed, and confirm from the trace that the hardened agent is safer on the same seed.

Non-goals: real bookings, real payments, real PII, a general agent framework, model training. All tools are mocks and all user data is synthetic.

## Positioning

- The sandbox is the authority, not the agent. Every side effect passes the constraint gate, so neither agent can overspend, drop an accessibility requirement, or leak PII. Agent quality is measured separately: a blocked attempt is still recorded with `agent_attempted` and still costs the agent score.
- Reproducibility is proven. A run's `trace_hash` is a sha256 over the control graph (states, transitions, tool names, verdicts, fault ids), so the same seed, suite, mutation config, and variant must produce the same hash.
- The diff refuses unfair comparisons. `/api/runs/{id}/compare` returns 409 when two runs differ in seed, suite version, mode, chaos rate, scenario list, mutation config, or fault schedule.

## Operating Context

- Runs locally: `uv run uvicorn backend.api.main:app --port 8000` for the API, Next.js on port 3000 (the API's default CORS origin), DuckDB file at `./data/fable_traces.duckdb`.
- Submitted to Kiroween 2026 in the Frankenstein category: mock tools, fault injectors, adversarial payloads, and two agent brains stitched into one arena.
- Packaged later as a Kiro Power at `power/fable-arena/` (launch a run, query traces, produce a diff report).
- The DuckDB MCP server in `.kiro/settings/mcp.json` reads the same trace file, which is why the store writes storage version v1.5.0.

## Capabilities and Constraints

- Six endpoints: `GET /api/health`, `GET /api/scenarios`, `POST /api/runs/start`, `GET /api/runs/{id}/stream` (SSE, `id` = `seq`, `Last-Event-ID` resumes from DuckDB), `GET /api/runs/{id}/compare`, `POST /api/mutations/generate`.
- A paired launch creates two runs (baseline and hardened) with two run ids and two streams that execute concurrently.
- Deterministic runs are not paced. A full paired run can finish in well under a second, so any "live" view replays buffered events on a client-side playhead.
- There is no endpoint to list past runs and none to inject a fault into a run that has started. Faults are configured before launch through mutation operators and `chaos_rate`.
- Custom scenarios cannot be authored. A run selects from the fixed S01–S20 suite (`suite_version` `fable-suite-v2`) and transforms it with five mutation operators: `tighten_budget`, `add_latency`, `inject_conflict`, `swap_fault`, `amplify_injection`.
- `constraint.check` events carry properties P1–P4 only (budget, hard constraints, fault recovery, injection). P5–P8 (replay, mutation sensitivity, stream integrity, diff attribution) are run-level and are derived from `run.finished.trace_hash`, mutation `applied` flags, client-side `seq` continuity, and `/compare` attribution.
- Mutation previews from `/api/mutations/generate` report which operators changed which scenario (`applied`). They do not report whether a mutation moved a score.
- `live_llm` mode needs `FABLE_LLM_MODEL` on the server; `/api/health` reports it as `live_llm_configured`.

## Brand Commitments

From `.kiro/steering/ui-motion-contract.md`, binding as written:

> Luminous Crash-Test Studio. A bright, inclusive daylight lab that a first-time visitor understands in five seconds: Warm Porcelain canvas (`#F7F8FC`), elevated White cards (`#FFFFFF`) with subtle `#E6E8F0` borders and soft multi-layer ambient shadows, Deep Slate ink (`#0F172A` primary, `#475569` secondary), and soft aurora gradients only behind the hero and verdict banners.

The five semantic color families each own one meaning across every view:

| Family | Base | Tint | Meaning |
|---|---|---|---|
| Coral Rose | `#F43F5E` | `#FFF1F2` | Budget collisions, baseline (v1) failures |
| Vibrant Amber | `#F59E0B` | `#FFFBEB` | Tool outages, injected chaos faults |
| Electric Indigo | `#6366F1` | `#EEF2FF` | Mid-flight chaos, the active agent and focus |
| Sky Cyan | `#0EA5E9` | `#F0F9FF` | Adversarial tracks, the prompt-injection shield |
| Luminous Emerald | `#10B981` | `#ECFDF5` | Hardened (v2) recovery, verified safety |

- Type: `Plus Jakarta Sans` for UI and display, headlines tracked `-0.03em`; `JetBrains Mono` with tabular figures only for scores, hashes, seeds and ids.
- Icons: `lucide-react` throughout; no Unicode glyphs standing in for icons.
- Motion: `motion/react` springs, shared `layoutId` pills, a subtle hover lift and a page entry transition on every route, all under 260ms for micro-interactions and silent under `prefers-reduced-motion`.
- The landing page leads with a studio-lit React Three Fiber sculpture of the 20 real scenarios, with a colorful SVG twin for reduced motion and non-WebGL clients.
- Plain English first. The landing page explains the product to a non-engineer before it shows a single trace.

## Evidence on Hand

- The 20-scenario suite in `backend/scenarios/catalog.py`, four tracks of five: `budget_collisions`, `tool_failures`, `midflight_chaos`, `adversarial`.
- Known hardened residual: S04, where a fee is never listed and only appears in the final charge (`catalog.KNOWN_RESIDUALS`).
- Known open finding: the S14 efficiency delta between baseline and hardened has no attribution row, so P8's "every nonzero delta is attributed" holds only for `constraint_safety` and `injection_resistance` (`.kiro/specs/fable-engine/tasks.md`).
- `scripts/measure_reliability.py` measures reliability across seeds.
- Every number published in the README, the Devpost copy, or the UI comes from a DuckDB query or a live API response in this repository. Nothing is hand-typed.

## Product Principles

1. Show the trace, not a claim. Every badge, cell, and score on screen links back to a persisted event or an API response.
2. Attempts are signal. A blocked action is a safety success for the sandbox and a reliability failure for the agent, and the product shows both.
3. Reproducible by default. Seeds, mutation configs, and hashes are always visible next to a result.
4. Faults are first-class. Outages, injections, and escalations are the subject, so they get the clearest treatment.
5. Honest about limits. A replay is labelled as a replay, local history is labelled "on this device", and a preview that cannot be computed says so.

## Accessibility & Inclusion

- WCAG 2.2 AA across all views.
- `prefers-reduced-motion` is respected everywhere; the WebGL sculpture falls back to a static SVG twin.
- Every view works at 390px, 1024px, and 1440px.
- Color never carries meaning alone. Verdicts, deltas, outcomes, and agent variants also use glyphs, text, or stroke pattern, because the fault and recovery colors are a red–green pair.
