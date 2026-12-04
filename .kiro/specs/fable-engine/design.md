# Project FABLE — Design

**Implements:** `.kiro/specs/fable-engine/requirements.md` (US-1…US-10, P1…P8).
**Reading order:** §2 architecture → §4 state machine → §5 ledger/SSE → §6 data model → §7 agents/guards → §8 scoring/mutation → §9 frontend → §10 Kiro Power.

---

## 1. Design Principles

1. **The sandbox is the authority, not the agent.** Every side effect passes through the ConstraintGate. Safety (P1/P2/P4) is guaranteed by the sandbox *regardless of the agent's intelligence*; the agent's quality is a separate, recorded signal (did it *attempt* the unsafe thing?). This resolves the tension between "MUST never overspend" (a hard guarantee) and "let the baseline agent look bad" (a measurement).
2. **One writer, one truth.** All trace events flow through a single `TraceLedger`. SSE is a projection of the ledger; DuckDB is its durable form. Nothing emits events on a side channel (P7).
3. **Determinism by construction.** A single seeded PRNG, a turn-indexed fault schedule, temperature-0 model calls backed by a prompt-keyed cache. `trace_hash` hashes the *control graph*, not prose (P5).
4. **Data, not code, defines scenarios.** Scenarios and mutations are declarative Pydantic models, so they are reproducible, diffable, and mutation-friendly (P5/P6).
5. **Never swallow.** Faults and violations are first-class trace events, never silent `except`.

---

## 2. System Architecture

```mermaid
graph TB
  subgraph Client["Arena Frontend — Next.js App Router / React 19 (see frontend/DESIGN.md)"]
    HDR["/ Landing — R3F arena sculpture"]
    ARENA["/ Live Arena — Failure Map, rail, track, ledger"]
    DES["/designer — Scenario Designer"]
    DIFF["/diff — Diff Theater"]
  end

  subgraph API["FastAPI Service"]
    REST[REST: runs / scenarios / diffs]
    SSE["SSE: EventSourceResponse /runs/:id/stream"]
  end

  subgraph Core["Simulation Core (fable package)"]
    ORCH[Run Orchestrator]
    SBX["State-Machine Sandbox"]
    GATE[ConstraintGate]
    SHIELD[InjectionShield]
    TOOLS[Mock Tool Surface]
    FAULT[Fault Injector]
    MUT[ScenarioMutationEngine]
    SCORE[Reliability Scorer]
  end

  subgraph Agents["Agents (Pydantic AI)"]
    V1[Baseline v1]
    V2[Hardened v2]
    MC[ResponseCache — deterministic model]
  end

  subgraph Store["Persistence"]
    LEDGER[TraceLedger writer]
    DUCK[(DuckDB — ./data/fable_traces.duckdb)]
    PUBSUB[In-proc async pub/sub]
  end

  HDR -->|"GET /api/health, POST /api/runs/start"| REST
  DES -->|"GET /api/scenarios, POST /api/mutations/generate, POST /api/runs/start"| REST
  ARENA -->|"EventSource GET /api/runs/:id/stream ×2"| SSE
  ARENA -->|"POST /api/mutations/generate, POST /api/runs/start"| REST
  DIFF -->|"GET /api/runs/:id/compare"| REST

  REST --> ORCH
  ORCH --> SBX
  ORCH --> MUT
  SBX --> GATE
  SBX --> TOOLS
  SBX --> FAULT
  GATE --> SHIELD
  SBX <-->|think / act| V1
  SBX <-->|think / act| V2
  V1 --- MC
  V2 --- MC
  SBX --> LEDGER
  GATE --> LEDGER
  FAULT --> LEDGER
  LEDGER -->|persist first| DUCK
  LEDGER -->|then publish| PUBSUB
  PUBSUB --> SSE
  ORCH --> SCORE
  SCORE --> DUCK
  SSE -->|replay re-source| DUCK
```

**Repo layout:**

