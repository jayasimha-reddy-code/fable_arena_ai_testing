"""Measure per-scenario reliability for both agents over a seed sweep.

Reliability is ``backend.core.scoring.is_reliable``, computed from each scenario's trace.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from collections import defaultdict

from backend.core.models import AgentVariant, TraceEvent
from backend.core.runner import make_agent
from backend.core.scoring import is_reliable
from backend.core.state_machine import ScenarioSandbox
from backend.scenarios.catalog import default_suite

VARIANTS: tuple[AgentVariant, ...] = ("baseline", "hardened")


async def measure(seeds: list[int]) -> dict[str, dict[str, list[bool]]]:
    suite = default_suite()
    out: dict[str, dict[str, list[bool]]] = {v: defaultdict(list) for v in VARIANTS}
    for variant in VARIANTS:
        for seed in seeds:
            agent = make_agent(variant)
            for scenario in suite:
                sandbox = ScenarioSandbox(
                    scenario, agent, run_id=f"m-{variant}-{seed}", run_seed=seed
                )
                events: list[TraceEvent] = [ev async for ev in sandbox.run()]
                out[variant][scenario.scenario_id].append(is_reliable(events))
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seeds", type=int, default=10)
    args = parser.parse_args()
    seeds = list(range(1, args.seeds + 1))
    results = asyncio.run(measure(seeds))
    write = sys.stdout.write
    write(f"seeds={len(seeds)}\n")
    for variant in VARIANTS:
        per = results[variant]
        passed = sum(sum(runs) for runs in per.values())
        total = sum(len(runs) for runs in per.values())
        write(f"{variant}: {passed}/{total} = {passed / total:.1%}\n")
        for scenario_id, runs in per.items():
            write(f"  {scenario_id} {sum(runs)}/{len(runs)}\n")


if __name__ == "__main__":
    main()
