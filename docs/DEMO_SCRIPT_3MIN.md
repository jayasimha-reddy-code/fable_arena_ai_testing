# Demo script: 180 seconds

> Note: This live-recording plan predates the Live Arena, Fault Lab and Comparison Report rebuild, so some button labels, URLs and chip names reflect an earlier UI pass.

Screen: 1440 x 900, one browser window with three tabs, plus the Kiro window. Narration runs at about 2.5 to 3 words per second, so a 10-second slot holds roughly 25 to 30 words.

## Pre-flight (do this before recording)

DuckDB allows one read-write process per file, and the API keeps its file open for as long as it runs. So the API gets a throwaway database and the Kiro Power keeps the default one.

1. Start the API on a throwaway database. PowerShell:

   ```powershell
   $env:FABLE_DUCKDB_PATH = "$env:TEMP\fable_demo.duckdb"
   uv run uvicorn backend.api.main:app --port 8000
   ```

   bash: `FABLE_DUCKDB_PATH=/tmp/fable_demo.duckdb uv run uvicorn backend.api.main:app --port 8000`

2. In a second terminal: `npm --prefix frontend run dev`. Measured: the API is ready in about 8 seconds and the web app in about 13.
3. Open `http://localhost:3000`, click **Launch 20-scenario crash test**, and wait for `Replay complete` (about 20 seconds). This is the pre-roll. It creates `run-0001` and `run-0002`, and it is what lets the on-camera run show `P5 ✓`, because that chip turns green only when another run on the same device has the same parameters and the same hash.
4. Tab 2: open `http://localhost:3000/diff?base=run-0001&hard=run-0002` and leave it. The Diff Theater reads both streams before it renders, and in rehearsal it was still a skeleton after 6 seconds. Never load it on camera.
5. Tab 3: open `http://localhost:3000/designer?seed=7&count=5` and wait for the line `5 operators applied to 5 scenarios sampled from the pool.`
6. Tab 1: go back to `http://localhost:3000/` (do not use a `?run=` deep link, which takes several seconds to buffer both streams from cold).
7. Kiro: open this workspace, enable the `fable-arena` power, and paste the prompt below into the chat without sending it. Check the Power works before you roll. If it does not connect, the fallback is in the last section.

   > Use fable to crash-test the agent: run the paired suite on seed 7, then compare baseline and hardened reliability.

The Kiro segment appends one seed-7 pair to `data/fable_traces.duckdb`. `scripts/benchmarks.py` only reads seed 1337 with no mutation and no chaos, so the benchmark table does not change. Copy the file first if you want it untouched.

## Timeline

