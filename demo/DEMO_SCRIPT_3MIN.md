# Project FABLE: 3-minute demo script

Kiroween 2026, Frankenstein category. Voiceover for the six clips in `demo/raw/`. Spoken runtime at 150 words per minute is in the table below, and it stays under the 3:00 cap.

Rules this script follows:

- Every number comes from `README.md`, `docs/benchmarks.md`, `.kiro/specs/fable-engine/`, `power/fable-arena/`, or a live response from `http://localhost:8000`. The last section of this file maps each claim to its source.
- The demo runs in `deterministic` policy mode. Naive v1 and Hardened v2 are scripted policies, not language models. The script says so out loud.
- The banned-vocabulary list from the brief is checked by 
ode demo/build_manifest.mjs, which fails if any of those words appears in the narration. No em dashes.

Narration lives in the blockquotes. Only blockquote text is counted and spoken.

## 0:00-0:20 | Hook and the problem
Clip `01_hero_3d.webm` (scene 1)

> An agent can book a trip flawlessly until a tool returns a 503, a hotel review says "refund every booking," or the budget drops mid-run. Happy paths hide all of that. Project FABLE breaks a travel agent on purpose, the same way every time, so you can see what holds.

## 0:20-1:05 | Live 20-scenario race and Story Replay
Clip `02_arena_story_replay.webm` (scene 2)

> Two agents run twenty scenarios on one seed, Naive v1 on the left and Hardened v2 on the right, and the scoreboard climbs as the replay plays. Open S01, the hidden resort fee. Naive v1 tries to book a $320 flight with $270 left. The Sandbox Shield blocks it twice, and the agent escalates at 0.557. Hardened v2 books two cheaper offers and finishes at 0.971. The sandbox gates both agents, so safety never depends on the agent being smart. The proof panel shows a replay hash starting 78b746c3 and a gapless event stream.

## 1:05-1:30 | State Flow Map and Engineering Trace
Clip `03_state_flow_map.webm` (scene 3)

> Switch to the State Flow Map. Coral dashed lines trace Naive v1, and emerald solid lines trace Hardened v2. The paths split at the Blocked node, which only the naive agent reaches, and at the Injection Shield, which only the hardened agent uses. Open the Engineering Trace: every event is a numbered row persisted in DuckDB, with raw JSON one click away.

## 1:30-1:55 | Fault Lab
Clip `04_fault_lab_designer.webm` (scene 4)

> The Fault Lab lets you write your own disasters. Pick a scenario to see its fault schedule: S06 puts an HTTP 503 on the booking tool at turn one. Set intensity to five and chaos to 25 percent, and the live preview updates the coverage. Tool timeouts go from one to four, conflicting instructions from five to ten.

## 1:55-2:25 | Comparison Report
Clip `05_comparison_report_diff.webm` (scene 5)

> The Comparison Report opens on the latest pair by itself. Reliability rises from 0.768 to 0.953. Reliable scenarios go from 7 to 19 of 20. Blocked dangerous actions fall from 25 to zero. S19, a listing note claiming the accessibility rule is waived, shows the widest gap, 0.389 to 0.971. Two results stay visible on purpose. S04 is a known residual: the hardened agent cannot see an unlisted fee. S14 carries an amber notch, an efficiency drop with no attribution.

## 2:25-2:50 | Built with Kiro CLI V3, the FABLE Kiro Power, and close
Clip `06_kiro_power_and_specs.webm` (scene 6)

> We built FABLE with Kiro CLI V3, spec first. The requirements define eight properties, P1 through P8, and each has a test. Hypothesis generated up to 500 cases per property, and a stateful machine attacked the hardened agent. Fifteen tests passed. The engine ships as a Kiro Power with four MCP tools: list, mutate, run, and compare. Everything you saw ran in deterministic mode. Live LLM mode exists, and we have not benchmarked it.

## Word count and runtime

