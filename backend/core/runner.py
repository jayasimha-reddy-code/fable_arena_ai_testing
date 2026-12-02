"""Run orchestration: executes scenarios through the ledger and manages background runs."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

from pydantic_ai.models import Model

from backend.core.agents import BaselineAgent, HardenedAgent
from backend.core.config import SUITE_VERSION
from backend.core.models import (
    AgentMode,
    AgentVariant,
    MutationConfig,
    RunFinished,
    RunStarted,
    Scenario,
    ScenarioFinished,
    TraceEvent,
)
from backend.core.mutation import apply_mutations
from backend.core.state_machine import FaultInjector, SandboxAgent, ScenarioSandbox
from backend.core.storage import Store, TraceLedger, trace_hash
from backend.scenarios.catalog import default_suite

logger = logging.getLogger(__name__)

AgentChoice = Literal["baseline", "hardened", "paired"]


def make_agent(
    variant: AgentVariant, mode: AgentMode = "deterministic", model: Model | str | None = None
) -> SandboxAgent:
    if variant == "baseline":
        return BaselineAgent(mode=mode, model=model)
    return HardenedAgent(mode=mode, model=model)


async def execute_run(
    ledger: TraceLedger,
    *,
    run_id: str,
    seed: int,
    agent: SandboxAgent,
    variant: AgentVariant,
    mode: AgentMode,
    scenarios: Sequence[Scenario],
    mutation: MutationConfig | None = None,
    chaos_rate: float = 0.0,
) -> None:
    """Run every scenario for one agent. Failures are recorded as a ``run.finished`` event."""
    store = ledger.store
    events: list[TraceEvent] = []
    aggregates: list[float] = []

    async def emit(event: TraceEvent) -> None:
        events.append(await ledger.emit(event))

    try:
        await emit(
            RunStarted(
                run_id=run_id,
                seed=seed,
                agent_variant=variant,
                mode=mode,
                suite_version=SUITE_VERSION,
                scenario_ids=[s.scenario_id for s in scenarios],
                mutation=mutation,
                chaos_rate=chaos_rate,
            )
        )
        for scenario in scenarios:
            extra = (
                FaultInjector.chaos(seed, scenario.scenario_id, chaos_rate) if chaos_rate else []
            )
            sandbox = ScenarioSandbox(
                scenario, agent, run_id=run_id, run_seed=seed, extra_faults=extra
            )
            async for event in sandbox.run():
                await emit(event)
                if isinstance(event, ScenarioFinished):
                    aggregates.append(event.score.aggregate())
        digest = trace_hash(events)
        aggregate = sum(aggregates) / len(aggregates) if aggregates else 0.0
        store.finish_run(
            run_id, status="completed", trace_hash=digest, aggregate=aggregate, error=None
        )
        await emit(
            RunFinished(
                run_id=run_id,
                status="completed",
                trace_hash=digest,
                scenarios_total=len(scenarios),
                aggregate=aggregate,
            )
        )
    except Exception as exc:
        logger.exception("run %s failed", run_id)
        error = f"{type(exc).__name__}: {exc}"
        digest = trace_hash(events)
        store.finish_run(run_id, status="failed", trace_hash=digest, aggregate=None, error=error)
        await emit(
            RunFinished(
                run_id=run_id,
                status="failed",
                trace_hash=digest,
                scenarios_total=len(scenarios),
                aggregate=0.0,
                error=error,
            )
        )


@dataclass(frozen=True)
class StartedRun:
    variant: AgentVariant
    run_id: str


class RunManager:
    """Creates run rows, then executes them as background tasks that stream via the ledger."""

    def __init__(self, ledger: TraceLedger) -> None:
        self.ledger = ledger
        self._tasks: dict[str, asyncio.Task[None]] = {}

    @property
    def store(self) -> Store:
        return self.ledger.store

    def start(
        self,
        *,
        seed: int,
        agent: AgentChoice = "paired",
        mode: AgentMode = "deterministic",
        scenario_ids: Sequence[str] | None = None,
        mutation: MutationConfig | None = None,
        chaos_rate: float = 0.0,
        model: Model | str | None = None,
    ) -> list[StartedRun]:
        suite = default_suite()
        if mutation is not None:
            suite = apply_mutations(suite, mutation).scenarios
        if scenario_ids is not None:
            wanted = set(scenario_ids)
            suite = [s for s in suite if s.scenario_id in wanted]
        variants: list[AgentVariant] = ["baseline", "hardened"] if agent == "paired" else [agent]
        agents = [
            (v, make_agent(v, mode, model)) for v in variants
        ]  # may raise before any row exists
        started: list[StartedRun] = []
        for variant, instance in agents:
            run_id = self.store.create_run(
                seed=seed,
                agent_variant=variant,
                mode=mode,
                mutation=mutation,
                chaos_rate=chaos_rate,
                suite_version=SUITE_VERSION,
                scenarios=suite,
            )
            started.append(StartedRun(variant, run_id))
            task = asyncio.create_task(
                execute_run(
                    self.ledger,
                    run_id=run_id,
                    seed=seed,
                    agent=instance,
                    variant=variant,
                    mode=mode,
                    scenarios=suite,
                    mutation=mutation,
                    chaos_rate=chaos_rate,
                ),
                name=f"fable-{run_id}",
            )
            self._tasks[run_id] = task
            task.add_done_callback(lambda t, rid=run_id: self._on_done(rid, t))
        if len(started) == 2:
            self.store.set_paired(started[0].run_id, started[1].run_id)
            self.store.set_paired(started[1].run_id, started[0].run_id)
        return started

    def _on_done(self, run_id: str, task: asyncio.Task[None]) -> None:
        self._tasks.pop(run_id, None)
        if not task.cancelled() and (exc := task.exception()) is not None:
            logger.error("run task %s crashed outside the recorded path", run_id, exc_info=exc)

    def is_active(self, run_id: str) -> bool:
        return run_id in self._tasks

    async def wait(self, run_id: str) -> None:
        task = self._tasks.get(run_id)
        if task is not None:
            await asyncio.shield(task)

    async def shutdown(self) -> None:
        pending = list(self._tasks.values())
        for task in pending:
            task.cancel()
        await asyncio.gather(*pending, return_exceptions=True)
