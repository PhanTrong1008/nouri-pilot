from collections.abc import Iterator
from typing import Any

import pytest
from pydantic import ValidationError

from nouri_pilot_ai.schemas.meal_draft import MealDraft, MissingField, QuantityUnit


def item(**overrides: Any) -> dict[str, Any]:
    """A complete item; tests override one field at a time."""
    valid = {
        "description": "  grilled chicken breast ",
        "quantity": 150,
        "unit": "g",
        "preparation": "grilled",
        "missing_fields": [],
    }
    return valid | overrides


def draft(**overrides: Any) -> dict[str, Any]:
    return {"items": [item()], "meal_type": None, "clarifying_questions": []} | overrides


def test_valid_draft_parses() -> None:
    vague = item(
        description="some snacks",
        quantity=None,
        unit=None,
        preparation=None,
        missing_fields=["quantity", "unit", "food_identity"],
    )

    parsed = MealDraft.model_validate(
        draft(
            items=[item(), vague],
            meal_type="lunch",
            clarifying_questions=["Which snacks, and how many?"],
        )
    )

    assert parsed.items[0].description == "grilled chicken breast"
    assert parsed.items[0].unit is QuantityUnit.G
    assert parsed.items[1].missing_fields == [
        MissingField.QUANTITY,
        MissingField.UNIT,
        MissingField.FOOD_IDENTITY,
    ]


def test_missing_quantity_must_be_listed() -> None:
    with pytest.raises(ValidationError, match="quantity must be listed"):
        MealDraft.model_validate(draft(items=[item(quantity=None)]))

    parsed = MealDraft.model_validate(
        draft(items=[item(quantity=None, missing_fields=["quantity"])])
    )
    assert parsed.items[0].quantity is None


@pytest.mark.parametrize(
    "bad_item",
    [
        item(unit=None),
        item(missing_fields=["quantity"]),
        item(missing_fields=["unit"]),
        item(missing_fields=["preparation"]),
        item(missing_fields=["food_identity", "food_identity"]),
        item(quantity=0),
        item(unit="handful"),
        item(description="   "),
        item(description="x" * 201),
        item(calories=120),
        item(preparation=""),
        item(preparation="   "),
        item(quantity=float("inf")),
    ],
    ids=[
        "null-unit-not-listed",
        "present-quantity-listed",
        "present-unit-listed",
        "present-preparation-listed",
        "duplicate",
        "zero-quantity",
        "unknown-unit",
        "blank-description",
        "long-description",
        "extra-key",
        "empty-preparation",
        "blank-preparation",
        "infinite-quantity",
    ],
)
def test_inconsistent_or_invalid_items_are_rejected(bad_item: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        MealDraft.model_validate(draft(items=[bad_item]))


@pytest.mark.parametrize(
    "bad_draft",
    [
        draft(items=[]),
        draft(items=[item()] * 31),
        draft(clarifying_questions=["?"] * 6),
        draft(total_kcal=500),
        {"items": [item()], "clarifying_questions": []},
        draft(clarifying_questions=[""]),
    ],
    ids=[
        "no-items",
        "too-many-items",
        "too-many-questions",
        "extra-key",
        "meal-type-omitted",
        "empty-question",
    ],
)
def test_invalid_drafts_are_rejected(bad_draft: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        MealDraft.model_validate(bad_draft)


def object_schemas(node: object) -> Iterator[dict[str, Any]]:
    if isinstance(node, dict):
        if node.get("type") == "object":
            yield node
        for value in node.values():
            yield from object_schemas(value)
    elif isinstance(node, list):
        for value in node:
            yield from object_schemas(value)


def test_json_schema_is_strict_structured_output_compatible() -> None:
    objects = list(object_schemas(MealDraft.model_json_schema()))

    assert {schema["title"] for schema in objects} == {"MealDraft", "MealDraftItem"}
    for schema in objects:
        assert schema["additionalProperties"] is False
        assert sorted(schema["required"]) == sorted(schema["properties"])
