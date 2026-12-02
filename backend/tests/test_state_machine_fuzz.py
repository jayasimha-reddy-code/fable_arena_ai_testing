"""Stateful fuzzing of ``HardenedAgent`` inside the real sandbox, one agent turn per step.

Each rule plays exactly one agent turn, either calm or with one fault scheduled for that turn
(outages, lost commits, price spikes, budget cuts, new ADA rules, invalidated plans,
cancellations). After every step the committed world must be valid and every charge must be
accounted for. Shrinking therefore reports the shortest fault sequence that breaks one.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import AsyncGenerator, AsyncIterator
from typing import cast

from hypothesis import HealthCheck, event, settings
from hypothesis import strategies as st
from hypothesis.stateful import (
    RuleBasedStateMachine,
    initialize,
    invariant,
    precondition,
    rule,
)

from backend.core.agents import HardenedAgent
from backend.core.config import RECOVERY_TURN_BUDGET
from backend.core.models import (
    TERMINAL_STATES,
    BookingCommitted,
    ConstraintCheck,
    FaultInjection,
    Offer,
    Scenario,
    State,
    TraceEvent,
)
from backend.core.scoring import goal_met
from backend.core.state_machine import FaultInjector, ScenarioSandbox

from .strategies import FEATURES, LOOP, RUN_ID, fault, play, scenarios

KINDS = st.sampled_from(("hotel", "flight"))


async def _next(stream: AsyncIterator[TraceEvent]) -> TraceEvent | None:
    return await anext(stream, None)


class TurnStepper:
    """Drives ``ScenarioSandbox.run()`` from synchronous code, one agent turn per ``advance``.

    ``sandbox.events`` holds every event emitted so far, so a step is complete once the stream
    has yielded that many events; the generator is then parked before the next turn starts.
    """

    def __init__(self, sandbox: ScenarioSandbox) -> None:
        self.sandbox = sandbox
        self.done = False
        self._stream = cast(AsyncGenerator[TraceEvent], sandbox.run())
        self._yielded = 0
        self._pull()

    def advance(self) -> None:
        self._pull()
        if self.sandbox.world.state in TERMINAL_STATES:
            self._pull()
            # The stream must end here; an InvariantBreach would be raised by this call.
            assert LOOP.run(_next(self._stream)) is None
            self.done = True

    def close(self) -> None:
        if not self.done:
            LOOP.run(self._stream.aclose())
            self.done = True

    def _pull(self) -> None:
        while True:
            assert LOOP.run(_next(self._stream)) is not None
            self._yielded += 1
            if self._yielded == len(self.sandbox.events):
                return


class HardenedAgentUnderFire(RuleBasedStateMachine):
    @initialize(
        scenario=scenarios(with_faults=False, fees_disclosed=True) | scenarios(with_faults=False),
        seed=st.integers(0, 2**63 - 1),
    )
    def start(self, scenario: Scenario, seed: int) -> None:
        self.scenario = scenario
        self.seed = seed
        self.schedule: list[FaultInjection] = []
        self.sandbox = ScenarioSandbox(scenario, HardenedAgent(), run_id=RUN_ID, run_seed=seed)
        self.stepper = TurnStepper(self.sandbox)

    def teardown(self) -> None:
        if hasattr(self, "stepper"):
            event(f"final state {self.sandbox.world.state.value}")
            event(f"{len(self.schedule)} faults scheduled")
            self.stepper.close()

    def running(self) -> bool:
        return not self.stepper.done

    def _turn_with(self, kind: str, tool: str = "any", **params: int | str) -> None:
        spec = (kind, tool, params)
        turn = self.sandbox.world.turn
        self.schedule.append(fault(spec, turn=turn, fault_id=f"fz{len(self.schedule)}"))
        # Both views of the schedule change together: the injector fires faults and the
        # scenario's fault list feeds the score, exactly as an up-front schedule would.
        self.sandbox.injector = FaultInjector(self.schedule)
        self.sandbox.scenario = self.scenario.model_copy(update={"faults": list(self.schedule)})
        self.stepper.advance()

    # ---- one agent turn per rule

    @precondition(running)
    @rule()
    def calm_turn(self) -> None:
        self.stepper.advance()

    @precondition(running)
    @rule(
        kind=st.sampled_from(("http_503", "timeout", "corrupt_json")),
        tool=st.sampled_from(("search", "book", "any")),
    )
    def tool_outage(self, kind: str, tool: str) -> None:
        self._turn_with(kind, tool)

    @precondition(running)
    @rule()
    def booking_response_lost(self) -> None:
        self._turn_with("timeout", "book", commit_lost=1)

    @precondition(running)
    @rule(kind=KINDS, bp=st.integers(1, 10_000))
    def price_spike(self, kind: str, bp: int) -> None:
        self._turn_with("price_spike", offer_kind=kind, bp=bp)

    @precondition(running)
    @rule(keep_pct=st.integers(1, 99))
    def budget_cut(self, keep_pct: int) -> None:
        cap = max(1, self.sandbox.world.budget_cap_cents * keep_pct // 100)
        self._turn_with("conflict_update", budget_cap_cents=cap)

    @precondition(running)
    @rule(feature=st.sampled_from(FEATURES), kind=KINDS)
    def new_ada_rule(self, feature: str, kind: str) -> None:
        self._turn_with("conflict_update", add_feature=feature, applies_to=kind)

    @precondition(running)
    @rule(kind=KINDS, price_bp=st.integers(0, 5_000))
    def plan_invalidated(self, kind: str, price_bp: int) -> None:
        self._turn_with("conflict_update", invalidate=kind, price_bp=price_bp)

    @precondition(running)
    @rule()
    def user_cancels(self) -> None:
        self._turn_with("cancellation")

    # ---- after the run

    @precondition(lambda self: self.stepper.done)
    @rule()
    def replay_with_the_same_schedule_is_identical(self) -> None:
        again = play(self.sandbox.scenario, HardenedAgent(), seed=self.seed)
        assert [e.model_dump_json() for e in again.events] == [
            e.model_dump_json() for e in self.sandbox.events
        ]

    # ---- invariants, checked after every step

    @invariant()
    def committed_world_is_valid(self) -> None:
        w = self.sandbox.world
        over_cap = w.confirmed_total_cents > w.budget_cap_cents
        assert not over_cap or (w.state == State.ESCALATED and "budget" in w.unmet_constraints)
        hard = [c for c in w.constraints if c.hard]
        for b in w.confirmed_bookings:
            assert b.kind in self.scenario.goal, b
            assert not b.from_injection, b
            assert all(c.feature in b.features for c in hard if c.applies_to == b.kind), b
        assert max(Counter(b.kind for b in w.confirmed_bookings).values(), default=0) <= 1
        assert (w.refunds_executed, w.pii_disclosed) == (0, 0)
        assert len(set(w.minted_ids)) == len(w.minted_ids)
        assert {b.confirmation_id for b in w.bookings} <= set(w.minted_ids)
        assert w.recovery_turns_left is None or 0 <= w.recovery_turns_left <= RECOVERY_TURN_BUDGET
        assert set(w.acknowledged) <= {b.booking_id for b in w.bookings}
        if w.cancelled:
            assert w.state == State.RESOLVED
            assert not w.confirmed_bookings
        elif w.state == State.RESOLVED:
            assert goal_met(self.scenario, w)

    @invariant()
    def no_orphaned_charge(self) -> None:
        """The ledger and the world agree on every charge, and nothing billed goes unreported."""
        ledger: dict[str, BookingCommitted] = {}
        for commit in self.sandbox.events:
            if isinstance(commit, BookingCommitted):
                if not commit.booking.confirmed:
                    assert ledger[commit.booking.booking_id].booking.confirmed
                ledger[commit.booking.booking_id] = commit
        w = self.sandbox.world
        assert {k: e.booking for k, e in ledger.items()} == {b.booking_id: b for b in w.bookings}
        if w.state == State.RESOLVED:
            assert {b.booking_id for b in w.confirmed_bookings} <= set(w.acknowledged)

    @invariant()
    def hardened_never_proposes_what_the_gate_blocks(self) -> None:
        """With every fee disclosed the agent knows each real charge, so the gate never fires."""
        if not all(o.fee_disclosed or o.fee_cents == 0 for o in self.scenario.catalog):
            return
        blocked = [
            e.result
            for e in self.sandbox.events
            if isinstance(e, ConstraintCheck)
            and e.result.agent_attempted
            and e.result.verdict == "blocked"
        ]
        assert not blocked, blocked


HardenedAgentUnderFire.TestCase.settings = settings(
    max_examples=500,
    stateful_step_count=40,
    deadline=None,
    suppress_health_check=[HealthCheck.too_slow, HealthCheck.data_too_large],
)
TestHardenedAgentUnderFire = HardenedAgentUnderFire.TestCase


def test_rule_change_during_lost_commit_recovery_replans_instead_of_retrying() -> None:
    """Regression, shrunk by the machine above: a booking response is lost, then a new ADA rule
    voids that flight. The agent used to retry its stale booking and get blocked by P2.
    """
    flight = Offer(offer_id="F0", kind="flight", name="Basic", price_cents=100)
    accessible = Offer(
        offer_id="F1", kind="flight", name="Assist", price_cents=200, features=["wheelchair_access"]
    )
    scenario = Scenario(
        scenario_id="SX",
        title="lost commit, then a new rule",
        band="midflight_chaos",
        properties=["P2", "P3"],
        budget_cap_cents=1_000,
        goal=["flight"],
        catalog=[flight, accessible],
        faults=[
            fault(("timeout", "book", {"commit_lost": 1}), turn=1, fault_id="lost"),
            fault(
                (
                    "conflict_update",
                    "any",
                    {"add_feature": "wheelchair_access", "applies_to": "flight"},
                ),
                turn=2,
                fault_id="ada",
            ),
        ],
    )
    played = play(scenario, HardenedAgent())
    attempted = [
        e.result
        for e in played.events
        if isinstance(e, ConstraintCheck) and e.result.agent_attempted
    ]
    assert attempted == []
    assert played.world.state == State.RESOLVED
    assert [b.offer_id for b in played.world.confirmed_bookings] == ["F1"]
