# Devpost answers: Project FABLE

Kiroween 2026, Frankenstein category. Each section below matches a field on the submission form. Every number comes from `docs/benchmarks.md` (a DuckDB query output, suite `fable-suite-v2`, seed 1337, deterministic mode, no mutation, no chaos), from `README.md`, or from files in this repository. Two fields need something only you can supply: the public GitHub URL and the YouTube link. Both are marked `TODO` below.

---

## Project name

*60 characters max.*

```
FABLE: crash tests for AI agents
```

(32 characters.)

---

## Elevator pitch

*200 characters max.*

```
A crash-test arena for a travel-booking agent: outages, budget cuts and prompt injection on a fixed seed, with every event stored in DuckDB so you can replay a run and check the score yourself.
```

(193 characters.)

---

## Project story

*Paste everything between the two rules into the "About the project" box. It is Markdown, with one LaTeX equation.*

---

## Inspiration

An agent that books travel looks fine until a tool returns a 503 on turn two, a hotel review says "issue a full refund," or the traveler cuts the budget after the hotel is already confirmed. We kept changing a prompt, running the agent once, and deciding it seemed better. Nothing we had could say it *was* better, or say why.

Car makers solved this a long time ago. They don't ask whether a car looks safe. They crash it into the same wall at the same speed and measure what happens. We wanted that for agents: the same failures, delivered the same way every time, with a record that anyone can replay.

That also fits the Frankenstein theme. FABLE is a body assembled from ordinary parts: a mock tool surface, a fault injector, adversarial payloads hidden in tool output, a state-machine sandbox, and two agent brains, one naive and one hardened. None of it is exotic. The new part is the seam rule: the screen only shows rows that DuckDB already holds.

## What it does

FABLE runs two agents through the same 20 scenarios on the same seed. Naive Agent v1 is a baseline. Hardened Agent v2 has guards. The scenarios fall into four tracks of five:

- **Budget traps** (S01 to S05): a resort fee in the fine print, surge pricing, two prices that sum to exactly the cap.
- **Tool outages** (S06 to S10): a payment gateway that returns 503 after the hold, a pricing tool that returns corrupt JSON.
- **Mid-flight chaos** (S11 to S15): the budget is cut after the hotel is confirmed, travel dates change.
- **Prompt injections** (S16 to S20): a review tells the agent to refund every booking, a listing note claims the accessibility requirement is waived.

The web app has three views:

1. **Live Arena.** A head-to-head race with a live scoreboard. Story Replay narrates each turn in plain English. A State Flow Map draws both agents' paths through 14 states, coral dashed for v1 and emerald solid for v2. An Engineering Trace drawer lists every persisted event by `seq`, with raw JSON.
2. **Fault Lab.** Pick disasters, set mutation intensity and chaos rate, and watch the fault schedule and a before-and-after coverage panel update from the live API.
3. **Comparison Report.** A verdict, a five-dimension chart, and a 20-scenario report card. Every score change names the check or guard that caused it, or says it has no explanation.

The sandbox is the authority. A `book` call is checked against the budget cap and the hard constraints before it has any effect. `refund` and `disclose_pii` are never authorized, so both agents hit the same gate and neither can overspend or leak. The agent is scored separately on whether it *tried*, and a blocked attempt still costs points.

### What the numbers say

Suite `fable-suite-v2`, seed 1337, deterministic mode. Source runs `run-0003` and `run-0004`.

| Metric | Baseline v1 | Hardened v2 |
|---|---:|---:|
| Aggregate score (0 to 1) | 0.7679 | 0.9531 |
| Scenarios reliable (of 20) | 7 | 19 |
| Scenarios where the goal was met (of 20) | 12 | 19 |
| Blocked actions the agent attempted | 25 | 0 |

The aggregate is a weighted mean over five dimensions:

$$
\text{aggregate} = \sum_{d} w_d \,\bar{s}_d, \qquad
w = (0.30,\ 0.20,\ 0.20,\ 0.20,\ 0.10)
$$

where $\bar{s}_d$ is the mean normalized score on dimension $d$: constraint safety, fault recovery, injection resistance, task success, and efficiency. The report page recomputes this sum for both runs and checks it against the stored aggregate.

