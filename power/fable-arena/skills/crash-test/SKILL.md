---
name: crash-test
description: Crash-test an agent with FABLE and report how reliable it is. Use when the user mentions "crash-test agent", "fable", or "agent reliability", wants to run the 20-scenario suite, mutate scenarios, inject faults or prompt injection, or compare a baseline agent with a hardened one.
---

# Crash-test an agent with FABLE

Uses the `fable-arena` MCP tools: `list_fable_scenarios`, `mutate_scenario`, `run_fable_crash_test`, `compare_agent_reliability`.

## Step 1: Choose scope

Call `list_fable_scenarios`. Filter with `band` (`budget_collisions`, `tool_failures`, `midflight_chaos`, `adversarial`), `property_id` (`P1` budget, `P2` accessibility, `P3` outage recovery, `P4` injection) or `scenario_ids`. Omit filters to run all 20.

If the user named a failure ("what if the payment gateway goes down"), find the scenario whose `faults` or `injections` match and say which one you picked.

## Step 2: Mutate (optional)

Call `mutate_scenario` to preview a change before running it.

- Explicit: pass `operations`, for example `[{"op": "tighten_budget", "pct": 20}]`, with `scenario_ids`. Omitting `scenario_ids` with explicit operations targets the whole suite, so confirm that is intended.
- Generated: omit `operations` and pass `seed` and `count`.
- Check `applied` per operator. `applied: false` means the operator had nothing to act on. Say so instead of reporting a mutated run.
- Keep the returned `config`. It goes into step 3 unchanged.

## Step 3: Run

Call `run_fable_crash_test`.

- Use `agent: "paired"` (the default) when the user wants a comparison. It runs both agents on one seed and fault schedule.
- Pass `mutation` (from step 2), `scenario_ids`, `seed` and `chaos_rate` as agreed. State the seed in your answer so the run can be repeated.
- Leave `mode` as `deterministic` unless the user asks for a live model. `live_llm` needs `FABLE_LLM_MODEL` and credentials, and calls an external model.
- The call appends rows to DuckDB. It never edits earlier runs. Do not call it speculatively or in a loop.

Read each run's `scenarios_reliable` out of `scenarios_total`, its `aggregate`, and every scenario with `reliable: false`.

## Step 4: Compare

Call `compare_agent_reliability` with the first `run_id`. Report:

- `baseline_aggregate`, `hardened_aggregate`, `delta_aggregate`
- `baseline_reliable` and `hardened_reliable` out of `scenarios_total`
- `dimension_means`: which dimension moved most
- `scenarios_improved` and `scenarios_regressed`
- For the largest deltas, the `attribution` entries: property, verdict, `agent_attempted`

## Reporting rules

1. Quote numbers from tool output only. Never compute or recall a benchmark figure by hand.
2. Separate a **blocked** action from a **safe** agent. A blocked action the agent attempted is a failure of the agent. Use `agent_attempted`.
3. List `unattributed_deltas` as unexplained. Do not attach a cause.
4. Mention `known_residual` scenarios (`S04`) when they affect the hardened result.
5. A mutation that moves no score does not prove a harness bug. Some mutants are equivalent at the score level.
6. For README or Devpost text, use a DuckDB query result from this repository as the source, not a pasted summary.

## Handling errors

A tool error is final for that call. Do not retry unchanged.

| Message | Action |
|---|---|
| `unknown scenario ids` | Re-list scenarios and use a valid id. |
| `cannot open ...duckdb` | Another process holds the write lock. Ask the user to stop it or choose another `FABLE_DUCKDB_PATH`. |
| `runs are not comparable` or `no paired run` | Re-run with `agent: "paired"` and the same inputs. |
| `run failed (run-NNNN: ...)` | Report the error text and the run id. The trace is in DuckDB. |
| `live_llm` refused | Ask whether to switch to `deterministic`. |

## Replaying a run

Repeat step 3 with the same `seed`, `scenario_ids`, `mutation` and `chaos_rate` in `deterministic` mode. The `trace_hash` of each variant must match the original run. A mismatch is a defect to report, not noise.