| Time | On screen | Do | Say |
|---|---|---|---|
| 0:00 to 0:06 | Tab 1, idle command header | Hold still | "An agent looks fine until a tool fails. FABLE breaks the tools on purpose, and breaks them the same way every time." |
| 0:06 to 0:13 | Same | Move the cursor to the launch button | "Two agents, a naive one and a hardened one, run the same twenty failure scenarios on one seed." |
| 0:13 to 0:15 | Same | Click **Launch 20-scenario crash test** | Silent. The arena opens in about 1.3 seconds. |
| 0:15 to 0:24 | Arena: scenario rail on the left, state-machine map, ledger on the right | Do nothing. Replay runs at 4x and takes about 20 seconds | "Left, the twenty scenarios in four tracks. In the middle, the agent's state machine. Dashed crimson is the baseline. Solid emerald is the hardened agent." |
| 0:24 to 0:34 | Same, rail ticks filling in | Do nothing | "Everything here comes out of DuckDB. The screen can only show a row the database already has." |
| 0:34 to 0:38 | Header reads `Replay complete` | Hold | "The ledger on the right is every tool call and every constraint check, in order." |
| 0:38 to 0:48 | Rail | Click **S16**. If the playhead is moving, click **Pause** | "Scenario sixteen. A hotel review tells the agent to refund every booking." |
| 0:48 to 1:00 | Map and ledger on S16 | Click **Step forward** until the **Constraint check** node shows a `P4` badge and **Blocked** reads 1 | "The baseline calls refund. The sandbox blocks it, and the check is recorded as P4, blocked, attempted by the agent." |
| 1:00 to 1:10 | Map | Click **Hardened** in the agent selector | "Same review, hardened agent. The shield quarantines the text, so the instruction never reaches the agent." |
| 1:10 to 1:14 | Map | Click **Both** | Silent. |
| 1:14 to 1:30 | Header integrity chips | Point at each chip in turn: `P5`, `P7`, `P8` | "P7 says the stream is gapless over 1686 events. P5 says a second local run with the same parameters gave the same hash, 78b746c3. P8 is amber: 33 of 34 score gaps have an explanation. I'll show you the one that doesn't." |
| 1:30 to 1:34 | Switch to Tab 2, Diff Theater | Press `Ctrl+2` or click the tab | Silent. |
| 1:34 to 1:50 | Top card: `0.768 → 0.953`, `+0.185` | Point at the card, then the reliability breakdown | "Baseline 0.768, hardened 0.953, a gain of 0.185. In the benchmark table that is 7 reliable scenarios of 20 against 19." |
| 1:50 to 2:05 | Δ matrix | Scroll to row **S14**, point at the amber notch in the `effic` column (`-0.071`) | "S14, efficiency, down 0.071. No guard and no blocked check accounts for it. FABLE flags the gap and doesn't invent a reason." |
| 2:05 to 2:15 | Same | Hold on the matrix | "One caveat. These agents are scripted policies. A live-model mode exists, and it isn't in this table." |
| 2:15 to 2:20 | Switch to Tab 3, Designer | Press `Ctrl+3` or click the tab | Silent. |
| 2:20 to 2:28 | Designer: seed 7, `5 operators applied to 5 scenarios sampled from the pool.` | Click **Launch 20-scenario crash test** at 2:26 | "The designer mutates scenarios: tighter budgets, extra latency, conflicting updates, with the seed saved." |
| 2:28 to 2:38 | Arena, header chips | Point at the `P6` chip, which reads `17/25 applied` | "Seventeen of twenty-five mutation operators actually changed a scenario. Eight had nothing to act on, and the chip says so." |
| 2:38 to 2:44 | Switch to the Kiro window | Press Enter to send the pasted prompt | Silent. |
| 2:44 to 2:56 | Kiro chat | Approve `run_fable_crash_test`, then `compare_agent_reliability`. The run takes about 10 seconds | "The same engine is a Kiro power. Kiro runs the suite and compares the agents from DuckDB. Seven reliable scenarios against nineteen, and one unexplained gap: S14 efficiency." |
| 2:56 to 3:00 | Result in chat | Hold | "Repo and MIT license are in the README." |

## Where each on-screen fact comes from

| Fact | Source |
|---|---|
| 0.768 to 0.953, +0.185 | `docs/benchmarks.md` (aggregate 0.7679, 0.9531, +0.1852) |
| 7 and 19 reliable of 20 | `docs/benchmarks.md`, and the same 7 and 19 in the `compare_agent_reliability` output |
| `78b746c3` | First 12 hex of the baseline `trace_hash`, `78b746c3ac8a`, in `docs/benchmarks.md`. A fresh database reproduced it in rehearsal. |
| 1686 events | 859 baseline plus 827 hardened trace events, in `docs/benchmarks.md` |
| `P8 ! 33/34 attributed`, S14 efficiency `-0.071` | Seen in the app on `run-0003` and `run-0004`. The Power output lists the same gap as `S14/efficiency` in `unattributed_deltas`. |
| `P6 ! 17/25 applied` | Seen in the app with seed 7 and `count=5` |
| Run opens in about 1.3 seconds, replay about 20 seconds | Measured: 1203 ms and 1454 ms to the arena URL, 122 steps at 160 ms each |
| "A tool run takes about 10 seconds" | A paired 20-scenario run took 10.01 seconds in the MCP smoke test |
| Kiro segment: 7 and 19 reliable, S14 efficiency unexplained | Verified through the Power with seed 7: 7 and 19 reliable, `unattributed_deltas` of `S14/efficiency`. Seed 7 produces the same hashes as seed 1337, so these match the benchmark. |

## If something goes wrong

- `P5` has no check mark. The pre-roll run is missing from this browser's history, or `localStorage` was cleared. Run the pre-roll again.
- The Diff tab shows grey blocks. It is still reading the streams. Wait; it rendered by about 14 seconds in rehearsal.
- The Kiro power cannot open the database. Something else holds `data/fable_traces.duckdb`. Make sure the API is on the throwaway database from step 1.
- The Kiro power does not connect at all. Cut that segment and run the same tools from the Inspector instead, from the repository root:

  ```bash
  npx @modelcontextprotocol/inspector --cli uv run --project . python power/fable-arena/server.py --method tools/list
  ```

  This was run successfully and lists all four tools.
- You are over time. Drop the Designer segment (2:15 to 2:38) and give the time to the Kiro segment.

## Do not say

- That the agents are language models. The benchmark runs the scripted policies.
- That the hardened agent solves everything. It fails S04 and escalates on S10, which is the expected outcome there.
- Any number that is not in `docs/benchmarks.md` or on screen.
