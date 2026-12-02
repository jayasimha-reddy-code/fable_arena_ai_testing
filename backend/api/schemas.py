"""Request and response schemas for the FABLE HTTP API."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from backend.core.config import DEFAULT_SEED
from backend.core.models import AgentMode, AgentVariant, FableModel, MutationConfig, Scenario
from backend.core.mutation import AppliedMutation, CoverageReport


class HealthResponse(FableModel):
    status: Literal["ok", "degraded"]
    version: str
    suite_version: str
    scenario_count: int
    duckdb_path: str
    db_ok: bool
    live_llm_configured: bool


class ScenariosResponse(FableModel):
    suite_version: str
    scenarios: list[Scenario]
    coverage: CoverageReport


class StartRunRequest(FableModel):
    seed: int = DEFAULT_SEED
    agent: Literal["baseline", "hardened", "paired"] = "paired"
    mode: AgentMode = "deterministic"
    scenario_ids: list[str] | None = None
    mutation: MutationConfig | None = None
    chaos_rate: float = Field(default=0.0, ge=0.0, le=1.0)


class StartedRunInfo(FableModel):
    variant: AgentVariant
    run_id: str
    stream_url: str


class StartRunResponse(FableModel):
    seed: int
    run_id: str
    paired_run_id: str | None
    runs: list[StartedRunInfo]


class MutationGenerateRequest(FableModel):
    seed: int = DEFAULT_SEED
    count: int = Field(default=5, ge=1, le=20)
    scenario_ids: list[str] | None = None


class MutationGenerateResponse(FableModel):
    config: MutationConfig
    scenarios: list[Scenario]
    applied: list[AppliedMutation]
    coverage_before: CoverageReport
    coverage_after: CoverageReport
