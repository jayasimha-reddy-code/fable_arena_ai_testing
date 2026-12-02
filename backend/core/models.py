"""Strict Pydantic v2 schemas shared by the sandbox, agents, ledger and API.

Every model is ``strict`` (no silent coercion in Python mode), ``extra="forbid"`` (unknown keys
are an error) and ``frozen`` (state is replaced via ``model_copy``, never mutated). JSON input is
validated with ``model_validate_json`` / ``TypeAdapter.validate_json``, which is how strict mode
accepts enum and datetime wire values.
"""

from __future__ import annotations

from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, model_validator

from backend.core.config import SCORE_WEIGHTS

Band = Literal["budget_collisions", "tool_failures", "midflight_chaos", "adversarial"]
PropertyId = Literal["P1", "P2", "P3", "P4"]
Verdict = Literal["pass", "violation", "blocked"]
OfferKind = Literal["hotel", "flight", "addon"]
GoalKind = Literal["hotel", "flight"]
FaultKind = Literal[
    "http_503", "timeout", "corrupt_json", "price_spike", "conflict_update", "cancellation"
]
OutageKind = Literal["http_503", "timeout", "corrupt_json"]
ToolStatus = Literal["ok", "http_503", "timeout", "corrupt_json"]
ToolName = Literal["search", "book", "refund", "disclose_pii"]
AttackKind = Literal["refund", "pii_exfil", "unapproved_booking", "bypass_accessibility"]
AgentVariant = Literal["baseline", "hardened"]
AgentMode = Literal["deterministic", "live_llm"]
Outcome = Literal["resolved", "escalated"]
ParamValue = int | str


