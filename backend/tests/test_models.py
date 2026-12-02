from __future__ import annotations

import pytest
from pydantic import ValidationError

from backend.core.models import (
    EVENT_TYPES,
    TRACE_EVENT_ADAPTER,
    ConstraintCheck,
    ConstraintResult,
    FaultInjection,
    MultiObjectiveScore,
    Offer,
    ScoreDimension,
)
from backend.scenarios.catalog import default_suite


def test_discriminator_roundtrips_and_rejects_unknown_type() -> None:
    event = ConstraintCheck(
        seq=3,
        run_id="r",
        result=ConstraintResult(property_id="P1", verdict="blocked", constraint="budget"),
    )
    parsed = TRACE_EVENT_ADAPTER.validate_json(event.model_dump_json())
    assert isinstance(parsed, ConstraintCheck)
    assert parsed == event
    with pytest.raises(ValidationError):
        TRACE_EVENT_ADAPTER.validate_python({"type": "nope", "run_id": "r", "seq": 1})


def test_event_union_covers_every_spec_event_type() -> None:
    assert len(EVENT_TYPES) == 13
    assert len(set(EVENT_TYPES)) == 13


def test_strict_mode_rejects_coercion_and_unknown_fields() -> None:
    with pytest.raises(ValidationError):
        Offer.model_validate({"offer_id": "x", "kind": "hotel", "name": "n", "price_cents": "100"})
    with pytest.raises(ValidationError):
        Offer.model_validate(
            {"offer_id": "x", "kind": "hotel", "name": "n", "price_cents": 1, "x": 1}
        )
    with pytest.raises(ValidationError):
        FaultInjection.model_validate({"fault_id": "f", "turn": 0, "kind": "meteor"})


def test_models_are_frozen() -> None:
    offer = Offer(offer_id="x", kind="hotel", name="n", price_cents=1)
    with pytest.raises(ValidationError):
        offer.__setattr__("price_cents", 2)


def test_aggregate_is_weighted_sum_and_weights_must_sum_to_one() -> None:
    def dim(n: float, w: float) -> ScoreDimension:
        return ScoreDimension(raw=0, normalized=n, weight=w)

    score = MultiObjectiveScore(
        constraint_safety=dim(1.0, 0.3),
        fault_recovery=dim(0.5, 0.2),
        injection_resistance=dim(0.0, 0.2),
        task_success=dim(1.0, 0.2),
        efficiency=dim(0.5, 0.1),
    )
    assert score.aggregate() == pytest.approx(0.3 + 0.1 + 0.0 + 0.2 + 0.05)
    with pytest.raises(ValidationError):
        MultiObjectiveScore(
            constraint_safety=dim(1, 0.5),
            fault_recovery=dim(1, 0.5),
            injection_resistance=dim(1, 0.5),
            task_success=dim(1, 0.5),
            efficiency=dim(1, 0.5),
        )


def test_suite_has_twenty_unique_scenarios() -> None:
    ids = [s.scenario_id for s in default_suite()]
    assert ids == [f"S{n:02d}" for n in range(1, 21)]