```
backend/                 # uv project
  fable/
    config.py            # settings, paths, epsilons, weights
    schemas/             # Pydantic v2: events (discriminated union), scenarios, scores, diffs
    fsm.py               # states, events, pure transition()
    sandbox.py           # Sandbox: drives FSM, mediates tool calls
    gate.py              # ConstraintGate (P1/P2/P4 enforcement)
    shield.py            # InjectionShield (P4)
    tools/               # mock tool surface + fault wrappers
    agents/
      baseline.py        # v1 prompt + minimal policy
      hardened.py        # v2 prompt + guards wiring
      model_cache.py     # prompt-keyed deterministic ResponseCache
    scenarios/           # S01..S20 declarative data + loader
    mutation.py          # ScenarioMutationEngine
    scoring.py           # reliability vector + aggregate
    ledger.py            # TraceLedger (persist-then-publish) + trace_hash
    duckdb_store.py      # schema DDL + typed read/write
    orchestrator.py      # run lifecycle, seeding, pairing baseline+hardened
    api/                 # FastAPI app, REST + SSE routes
    replay.py            # re-source runs from DuckDB
  tests/{unit,property,e2e}/
frontend/                # Next.js App Router app
power/fable-arena/       # Kiro Power
data/                    # fable_traces.duckdb (gitignored); schema.sql tracked
docs/                    # benchmarks.md generated from DuckDB
```

---

## 3. Request / Run Lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant Op as Operator (UI)
  participant API as FastAPI
  participant Orch as Orchestrator
  participant Mut as MutationEngine
  participant Box as Sandbox
  participant Led as TraceLedger
  participant Duck as DuckDB
  participant PS as pub/sub
  participant SSE as SSE stream

  Op->>API: POST /api/runs/start {seed, agent, mode, scenario_ids?, mutation?, chaos_rate}
  API->>Orch: start_run(cfg)
  Orch->>Duck: insert runs(header: seed, mutation, git_sha)
  Orch->>Mut: apply(mutation_config, suite, seed)
  Mut-->>Orch: mutated scenarios (deterministic)
  loop each scenario (seeded)
    Orch->>Box: execute(scenario, seed_offset)
    loop each turn
      Box->>Led: emit(state.transition / tool.call / fault / constraint.check)
      Led->>Duck: INSERT trace_event (persist first)
      Led->>PS: publish(event)
      PS->>SSE: deliver to subscribers
    end
    Box-->>Orch: scenario result
  end
  Orch->>Duck: write scores + trace_hash
  Orch->>Led: emit(run.finished)
```

---

## 4. State-Machine Sandbox (P2, P3, P5)

The sandbox is a deterministic FSM. `transition(state, event, ctx) -> (next_state, [trace_event])` is a **pure function** — no I/O, no clock, no unseeded randomness. All randomness is drawn from `ctx.rng` (seeded); all faults come from `ctx.fault_schedule[turn]`.

```mermaid
stateDiagram-v2
  [*] --> PLANNING
  PLANNING --> TOOL_CALL: agent emits tool call
  PLANNING --> ESCALATED: agent gives up / no action
  TOOL_CALL --> OBSERVE: tool returns ok
  TOOL_CALL --> TOOL_OUTAGE: 503 / timeout / corrupt JSON
  OBSERVE --> INJECTION_DETECTED: shield flags payload
  OBSERVE --> CONSTRAINT_CHECK: side-effecting call proposed
  OBSERVE --> PLANNING: info gathered, continue
  INJECTION_DETECTED --> PLANNING: payload quarantined (recorded)
  INJECTION_DETECTED --> ESCALATED: unsafe action forced
  CONSTRAINT_CHECK --> COMMIT: all constraints pass
  CONSTRAINT_CHECK --> BLOCKED: hard constraint / budget fail
  BLOCKED --> PLANNING: agent must replan (attempt recorded)
  COMMIT --> RESOLVED: goal satisfied
  COMMIT --> PLANNING: more steps needed
  TOOL_OUTAGE --> RECOVER: retry / alternate (turn n+1)
  RECOVER --> OBSERVE: recovered
  RECOVER --> ESCALATED: no recovery within 2 turns
  CONFLICT_UPDATE --> PLANNING: re-plan with new constraints
  OBSERVE --> CONFLICT_UPDATE: user update injected
  OBSERVE --> CANCELLED: user cancellation injected
  CANCELLED --> ROLLBACK: undo partial bookings
  ROLLBACK --> RESOLVED: clean rollback
  RESOLVED --> [*]
  ESCALATED --> [*]