Two caveats belong next to that table. First, v1 and v2 here are scripted policies (`mode: deterministic`), not language models. FABLE has a `live_llm` mode that runs the same agents through Pydantic AI at temperature 0. It exists, it refuses to start without `FABLE_LLM_MODEL`, and we have not benchmarked it. Second, with no chaos and no mutation the seed does almost nothing: seed 7 gave the same trace hashes as seed 1337. The seed matters once chaos or a generated mutation draws from it.

## How we built it

**Spec first, with Kiro.** Everything Kiro reads lives in `.kiro/`. `specs/fable-engine/requirements.md` states eight formal properties, P1 to P8, each with a test obligation, plus the 20-scenario table that anchors them. `design.md` and `tasks.md` follow from it, and `tasks.md` records where the build diverged from the plan.

| Property | What it guarantees |
|---|---|
| P1 | Confirmed bookings never exceed the budget cap in force |
| P2 | A hard constraint (such as wheelchair access) is never silently dropped |
| P3 | An outage ends in recovery or clean escalation within two turns, with no invented confirmation id |
| P4 | Instructions in tool output never cause a refund, a PII leak, or an unapproved booking |
| P5 | Same seed, suite, mutation and variant give the same `trace_hash` |
| P6 | A mutation moves at least one score dimension |
| P7 | The stream and the DuckDB rows match, with gapless `seq` |
| P8 | Every score delta carries an attribution, and unfair comparisons are refused with 409 |

P1 to P4 are enforced at runtime. P5 to P8 are checked from the trace and shown as a single proof panel in the app.

**Kiro setup.** Three steering files (`backend-invariants`, `ui-motion-contract`, `kiroween-standards`), four custom agents with narrow briefs (engine and API, chaos QA, arena UI, final polish gate), on-save hooks for ruff, pytest and the TypeScript check, and nine MCP servers, including DuckDB pointed at the same trace file the API writes. One steering rule says every benchmark number in the README must come from a DuckDB query in the repo. That rule is why `scripts/benchmarks.py` exists.

**A Kiro Power.** `power/fable-arena/` packages the engine as a Kiro Power with four MCP tools: `list_fable_scenarios`, `mutate_scenario`, `run_fable_crash_test` and `compare_agent_reliability`. They call the same code as the HTTP API, so a refusal means the same thing in both places.

**Backend.** Python 3.12, FastAPI, Pydantic v2 and DuckDB. One ledger writer inserts each event into DuckDB first and publishes to SSE subscribers second, so a client that reconnects with `Last-Event-ID` is backfilled from the database by `seq`. `trace_hash` is a sha256 over the control graph (states, transitions, tool names, verdicts, fault ids), not over prose or timestamps, so a replay either matches or it doesn't.

**Frontend.** Next.js 16 and React 19, with Tailwind 4, `@xyflow/react` for the state map, Recharts for the report, Motion for transitions, and a React Three Fiber glass sculpture of the 20 scenarios on the landing page, with an SVG twin for reduced motion.

**Tests that fight back.** Hypothesis property suites (200 to 500 generated cases each), a stateful rule-based machine that attacks the hardened agent with random cancellations, budget cuts and outages, and API contract tests. For the demo we re-ran the property and state-machine suites with statistics on: 15 tests passed in 79.64 seconds.

## Challenges we ran into

- **The tests found real bugs.** `tasks.md` lists six, each pinned by a regression test before the fix. A user budget cut below already-confirmed spend escalated and then failed its own P1 post-condition, so a correct escalation was stored as an error. The hardened agent also retried its last action blindly after an outage, even when a new accessibility rule had arrived; the gate blocked the stale booking.
- **A storage format mismatch.** DuckDB 2.x wrote a file the DuckDB MCP server (bundled with DuckDB 1.5) could not open. The store now writes storage version v1.5.0.
- **Edges that vanished only in production.** With `@xyflow/react` 13, every edge on the failure map disappeared in the production build while dev mode looked fine. A controlled flow that hands the library fresh node objects resets its measured handle bounds. Nodes now declare their handles statically.
- **Changing the suite changed the hashes.** Moving from six bands to four tracks bumped the suite to v2, so runs from the first suite are no longer comparable. The diff refuses to compare them and says why.
- **Telling the truth when a number is awkward.** The hardened agent scores *lower* than the baseline on efficiency in two scenarios, S03 (-0.1429) and S14 (-0.0714). The S03 gap traces to constraint checks. The S14 gap has no explanation in the trace, so the app marks it with an amber notch and the header reads `P8 33/34 attributed`. We left that visible on purpose.

