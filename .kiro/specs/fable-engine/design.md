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
  subgraph Client["Arena Frontend — Next.js 15 / React 19"]
    SD[Scenario Designer]
    FM["Live Failure Map — @xyflow/react"]
    TL[Execution Timeline]
    AD[Agent Diff]
    R3F[Restrained R3F backdrop]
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

  SD -->|POST /runs| REST
  AD -->|POST /diffs| REST
  FM -->|EventSource| SSE
  TL -->|GET trace/replay| REST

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

  Op->>API: POST /runs {suite, seed?, variant?, mutation_config}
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

Next.js App Router + React 19 + Tailwind 4. Aesthetic per `ui-motion-contract`: obsidian/slate surfaces, hairline borders, tabular monospace numerals, amber/crimson fault accents, emerald recovery — **no purple AI gradients, no floating blobs**.

```mermaid
graph TB
  subgraph App["app/ (App Router)"]
    L[layout.tsx — theme, Lenis]
    P1v["/designer — Scenario Designer"]
    P2v["/map — Live Failure Map"]
    P3v["/timeline — Execution Timeline"]
    P4v["/diff — Agent Diff"]
  end
  subgraph Lib
    HK[useRunStream — typed EventSource hook]
    TY[event types gen'd from Pydantic schemas]
    STORE[run store]
  end
  subgraph Viz
    XY["@xyflow/react node graph"]
    MO["Motion — springs, layoutId, ViewTransition"]
    GS[GSAP + Lenis scroll]
    R3[restrained R3F backdrop]
  end
  P1v --> STORE
  P2v --> HK --> STORE
  P2v --> XY
  P3v --> MO
  P4v --> STORE
  HK --> TY
  P2v --> R3
  L --> GS
```

**Views:**
1. **Scenario Designer** — suite picker, seed, budget, constraints, mutation config → `POST /runs`.
2. **Live Failure Map** — `@xyflow/react`; FSM states are nodes, transitions animate as SSE events land; fault nodes pulse amber/crimson, recovery edges emerald. One restrained R3F backdrop, perf-gated.
3. **Execution Timeline** — per-scenario turn ledger with tabular numerals; a scenario card expands into the full timeline via `<ViewTransition>` / Motion `layoutId` (shared element).
4. **Agent Diff** — baseline vs hardened, per-dimension deltas with attribution ("diff theater").

**Motion contract:** micro-interactions use interruptible springs or `cubic-bezier(0.2,0.8,0.2,1)` under 260 ms; animate only `transform`/`opacity`/`clip-path`; honor `prefers-reduced-motion`; 60 fps at 390/1024/1440 px. Event TS types are generated from the Pydantic union so UI and backend never drift.

---

## 10. Kiro Power — `power/fable-arena/` (US-10)

```
power/fable-arena/
  overview.md          # what the power does, when to use it
  guides/
    run-suite.md       # launch a 20-scenario run (baseline+hardened)
    query-traces.md    # DuckDB query recipes over fable_traces.duckdb
    diff-runs.md       # produce a baseline-vs-hardened diff report
  tools/
    run_suite          # wraps orchestrator: start run, return run_id + score
    query_traces       # parameterized DuckDB read
    diff_runs          # wraps diff builder -> markdown report
```

The power wraps the backend's orchestrator/replay/diff so Kiro can launch a crash test, read traces straight from DuckDB, and emit a diff report. **Benchmark integrity:** `query_traces` is the only sanctioned source for numbers in README/Devpost (requirement 10.2) — a `docs/benchmarks.md` generator runs the canonical queries and writes results verbatim.

---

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