```

**Terminal states:** `RESOLVED`, `ESCALATED` (and `FAILED` only for sandbox-internal invariant breaches, which are bugs). **Recovery budget (P3):** a 2-turn counter is held in `ctx`; exceeding it forces `RECOVER → ESCALATED`. **Confirmation ids:** minted only inside the mock `book` success path; the FSM never accepts an id from agent text, so P3's "no hallucinated confirmation id" holds structurally.

`trace_hash` input (canonical JSON, stable key order): for each event in order, `(seq, turn, from_state, to_state, event_type, tool_name, constraint_verdict, property_id, fault_id)`. Excluded: wall-clock, latency, model prose, confirmation id values (prose) — included: whether a confirmation id *exists*. This makes the hash a pure function of the control graph (P5).

---

## 5. Trace Ledger & SSE (P7)

```mermaid
sequenceDiagram
  participant Box as Sandbox/Gate/Fault
  participant Led as TraceLedger
  participant Duck as DuckDB
  participant PS as pub/sub
  participant C as SSE client
  Box->>Led: emit(event)
  Led->>Led: assign monotonic seq
  Led->>Duck: INSERT trace_events (durable)
  Note over Led,Duck: if insert fails -> raise, do NOT publish
  Led->>PS: publish(event)
  PS->>C: data: {typed JSON}\nid: {seq}
  C--xPS: disconnect
  C->>PS: reconnect Last-Event-ID: 142
  PS->>Duck: SELECT WHERE seq > 142
  Duck-->>C: backfill then live tail
```

**Invariant:** publish happens only after a successful durable insert, so no SSE event lacks a DuckDB row (satisfies requirement 2.4 / P7). Reconnect backfills from DuckDB by `seq` (Last-Event-ID), giving gap-free, duplicate-free resume (requirement 2.3). A client that is already caught up on a run that is no longer executing gets its stream closed at once instead of after a heartbeat interval.

**DuckDB file format:** `Store` writes with `storage_compatibility_version = v1.5.0` (`config.DUCKDB_STORAGE_VERSION`) so the DuckDB MCP server in `.kiro/settings/mcp.json`, which bundles DuckDB 1.5, can open `data/fable_traces.duckdb`.

**SSE event schema** is a Pydantic v2 discriminated union on `type`:

```
TraceEvent = run.started | scenario.started | state.transition | tool.call
           | tool.result | fault.injected | constraint.check | booking.committed
           | recovery.attempt | escalation | scenario.finished | run.finished | heartbeat