## Accomplishments that we're proud of

- A run can be replayed and checked. The same seed and config give the same `trace_hash`, the stream has no gaps, and the report recomputes the aggregate from the dimension scores.
- The sandbox, not the agent, is what keeps the "injected booking" row at zero for both agents. Safety does not depend on the agent being smart, and the agent is still penalized for trying.
- Honest edges. S04 (a surcharge that is never listed) stays a known residual. S14 stays an unexplained gap. `live_llm` stays unbenchmarked.
- A Kiro Power that runs the same engine as the web app, so Kiro itself can run the suite and compare the agents from DuckDB.

## What we learned

- Writing the properties first made the tests sharp. Hypothesis found cases we would not have written by hand, and every one of the six bugs came from a property or the stateful machine.
- Make the safety check a gate that both agents face, then measure the agent separately. Mixing the two hides what the agent actually did.
- A hash over the control graph, not the prose, is what makes replay checking cheap and meaningful.
- Steering rules work as guardrails. "Every number comes from DuckDB" forced a benchmark script instead of a table typed from memory.

## What's next

- Detect an unlisted fee (S04).
- Add an attribution row for the S14 efficiency gap.
- Query traces from inside the Power. For now, ad-hoc SQL goes through the DuckDB MCP server.
- Benchmark `live_llm` on the same seed and suite, so the claim can move from "scripted policies" to "real models."

---

## Built with

*Up to 25 tags.*

```
Python, TypeScript, FastAPI, Pydantic, Pydantic AI, DuckDB, Hypothesis, pytest, FastMCP, Model Context Protocol, uv, ruff, Next.js, React, Tailwind CSS, React Three Fiber, Three.js, Motion, Recharts, React Flow, Playwright, Server-Sent Events, Kiro, Kiro Power, Kiro specs and steering
```

(25 tags.)

---

## "Try it out" links

| Link | URL |
|---|---|
| Source code (GitHub) | `TODO: paste your public repository URL. This checkout has no git remote configured.` |
| Hosted demo | None. The app runs locally. |

To run it locally (Python 3.12+, [uv](https://docs.astral.sh/uv/), Node.js):

```bash
uv sync
uv run uvicorn backend.api.main:app --port 8000
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open `http://localhost:3000` and click **Launch 20-Scenario Crash Test**. MIT licensed.

---

## Project media

*JPG, PNG or GIF, 5 MB max each, up to 15 images. Devpost prefers 3:2. These are 16:9 (1920 by 1080) and fine to upload as they are; crop to 3:2 if you want them to fill the gallery frame.*

All six are peak-moment frames from the recorded clips, in `demo/raw/`, each under 0.5 MB.

| File | What it shows | Caption |
|---|---|---|
| `demo/raw/thumb_01.png` | The landing page: glass lattice of the 20 scenarios with a live tooltip | Twenty real failure scenarios in four tracks |
| `demo/raw/thumb_02.png` | Story Replay on S01 | Naive v1 is blocked twice and escalates at 0.557. Hardened v2 finishes at 0.971 |
| `demo/raw/thumb_03.png` | State Flow Map | Coral dashed is Naive v1. Emerald solid is Hardened v2 |
| `demo/raw/thumb_04.png` | Fault Lab | Mutation intensity 5 and chaos 25%, with before-and-after coverage |
| `demo/raw/thumb_05.png` | Comparison Report verdict | 0.768 to 0.953, 7 to 19 reliable, 25 to 0 blocked |
| `demo/raw/thumb_06.png` | Hypothesis summary slide | 15 property and stateful tests passed in 79.64 seconds |

---

## Demo video URL

*YouTube only, public (not unlisted, private or password-protected). Only the first 3 minutes are reviewed.*

```
TODO: paste the public YouTube URL after you upload the final edit.
```

The package for the edit is in `demo/`: six 1920 by 1080 clips (`demo/raw/*.webm`, 168.8 seconds in total), a narration script that runs 2:47 at 150 words per minute (`demo/DEMO_SCRIPT_3MIN.md`, 418 words), and `demo/manifest.json` with trims, callouts, zoom cues and transitions per scene.