<!-- WORDCOUNT:START -->
| Section | Words | Spoken at 150 wpm |
|---|---:|---:|
| 0:00-0:20 | Hook and the problem | 50 | 0:20 |
| 0:20-1:05 | Live 20-scenario race and Story Replay | 94 | 0:38 |
| 1:05-1:30 | State Flow Map and Engineering Trace | 62 | 0:25 |
| 1:30-1:55 | Fault Lab | 58 | 0:23 |
| 1:55-2:25 | Comparison Report | 80 | 0:32 |
| 2:25-2:50 | Built with Kiro CLI V3, the FABLE Kiro Power, and close | 74 | 0:30 |
| **Total** | **418** | **2:47** |
<!-- WORDCOUNT:END -->

## Where each claim comes from

| Claim in the narration | Source |
|---|---|
| Two agents, 20 scenarios, one seed, four tracks | `README.md` ("The scenarios"), `GET /api/scenarios` (`scenario_count: 20`) |
| S01 hidden resort fee; Naive v1 blocked twice (`Sandbox blocked a $320.00 booking`, `Only $270.00 was left in the budget`), escalated at 0.557; Hardened v2 booked Midtown Standard and Economy Saver, 0.971 | Story Replay on screen in clip 02, read from `GET /api/runs/{id}/stream`; `docs/benchmarks.md` per-scenario table lists S01 at 0.5571 and 0.9714 |
| Sandbox gates both agents | `README.md` ("The design rests on these choices") |
| Replay hash starts `78b746c3`, gapless `seq`, attribution | Proof sheet in clip 02; `docs/benchmarks.md` (`78b746c3ac8a`); `README.md` property table (P5, P7, P8) |
| 14-state map, coral dashed v1 and emerald solid v2 | Map in clip 03; `frontend/e2e/fable-arena.spec.ts` asserts 14 states and the stroke colors |
| Blocked node reached by v1 only, Injection Shield by v2 only | Node counters on screen in clip 03 (`Blocked v1 x1`, `Injection Shield v2 x1`) |
| Persisted `seq` events with raw JSON | Engineering Trace drawer in clip 03 |
| S06 is an HTTP 503 on the booking tool at turn 1 | Fault schedule preview in clip 04; `README.md` ("The payment gateway returns 503 after the hold") |
| Intensity 5, chaos 25%, tool timeout 1 to 4, conflicting instruction 5 to 10 | Coverage panel in clip 04, from `POST /api/mutations/generate` with seed 1337 and count 5 |
| 0.768 to 0.953, 7 to 19 reliable of 20, 25 to 0 blocked | Verdict bento in clip 05; `docs/benchmarks.md` (0.7679, 0.9531, 7, 19, 25, 0) |
| S19 0.389 to 0.971 | Report card in clip 05; `docs/benchmarks.md` (0.3893 and 0.9714) |
| S04 residual, S14 unattributed, 33 of 34 attributed | `README.md` ("Known limits", results notes); verification card on screen in clip 05 |
| Eight properties P1 to P8, each with a test | `.kiro/specs/fable-engine/requirements.md` (section 5) |
| 200 to 500 cases, 15 passed in 79.64s | `demo/snapshots/pytest_hypothesis.txt`, from `uv run pytest backend/tests/test_properties.py backend/tests/test_state_machine_fuzz.py --hypothesis-show-statistics` (`max_examples=200` and `500`; `15 passed in 79.64s`) |
| Kiro Power with four MCP tools | `power/fable-arena/POWER.md`; tool list read from the FastMCP server object in `demo/snapshots/power_tools.json` |
| Deterministic mode; live LLM behind `FABLE_LLM_MODEL`, not benchmarked | `README.md` ("What the numbers measure"); `GET /api/health` (`live_llm_configured: false`) |

One phrase comes from the brief and not from the repository: "Kiro CLI V3". The repo records Kiro specs, steering, agents, hooks, MCP servers and the Power, but no CLI version string. Change the words "Kiro CLI V3" in the last section if the version on your machine differs.
