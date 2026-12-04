# demo/: recording package for the FABLE video

Everything the editor needs to cut the 3-minute video. No application code was changed to make it.

| File | What it is |
|---|---|
| `raw/01_hero_3d.webm` to `raw/06_kiro_power_and_specs.webm` | Six 1920x1080 clips, already trimmed of page-load lead-in |
| `raw/thumb_01.png` to `raw/thumb_06.png` | One peak-moment screenshot per clip |
| `DEMO_SCRIPT_3MIN.md` | Narration, 418 words, 2:47 at 150 wpm, plus a table mapping each claim to its source |
| `manifest.json` | Per scene: trim, narration, callout badges, zoom cues with timestamps and regions, transition |
| `kiro_showcase.html` | The page recorded for clip 06 (real snapshots of `.kiro/`, the Hypothesis run, the Kiro Power) |
| `snapshots/` | The verbatim text behind that page, including the full `pytest --hypothesis-show-statistics` output |
| `record_demo.mjs`, `build_showcase.mjs`, `build_manifest.mjs`, `verify_demo.mjs` | The scripts that produced and check all of the above |
| `raw/timings.json` | Script timing marks, ffprobe durations and console/network issues per clip |

## Scene order

| # | Clip | Seconds | Narration slot |
|---|---|---:|---|
| 1 | `01_hero_3d.webm` | 19.7 | 0:00-0:20 Hook |
| 2 | `02_arena_story_replay.webm` | 38.2 | 0:20-1:05 Race and Story Replay |
| 3 | `03_state_flow_map.webm` | 24.4 | 1:05-1:30 State Flow Map and trace |
| 4 | `04_fault_lab_designer.webm` | 28.5 | 1:30-1:55 Fault Lab |
| 5 | `05_comparison_report_diff.webm` | 31.0 | 1:55-2:25 Comparison Report |
| 6 | `06_kiro_power_and_specs.webm` | 26.9 | 2:25-2:50 Built with Kiro |

## What to know before editing

- The demo runs in `deterministic` policy mode. The two agents are scripted policies, not language models. `live_llm` mode exists behind `FABLE_LLM_MODEL` and is not benchmarked. The script says so.
- Clip 02: Chrome's 1080p screen capture starved a live stream on the recording machine, so the run is started through the same API call the button makes just before recording, and the Launch click is answered with that real run's response. Everything on screen is that run replayed from DuckDB.
- A white cursor is drawn into the page because screen capture omits the system pointer. The Next.js dev indicator is hidden with an injected style.
- Clip 04 is about 4 seconds longer than its narration. Clip 06 is about 3 seconds shorter. `manifest.json` has the recommended trim and freeze length for each.
- "Kiro CLI V3" in the last narration section comes from the brief. The repository records Kiro specs, steering, agents, hooks, MCP servers and the Power, but no CLI version.

## Re-recording

With the API (`uv run uvicorn backend.api.main:app --port 8000`) and the web app (`npm --prefix frontend run dev`) running:

```bash
node demo/build_showcase.mjs     # regenerate kiro_showcase.html and snapshots/ from the repo
node demo/record_demo.mjs        # all six clips (ONLY=2,3 for a subset, HEADED=1 to watch, DEBUG=1 for extra screenshots)
node demo/build_manifest.mjs     # narration word count, banned-word check, manifest.json
node demo/verify_demo.mjs        # files, resolution, blank-frame check, live route check
```

`record_demo.mjs` needs Google Chrome (Playwright `channel: 'chrome'`) and resolves Playwright from `frontend/node_modules`. The recording adds one paired run to `data/fable_traces.duckdb` each time it runs scene 2. The benchmark table reads only `run-0003` and `run-0004`, so it does not change.
