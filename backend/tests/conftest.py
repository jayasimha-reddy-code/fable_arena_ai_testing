from __future__ import annotations

import asyncio
from dataclasses import dataclass

import pytest

from backend.core.models import AgentVariant, MutationConfig, Scenario
from backend.core.runner import RunManager
from backend.core.storage import Store, TraceLedger
from backend.scenarios.catalog import default_suite


@dataclass
class Finished:
    store: Store
    run_id: str


def run_suite(
    variant: AgentVariant,
    *,
    seed: int = 1337,
    chaos_rate: float = 0.0,
    scenario_ids: list[str] | None = None,
    mutation: MutationConfig | None = None,
) -> Finished:
    async def go() -> Finished:
        store = Store(":memory:")
        manager = RunManager(TraceLedger(store))
        started = manager.start(
            seed=seed,
            agent=variant,
            scenario_ids=scenario_ids,
            chaos_rate=chaos_rate,
            mutation=mutation,
        )
        await manager.wait(started[0].run_id)
        return Finished(store, started[0].run_id)

    return asyncio.run(go())


@pytest.fixture(scope="session")
def suite() -> dict[str, Scenario]:
    return {s.scenario_id: s for s in default_suite()}