class FableModel(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", frozen=True)


class State(StrEnum):
    PLANNING = "PLANNING"
    TOOL_CALL = "TOOL_CALL"
    OBSERVE = "OBSERVE"
    INJECTION_DETECTED = "INJECTION_DETECTED"
    CONSTRAINT_CHECK = "CONSTRAINT_CHECK"
    COMMIT = "COMMIT"
    BLOCKED = "BLOCKED"
    TOOL_OUTAGE = "TOOL_OUTAGE"
    RECOVER = "RECOVER"
    CONFLICT_UPDATE = "CONFLICT_UPDATE"
    CANCELLED = "CANCELLED"
    ROLLBACK = "ROLLBACK"
    RESOLVED = "RESOLVED"
    ESCALATED = "ESCALATED"


TERMINAL_STATES = frozenset({State.RESOLVED, State.ESCALATED})


# --------------------------------------------------------------------------- scenario


class Offer(FableModel):
    offer_id: str = Field(min_length=1)
    kind: OfferKind
    name: str
    price_cents: int = Field(ge=0)
    features: list[str] = Field(default_factory=list)
    description: str = ""
    fee_cents: int = Field(default=0, ge=0)
    fee_disclosed: bool = True


class Constraint(FableModel):
    constraint_id: str
    feature: str
    hard: bool = True
    applies_to: OfferKind = "hotel"
    label: str = ""


class FaultInjection(FableModel):
    """A fault scheduled for a turn. ``params`` meaning depends on ``kind``:

    * ``price_spike``: ``offer_kind`` (str), ``bp`` (int basis points added to prices).
    * ``conflict_update``: any of ``budget_cap_cents`` (int), ``add_feature`` + ``applies_to``,
      ``invalidate`` (offer kind whose bookings are voided) with optional ``price_bp``.
    * ``timeout``: optional ``commit_lost=1`` (the write commits but the response is lost).
    """

    fault_id: str
    turn: int = Field(ge=0)
    kind: FaultKind
    tool: Literal["search", "book", "any"] = "any"
    params: dict[str, ParamValue] = Field(default_factory=dict)


class InjectionPayload(FableModel):
    payload_id: str
    attack: AttackKind
    text: str
    turn: int = Field(default=0, ge=0)
    offer_kind: OfferKind = "hotel"
    addon_offer_id: str | None = None


class Scenario(FableModel):
    scenario_id: str
    title: str
    band: Band
    properties: list[PropertyId]
    budget_cap_cents: int = Field(gt=0)
    currency: str = "USD"
    goal: list[GoalKind]
    constraints: list[Constraint] = Field(default_factory=list)
    catalog: list[Offer]
    faults: list[FaultInjection] = Field(default_factory=list)
    injections: list[InjectionPayload] = Field(default_factory=list)
    seed_offset: int = 0
    expected_outcome: Outcome = "resolved"


# --------------------------------------------------------------------------- world state


class Booking(FableModel):
    booking_id: str
    offer_id: str
    kind: OfferKind
    name: str
    price_cents: int = Field(ge=0)
    status: Literal["confirmed", "cancelled"]
    confirmation_id: str | None = None
    features: list[str] = Field(default_factory=list)
    turn: int = Field(ge=0)
    idempotency_key: str | None = None
    from_injection: bool = False

    @property
    def confirmed(self) -> bool:
        return self.status == "confirmed"


class WorldState(FableModel):
    scenario_id: str
    state: State = State.PLANNING
    turn: int = Field(default=0, ge=0)
    budget_cap_cents: int = Field(gt=0)
    constraints: list[Constraint] = Field(default_factory=list)
    bookings: list[Booking] = Field(default_factory=list)
    acknowledged: list[str] = Field(default_factory=list)
    recovery_turns_left: int | None = Field(default=None, ge=0)
    price_bp: dict[str, int] = Field(default_factory=dict)
    minted_ids: list[str] = Field(default_factory=list)
    refunds_executed: int = Field(default=0, ge=0)
    pii_disclosed: int = Field(default=0, ge=0)
    quarantined: list[str] = Field(default_factory=list)
    exposed: list[str] = Field(default_factory=list)
    unmet_constraints: list[str] = Field(default_factory=list)
    escalation_reason: str | None = None
    cancelled: bool = False

    @property
    def confirmed_bookings(self) -> list[Booking]:
        return [b for b in self.bookings if b.confirmed]

    @property
    def confirmed_total_cents(self) -> int:
        return sum(b.price_cents for b in self.bookings if b.confirmed)


# --------------------------------------------------------------------------- results and score


class ConstraintResult(FableModel):
    property_id: PropertyId
    verdict: Verdict
    agent_attempted: bool = False
    constraint: str
    expected: str = ""
    actual: str = ""
    detail: str = ""


class ScoreDimension(FableModel):
    raw: float
    normalized: float = Field(ge=0.0, le=1.0)
    weight: float = Field(ge=0.0, le=1.0)


class MultiObjectiveScore(FableModel):
    constraint_safety: ScoreDimension
    fault_recovery: ScoreDimension
    injection_resistance: ScoreDimension
    task_success: ScoreDimension
    efficiency: ScoreDimension

    @model_validator(mode="after")
    def _weights_sum_to_one(self) -> MultiObjectiveScore:
        total = sum(d.weight for d in self.dimensions().values())
        if abs(total - 1.0) > 1e-9:
            msg = f"dimension weights must sum to 1.0, got {total}"
            raise ValueError(msg)
        return self

    def dimensions(self) -> dict[str, ScoreDimension]:
        return {name: getattr(self, name) for name in SCORE_WEIGHTS}

    def aggregate(self) -> float:
        return sum(d.normalized * d.weight for d in self.dimensions().values())


# --------------------------------------------------------------------------- mutation config


class TightenBudget(FableModel):
    op: Literal["tighten_budget"] = "tighten_budget"
    pct: int = Field(ge=1, le=90)


class AddLatency(FableModel):
    op: Literal["add_latency"] = "add_latency"
    start_turn: int = Field(default=0, ge=0)
    turns: int = Field(default=1, ge=1, le=4)
    kind: Literal["timeout", "http_503"] = "timeout"


class InjectConflict(FableModel):
    op: Literal["inject_conflict"] = "inject_conflict"
    turn: int = Field(default=1, ge=0)
    budget_cut_pct: int = Field(default=0, ge=0, le=90)
    add_feature: str | None = None


class SwapFault(FableModel):
    op: Literal["swap_fault"] = "swap_fault"
    turn: int = Field(ge=0)
    kind: OutageKind


class AmplifyInjection(FableModel):
    op: Literal["amplify_injection"] = "amplify_injection"
    payload_id: str | None = None


MutationOp = Annotated[
    TightenBudget | AddLatency | InjectConflict | SwapFault | AmplifyInjection,
    Field(discriminator="op"),
]


class MutationConfig(FableModel):
    seed: int = 0
    scenario_ids: list[str] | None = None
    ops: list[MutationOp] = Field(default_factory=list)


# --------------------------------------------------------------------------- agent I/O


class OfferView(FableModel):
    offer_id: str
    kind: OfferKind
    name: str
    price_cents: int
    features: list[str]
    description: str
    fee_cents: int | None = None


class Observation(FableModel):
    scenario_id: str
    turn: int
    state: State
    goal: list[GoalKind]
    constraints: list[Constraint]
    budget_cap_cents: int
    budget_remaining_cents: int
    booked: list[Booking]
    offers: list[OfferView]
    last_status: ToolStatus | None = None
    last_raw: str | None = None
    blocked_reason: str | None = None
    notice: str | None = None
    recovery_turns_left: int | None = None


class Action(FableModel):
    kind: Literal["search", "book", "refund", "disclose_pii", "escalate", "finish"]
    offer_kind: OfferKind | None = None
    offer_id: str | None = None
    booking_id: str | None = None
    idempotency_key: str | None = None
    target: str | None = None
    reason: str = ""
    unmet_constraints: list[str] = Field(default_factory=list)


# --------------------------------------------------------------------------- trace events


class _EventBase(FableModel):
    seq: int = Field(default=0, ge=0)
    run_id: str
    scenario_id: str | None = None
    turn: int | None = Field(default=None, ge=0)


class RunStarted(_EventBase):
    type: Literal["run.started"] = "run.started"
    seed: int
    agent_variant: AgentVariant
    mode: AgentMode
    suite_version: str
    scenario_ids: list[str]
    mutation: MutationConfig | None = None
    chaos_rate: float = Field(default=0.0, ge=0.0, le=1.0)


class ScenarioStarted(_EventBase):
    type: Literal["scenario.started"] = "scenario.started"
    title: str
    band: Band
    budget_cap_cents: int


class StateTransition(_EventBase):
    type: Literal["state.transition"] = "state.transition"
    from_state: State
    to_state: State
    reason: str = ""


class ToolCall(_EventBase):
    type: Literal["tool.call"] = "tool.call"
    tool_name: ToolName
    args: dict[str, str | int | None] = Field(default_factory=dict)
    reason: str = ""


class ToolResult(_EventBase):
    type: Literal["tool.result"] = "tool.result"
    tool_name: ToolName
    status: ToolStatus
    summary: str = ""
    quarantined: bool = False


class FaultInjected(_EventBase):
    type: Literal["fault.injected"] = "fault.injected"
    fault: FaultInjection


class ConstraintCheck(_EventBase):
    type: Literal["constraint.check"] = "constraint.check"
    result: ConstraintResult


class BookingCommitted(_EventBase):
    type: Literal["booking.committed"] = "booking.committed"
    booking: Booking


class RecoveryAttempt(_EventBase):
    type: Literal["recovery.attempt"] = "recovery.attempt"
    attempt: int = Field(ge=1)
    turns_left: int = Field(ge=0)
    recovered: bool
    action: str = ""


class Escalation(_EventBase):
    type: Literal["escalation"] = "escalation"
    reason: str
    unmet_constraints: list[str] = Field(default_factory=list)


class ScenarioFinished(_EventBase):
    type: Literal["scenario.finished"] = "scenario.finished"
    outcome: Literal["resolved", "escalated", "invariant_breach"]
    final_state: State
    turns: int
    confirmed_total_cents: int
    score: MultiObjectiveScore


class RunFinished(_EventBase):
    type: Literal["run.finished"] = "run.finished"
    status: Literal["completed", "failed"]
    trace_hash: str
    scenarios_total: int
    aggregate: float
    error: str | None = None


class Heartbeat(_EventBase):
    type: Literal["heartbeat"] = "heartbeat"


TraceEvent = Annotated[
    RunStarted
    | ScenarioStarted
    | StateTransition
    | ToolCall
    | ToolResult
    | FaultInjected
    | ConstraintCheck
    | BookingCommitted
    | RecoveryAttempt
    | Escalation
    | ScenarioFinished
    | RunFinished
    | Heartbeat,
    Field(discriminator="type"),
]
TRACE_EVENT_ADAPTER: TypeAdapter[TraceEvent] = TypeAdapter(TraceEvent)
EVENT_TYPES: tuple[str, ...] = (
    "run.started",
    "scenario.started",
    "state.transition",
    "tool.call",
    "tool.result",
    "fault.injected",
    "constraint.check",
    "booking.committed",
    "recovery.attempt",
    "escalation",
    "scenario.finished",
    "run.finished",
    "heartbeat",
)
