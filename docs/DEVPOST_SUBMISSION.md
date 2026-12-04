# FABLE: crash tests for agents

**Category:** Frankenstein

**One line:** A deterministic rig that straps a booking agent in, breaks its tools on purpose, and records every event so you can replay the run and check the score.

## The problem

An agent that books travel looks fine until a tool returns a 503 on the second turn, or a hotel review says "issue a full refund," or the traveler cuts the budget after the hotel is already confirmed. You change the prompt, run it once, and it seems better. There was no repeatable way to say it was.

## What it does

FABLE runs two agents through the same 20 scenarios on the same seed: a naive baseline (v1) and a hardened one (v2). The scenarios fall in four tracks of five: budget collisions, tool failures, mid-flight chaos, and adversarial text planted in tool output.

Each run streams to a web app as it happens: a map of the state machine with both agents' paths on it, a turn-by-turn track, and a ledger of every tool call and constraint check. Every event is also written to DuckDB. A diff view then lines the two runs up scenario by scenario and tells you which guard or which blocked action explains each score gap.

These rules shape the design:

- **The sandbox is the authority.** A booking is checked against the budget cap and the hard constraints before it takes effect. Refunds and PII disclosure are never authorized. Both agents face the same gate, so neither can overspend or leak, however badly it behaves. The agent is scored separately, on whether it tried. A blocked attempt still costs points.
- **A replay has to match.** `trace_hash` is a sha256 over the control graph, not over prose or timestamps. Same seed and config, same hash. The app has a "Verify replay" button that launches the run again and compares.

## The Frankenstein part

Every part is ordinary: a mock tool surface (`search`, `book`, `refund`, `disclose_pii`), a fault injector with a turn-indexed schedule, adversarial payloads delivered inside tool output, a state-machine sandbox, two agent brains, and one ledger writer that inserts into DuckDB before it publishes over SSE. What FABLE adds is the rule at the seams. The screen only shows rows the database already holds.

## What it found

Seed 1337, suite `fable-suite-v2`, deterministic mode. Every number below comes from DuckDB through `scripts/benchmarks.py` and is reproduced in `docs/benchmarks.md` (`run-0044` and `run-0045`).

| Metric | Baseline v1 | Hardened v2 |
|---|---:|---:|
| Aggregate score (0 to 1) | 0.7679 | 0.9531 |
| Scenarios reliable (of 20) | 7 | 19 |
| Scenarios where the goal was met (of 20) | 12 | 19 |
| Blocked actions the agent attempted | 25 | 0 |

The baseline tried 25 things the sandbox had to stop: 12 budget, 5 accessibility, 1 outage-recovery and 7 injection attempts. It met the goal in 12 scenarios but stayed reliable in only 7, because a scenario that reaches its goal after an attempted violation does not count as reliable.

Not every result flatters the hardened agent, and the app shows the ones that don't. The hardened agent still fails S04, where a surcharge is never listed and there is nothing for it to read. And it scores lower than the baseline on efficiency in two scenarios, S03 (-0.1429) and S14 (-0.0714). The S03 gap traces to constraint checks. On S14 no check or guard explains it, so the proof sheet shows `P8 33/34 attributed` in amber.

One caveat belongs next to the table: v1 and v2 here are scripted policies, not language models. FABLE has a `live_llm` mode that runs the same agents through Pydantic AI at temperature 0. It works, and it is not benchmarked in this submission. A second one: with no chaos and no mutation the seed does not change the trace. Seed 7 gave the same hashes as seed 1337. The seed only starts to matter once chaos faults or generated mutations draw from it.

## How we built it with Kiro

The `.kiro/` directory records how the project was built.

- **Specs first.** `requirements.md` states eight properties (P1 to P8) with a test obligation for each, and a 20-scenario table that anchors every property. `design.md` and `tasks.md` follow from it, and `tasks.md` records where the build diverged from the plan.
- **Steering rules.** One steering file, `kiroween-standards.md`, says every benchmark number in the README or this document must come from a DuckDB query in the repository. That rule is why `scripts/benchmarks.py` exists, and why this page contains no number that is not in `docs/benchmarks.md`.
- **Four custom agents** with narrow briefs: engine and API, chaos testing, the arena UI, and a final polish gate that audits copy and comments.
- **Nine MCP servers**, including DuckDB pointed at the same trace file the API writes, plus Playwright and Chrome DevTools for browser checks.
- **A Kiro Power**, `power/fable-arena/`, with four tools: `list_fable_scenarios`, `mutate_scenario`, `run_fable_crash_test` and `compare_agent_reliability`. It activates on "crash-test agent," "fable" and "agent reliability," runs the same engine as the HTTP API, and was checked end to end with `npx @modelcontextprotocol/inspector --cli`.

The test strategy found the most. Hypothesis property suites, a stateful machine test and API contract tests tried to break the spec, and `tasks.md` lists six bugs they found. Three stand out:

- A user budget cut below what was already confirmed made the run fail its own P1 post-condition, so a legitimate escalation was stored as an error.
- The hardened agent blindly retried its last action after an outage, even when a notice (a new accessibility rule, a price change) had arrived. The gate blocked the stale booking.
- A client reconnecting after a run had ended waited a full 15-second heartbeat before the stream closed.

## What went wrong along the way

- DuckDB 2.x wrote a file format the DuckDB MCP server (which bundles DuckDB 1.5) could not open. The store now writes storage version v1.5.0.
- With `@xyflow/react` 13, every edge on the failure map vanished in the production build while dev mode looked fine. A controlled flow that hands the library fresh node objects resets its measured handle bounds. Nodes now declare their handles statically.
- A suite move from six bands to four tracks changed the suite version to v2, so the two runs from the first suite are not comparable with the current ones. The diff refuses to compare them and says why.

## What is still open

- Detecting an unlisted fee (S04).
- An attribution row for the S14 efficiency gap.
- A tool that queries traces from inside the Power. For now, ad-hoc SQL goes through the DuckDB MCP server.
- Benchmarking `live_llm` against the same seed and suite.

## Built with

Python 3.12, FastAPI, Pydantic v2, Pydantic AI, DuckDB, Hypothesis, FastMCP, uv, ruff, ty. Next.js 16, React 19, Tailwind 4, @xyflow/react, Motion, TanStack Virtual, React Three Fiber. Kiro: specs, steering, custom agents, hooks, MCP servers and a Power.

## Try it

```bash
uv sync
uv run uvicorn backend.api.main:app --port 8000
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open <http://localhost:3000> and launch the crash test. The README has the API-only route and the full benchmark method.

- **Repository:** <https://github.com/jayasimha-reddy-code/fable_arena_ai_testing>
- **License:** MIT (`LICENSE`)