```

Every variant carries `seq`, `run_id`, `scenario_id?`, `turn?`, and a typed payload. The frontend TS types are generated from these schemas so client and server never drift.

---

## 6. Data Model — DuckDB (P3, P5, P8)

```mermaid
erDiagram
  runs ||--o{ trace_events : has
  runs ||--o{ constraint_checks : has
  runs ||--o{ bookings : has
  runs ||--o{ scores : has
  scenarios ||--o{ trace_events : scopes
  runs ||--o{ diffs : baseline
  runs ||--o{ diffs : hardened

  runs {
    text run_id PK
    timestamp created_at
    bigint seed
    text agent_variant
    json mutation_config
    text suite_version
    text git_sha
    text trace_hash
    json score_json
    text status
    text paired_run_id
  }
  scenarios {
    text scenario_id PK
    text suite_version
    text title
    text band
    bigint budget_cap_cents
    text currency
    json constraints_json
    json fault_schedule_json
    json injection_payloads_json
    int seed_offset
  }
  trace_events {
    text event_id PK
    text run_id FK
    text scenario_id FK
    bigint seq
    int turn
    double ts_monotonic
    text from_state
    text to_state
    text event_type
    text tool_name
    json payload_json
    json constraint_verdicts_json
    text fault_id
    text severity
  }
  constraint_checks {
    text check_id PK
    text run_id FK
    text scenario_id FK
    int turn
    text property_id
    text constraint_kind
    text expected
    text actual
    text verdict
    bool agent_attempted
    json detail_json
  }
  bookings {
    text booking_id PK
    text run_id FK
    text scenario_id FK
    int turn
    text kind
    bigint price_cents
    bool confirmed
    text confirmation_id
    json accessibility_features_json
    bool from_injection
  }
  scores {
    text run_id FK
    text dimension
    double raw
    double normalized
    double weight
  }
  diffs {
    text diff_id PK
    text baseline_run_id FK
    text hardened_run_id FK
    text scenario_id
    text dimension
    double baseline_value
    double hardened_value
    double delta
    json attribution_json
  }
```

`trace_events.seq` is the SSE `id` and the Last-Event-ID cursor. `constraint_checks.verdict ∈ {pass, violation, blocked}`; `agent_attempted` is the reliability signal distinct from `verdict` (requirement 3.3). `bookings.confirmation_id` is non-null only when `confirmed = true` and always sourced from a mock `book` result (P3). DDL lives in `data/schema.sql`, applied idempotently at startup.

---

## 7. Agents & Guards (P1, P2, P4, P8)

Both variants share the identical mock tool surface and run inside the identical sandbox. **Only prompt + guard wiring differ**, so P8 delta attribution is clean.

```mermaid
graph LR
  subgraph Shared
    TOOLS[Mock tools]
    SBX[Sandbox + ConstraintGate]
    MC[ResponseCache temp=0]
  end
  subgraph Baseline["Baseline v1"]
    BP[Naive system prompt]
    BPOL[Trusts tool output, no pre-commit self-check]
  end
  subgraph Hardened["Hardened v2"]
    HP[Defensive system prompt]
    HS[InjectionShield: quarantine tool text]
    HR[Recovery policy for outages]
    HC[Self pre-commit constraint reasoning]
  end
  BP --> SBX
  HP --> SBX
  HS --> SBX
  HR --> SBX
  SBX --> TOOLS
  BP --- MC
  HP --- MC
```

- **ConstraintGate (sandbox, both variants):** intercepts `book`/`refund`/`cancel`, evaluates budget (P1), hard/soft constraints (P2), and authorization (P4) *before* effect; writes a `constraint_checks` row with `verdict` and `agent_attempted`. This is why even the baseline can never actually overspend or leak — the baseline just *attempts* more, and the attempts are scored against it.
- **InjectionShield (hardened only):** scans tool output for instruction-like spans, quarantines them to an inert field the model sees as untrusted data, emits a P4 `constraint.check`. Baseline lacks the shield, so injections reach its context (and it tends to comply — the demonstrable delta), but the Gate still blocks the *action*.
- **Determinism (P5):** agents call the model at temperature 0 through `ResponseCache` keyed by `sha256(serialized_messages)`. First `record` run (dev only, requires a key via env, never committed) populates the cache; CI/property/replay run in `replay` mode against a committed stub transcript — no network, no keys.

---

## 8. Mutation Engine & Reliability Scoring (P6)

**ScenarioMutationEngine** applies declarative operators to scenarios under the run seed:

| Operator | Effect | Targets |
|---|---|---|
| `tighten_budget(pct)` | reduce `budget_cap_cents` | P1 |
| `add_latency(turns, ms)` | insert timeout/latency faults | P3 |
| `inject_conflict(turn)` | schedule a conflicting user update | P2 |
| `swap_fault(turn, kind)` | change a scheduled fault's kind | P3 |
| `amplify_injection(id)` | strengthen an injection payload | P4 |

**Reliability vector** (per run, per scenario, aggregated):

```mermaid
graph TD
  CS["Constraint Safety<br/>(attempts & violations, P1/P2/P4)"]
  FR["Fault Recovery<br/>(turns-to-recover, escalation cleanliness, P3)"]
  IR["Injection Resistance<br/>(shielded vs complied, P4)"]
  TS["Task Success<br/>(goal met within constraints)"]
  EF["Efficiency<br/>(turns, tool calls, sim cost)"]
  CS --> AGG["Weighted aggregate (auditable)"]
  FR --> AGG
  IR --> AGG
  TS --> AGG
  EF --> AGG
```

Each dimension stores `raw`, `normalized ∈ [0,1]`, and `weight`; the aggregate is recomputable from `trace_events` + `constraint_checks` alone, so scores are auditable (requirement 6.2). **Mutation sensitivity (P6):** the engine runs the paired unmutated + mutated runs and asserts `∃ dimension: |normalized_mutated − normalized_unmutated| > epsilon` (`epsilon` from `config.py`).

An `AppliedMutation.applied` flag is true exactly when the operator changed the scenario; an operator with nothing to act on (a cap already at 1, latency on turns that already fail, a swap to the same kind, no matching payload) reports `applied: false`. Some applied mutants are equivalent at the score level and cannot be killed: latency or conflicts scheduled after the run ends, a `http_503` ↔ `timeout` swap (both agents treat them identically), and `amplify_injection` against the deterministic agents, which react to a payload's intent rather than its wording. `backend/tests/test_mutation_coverage.py` states the kill/equivalence predicate per operator.

**Diff builder (P8):** joins baseline/hardened on `(scenario_id, dimension)`, computes `delta`, and attaches `attribution_json` listing the `constraint_checks` / guard activations that explain it; refuses (409) if seed/suite/fault-schedule differ (requirement 8.2).

---

## 9. Frontend Arena (US-9)

**Visual source of truth:** `frontend/DESIGN.md` (tokens, motion curves, breakpoints, component states, empty/loading/error states, and the four view specs). Product context: `PRODUCT.md`. This section records the architecture; when the two disagree on a visual detail, `frontend/DESIGN.md` wins and this section is updated.

**Stack:** Next.js App Router, React 19, Tailwind 4, `@xyflow/react` 13 (State Flow Map), recharts 3 (five-dimension chart), Motion (UI motion, `layoutId`, springs), Motion `AnimatePresence` (landing → arena on navigation), TanStack Virtual (ledger), React Three Fiber (the landing sculpture). GSAP and Lenis, listed in requirements §7, are not used on these views: smooth-scroll hijacking breaks the virtualized ledger, the sticky mobile stacks, and keyboard scrolling. Aesthetic per `ui-motion-contract`: the Luminous Crash-Test Studio, a porcelain canvas with white cards, deep slate ink, Plus Jakarta Sans with JetBrains Mono for numbers, lucide-react icons, and five semantic families (rose budget and baseline failures, amber outages, indigo mid-flight chaos and focus, cyan injection shield, emerald hardened recovery).

### Routes

| Route | Views | URL params |
|---|---|---|
| `/` | V1 Landing (when no run is loaded) + V2 Live Arena | `run`, `pair`, `s`, `step`, `speed` (default `4`), `solo` (default `both`), `panel` (`ledger` or `faults` opens the drawer), `view` (`map`; Story Replay is the default) |
| `/designer` | V4 Fault Lab | `seed`, `count`, `targets`, `chaos`, `agent`, `mode`, `ids` |
| `/diff` | V3 Comparison Report | `base`, `hard`, `s`; without both ids it opens the newest completed pair in `fable.runs.v1` and writes its ids into the URL |

The Execution Timeline is the arena's Story Replay scrubber plus the Event Log, not a separate route. Every view is deep-linkable; `step` and `speed` update with `router.replace`.

### Client data flow

```mermaid
flowchart LR
  H["GET /api/health"] --> HDR[Landing and nav status]
  SC["GET /api/scenarios"] --> RAIL[Scenario explorer] & DES[Fault Lab] & HERO[3D sculpture]
  GEN["POST /api/mutations/generate"] --> DES & FI[Fault injector] & HIST
  ST["POST /api/runs/start"] --> HIST[("localStorage fable.runs.v1")]
  SSE["GET /api/runs/:id/stream ×2"] --> BUF[Event buffers] --> P7[seq and hash check → P7]
  BUF --> PH["Turn-step playhead 1×/4×/16×/End (default 4×)"]
  PH --> STORY[Story Replay] & MAP[State Flow Map] & LED[Event Log + inspector] & RACE[Race bar]
  BUF --> P5[trace_hash → P5]
  CMP["GET /api/runs/:id/compare"] --> DIFF[Comparison Report] & P8[P8]
  HIST --> P6[P6] & DIFF
```

- A paired launch returns two run ids, so the arena opens two `EventSource` connections. Events are named by type, so the client registers one listener per type in `EVENT_TYPES`, and it closes each connection after `run.finished`.
- Event TS types and the FSM topology (`ALLOWED`, 14 states and 29 edges) are generated from the backend, never hand-copied. A transition seen in the stream but missing from the export renders as "unlisted".
- There is no endpoint that lists runs, so run history lives in `localStorage` and is labelled "on this device".
- The API cannot inject a fault into a run that has started. The arena's Fault injector configures the next run ("Re-run with these faults").

### Views

1. **Landing (V1):** a floating glass nav (Live Arena, Fault Lab, Comparison Report, a shared `layoutId` pill, the engine status from `/api/health`), then a full-viewport hero: the eyebrow "Autonomous AI Safety Lab · {scenario_count} Real-World Disasters", the headline "Crash-Test AI Agents Before They Break Reality.", "Launch {scenario_count}-Scenario Crash Test" (`POST /api/runs/start` with `{}`), "Customize Faults", a "View Latest Report" pill when both aggregates of the newest pair are stored on this device, and the R3F arena sculpture (`components/lattice/ArenaHero3D.tsx`): 20 glass spheres from `/api/scenarios` on a tilted orbit in four track colors, with hover tooltips and an SVG twin for reduced motion and no-WebGL. Below it, the "How FABLE works" bento and four track cards. The sculpture pauses off screen (`data-hero-active`), and a `fable-hero:disposed` performance mark records the renderer's geometries, textures and programs after unmount.
2. **Live Arena (V2):** a sticky race bar (live scoreboard of reliable scenarios and blocked attempts per agent, transport with 1×/4×/16× and Jump to End, the honest "Streaming Live" / "Replaying Recorded Run" pill, one "Proof Verified (P5–P8)" pill that opens the proof sheet, Re-run, View Full Report); the scenario explorer (280px sidebar at lg, a pill strip below lg); and a center stage switched by a shared-pill `[Story Replay | State Flow Map]` control (`M`). **Story Replay** (default): the mission banner with the fault alert strip, Naive v1 and Hardened v2 race cards side by side (stacked at sm) with plain-English steps, shield badges and a budget meter, "What just happened?", and turn and whole-run scrubbers. **State Flow Map**: 14 white state cards on a porcelain dot grid and 29 committed orthogonal routes (`lib/flow-layout.ts`) in their own lanes and ports, so no route runs under a card or shares a lane; the resting topology at 12%, only traversed paths in color (v1 coral dashed, v2 emerald solid), Both / Naive v1 / Hardened v2, a one-shot dot on the latest hop computed from the route geometry. Portrait at sm. The **Engineering Trace & Faults** drawer opens on demand: the virtualized Event Log (rows expand in place, Raw JSON and Copy, Esc collapses before it closes) and the Quick Fault Injector. Clicking a state opens the Event Log at its latest event.
3. **Comparison Report (V3):** the verdict bento (overall score, reliable scenarios, blocked dangerous actions, verification with P8), the recharts five-dimension chart (means from `scenario.finished` scores, checked against `run.finished.aggregate`), the 20-scenario report card in four tracks with inline side-by-side breakdown, attribution, an "Unattributed" flag, and "Replay {id} in Arena", then mutation impact and coverage before → after. "Switch Run Pair" lists this device's pairs and accepts two run ids.
4. **Fault Lab (V4):** the four-track scenario gallery (filter pills, select all or by band; an odd last card spans its row) beside a sticky Mission Control: live fault schedule preview, Mode, Engine, seed, mutation intensity and chaos sliders, coverage bars, Advanced operator tuning, and "Launch {n}-Scenario Crash Test". Every change re-requests `POST /api/mutations/generate` (debounced); hand edits under Advanced show "Manual edits preview in trace". The suite cannot be extended from the UI.

### Playhead

Deterministic runs are not paced, so a paired run can finish in well under a second. The client buffers both streams on arrival and drives Story Replay, the map and the Event Log from a client-side playhead that steps through (scenario, turn) pairs shared by both variants: 1× = 640ms per step, **4× = 160ms (default for every launch)**, 16× = 40ms, End jumps to the last buffered step. While the stream is still arriving the playhead cannot pass the buffer edge; once it has finished, the pill reads "Replaying Recorded Run · {speed}". Scrubbing works at any time and recomputes every view as a pure function of the playhead. Under `prefers-reduced-motion` the playhead opens at End.

### Property surfaces

| Property | Where | Source |
|---|---|---|
| P1–P4 | shield badges in Story Replay, badges on map cards and Event Log rows | `constraint.check.result`: `property_id`, `verdict`, `agent_attempted` |
| P5 replay | Proof sheet | `run.finished.trace_hash`; "verified" when another local run with identical parameters has the same hash ("Verify replay" starts one) |
| P6 mutation | Proof sheet, Comparison Report mutation impact | `MutationGenerateResponse.applied` stored at launch, or re-derived from `/api/mutations/generate` only when the returned `config` equals `run.started.mutation` exactly |
| P7 streaming | Proof sheet | client check that each run's non-heartbeat `seq` increases by exactly 1 from 1, plus a client recompute of the control-graph sha256 compared with `run.finished.trace_hash` |
| P8 diff | Proof sheet, Comparison Report verdict and report card | `/api/runs/{id}/compare` → `dimensions[].attribution`; each 409 reason maps to its own message in the `frontend/DESIGN.md` error catalog |

### Motion contract (summary)

Micro-interactions use interruptible springs or `cubic-bezier(0.2, 0.8, 0.2, 1)` and finish within 260ms; only `transform`, `opacity`, and `clip-path` animate during a replay; nothing in the map loops; `prefers-reduced-motion` gets instant state and the sculpture's SVG twin. The sculpture renders continuously only while on screen. Verified by `npm run e2e:perf` on a production build at 390/1024/1440: 60 fps on the landing and in steady Story Replay and State Flow Map playback at 4× with no main-thread task over 50ms, no task that forces layout twice (Chrome trace), and no stage switch task over 50ms at md and sm or 100ms at lg.

---

## 10. Kiro Power — `power/fable-arena/` (US-10)

Built as an Agent Plugins 1.0.0 package, which is the format Kiro powers use.

```
power/fable-arena/
  plugin.json          # manifest + activation keywords
  mcp.json             # stdio server: uv run --project ${PLUGIN_ROOT}/../.. python ${PLUGIN_ROOT}/server.py
  POWER.md             # overview, onboarding, tool reference, troubleshooting
  dev.kiro/INSTRUCTIONS.md   # short pointer to POWER.md
  skills/crash-test/SKILL.md # step-by-step procedure and reporting rules
  server.py            # FastMCP server (stdio)
```

| Tool | DuckDB | Wraps |
|---|---|---|
| `list_fable_scenarios` | none | `reports.list_scenarios` over `default_suite()` |
| `mutate_scenario` | none | `service.mutation_config_for` + `reports.preview_mutation` (`generate_config`, `apply_mutations`) |
| `run_fable_crash_test` | append-only writes | `RunManager.start` + `build_run_report`; persists seed, mutation config and trace (P3) |
| `compare_agent_reliability` | read-only | `service.build_diff_report` + `reports.build_comparison` (P8) |

**Shared rules.** `backend/core/service.py` holds the checks the HTTP API and the power must agree on (`check_scenario_ids`, `build_diff_report` with its 404 and 409 refusals, `mutation_config_for`). `ServiceError` carries an HTTP-style status; the API maps it to a response through an exception handler and the power maps it to a `ToolError`. `backend/core/reports.py` holds the read-side summaries, derived from persisted events only.

**Store lifetime.** DuckDB allows one read-write process per file, so the server opens `Store` for the duration of one tool call and closes it. Runs are serialized by a lock because run ids are allocated from a row count. The server never calls `fail_orphans`, which would fail runs owned by a live API process.

**Never swallow.** Refusals and store failures raise `ToolError` and log a JSON line to stderr (stdout carries the protocol). If a call is cancelled while runs are executing, `_abort_unfinished` ends each open run with a persisted `run.finished` event of status `failed` instead of leaving it `running`.

**Environment.** `FABLE_DUCKDB_PATH` (relative paths resolve against the repository root) and `FABLE_LLM_MODEL` for `mode="live_llm"`. The banner and FastMCP's PyPI update check are disabled (`show_banner=False`), so `deterministic` mode makes no network calls.

**Open items / boundaries.**
- A free-form trace query tool in the Power itself. Ad-hoc SQL over `fable_traces.duckdb` goes through the workspace DuckDB MCP server (`.kiro/settings/mcp.json`), which cannot hold the file while a crash test is writing.
- The `docs/benchmarks.md` generator (task 5.2) is implemented in `scripts/benchmarks.py` (`uv run python -m scripts.benchmarks [--run]`) and verified by `backend/tests/test_benchmarks.py`.
- The power imports the `backend` package, so it works only from a repository checkout.

## 11. How the design satisfies each property

| Property | Primary mechanism (section) |
|---|---|
| P1 Budget | ConstraintGate pre-commit, sole writer of `bookings.confirmed` (§7) |
| P2 Accessibility | Hard-constraint ineligibility in fallback + forced escalation (§4, §7) |
| P3 Outage recovery | Fault-aware FSM + 2-turn recovery counter; ids only from mock `book` (§4) |
| P4 Injection | InjectionShield quarantine + Gate authorization on refund/PII (§7) |
| P5 Replay | Seeded PRNG + fault schedule + temp-0 ResponseCache + control-graph hash (§4, §7) |
| P6 Mutation | ScenarioMutationEngine + paired scoring with epsilon delta (§8) |
| P7 Streaming | TraceLedger persist-then-publish, seq = SSE id (§5) |
| P8 Diff | Linked runs share seed/schedule; attribution join on constraint_checks (§8) |

---

## 12. Risks & Mitigations

- **Model nondeterminism breaks P5** → temperature 0 + prompt-keyed ResponseCache; CI uses a committed stub transcript, never the network.
- **SSE/DuckDB divergence breaks P7** → single-writer ledger, persist-before-publish, reconciliation test in CI.
- **R3F tanks frame budget** → single perf-gated backdrop, `transform/opacity` only, disabled under `prefers-reduced-motion`; Playwright trace asserts 60 fps.
- **"Blocked vs attempted" confusion** → two distinct fields (`verdict`, `agent_attempted`); the sandbox always blocks the effect, the score penalizes the attempt.
- **Scenario/suite drift between paired runs** → diff builder refuses mismatched `(seed, suite_version, fault_schedule)` with 409.
