"""Structured-output target for the planned meal-parsing workflow. No endpoint uses it yet.

Every field is required (nullable fields use `| None`, never a default) and every object forbids
extra keys, so OpenAI's strict structured output accepts the JSON schema as generated.
"""

from enum import StrEnum
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

# Model output is untrusted: an empty or whitespace string must not pass as a known value.
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class MissingField(StrEnum):
    QUANTITY = "quantity"
    UNIT = "unit"
    PREPARATION = "preparation"
    FOOD_IDENTITY = "food_identity"  # Too vague to look up, e.g. "some snacks".


class QuantityUnit(StrEnum):
    G = "g"
    KG = "kg"
    MG = "mg"
    OZ = "oz"
    LB = "lb"
    ML = "ml"
    L = "l"
    CUP = "cup"
    TBSP = "tbsp"
    TSP = "tsp"
    FL_OZ = "fl_oz"
    PIECE = "piece"
    SLICE = "slice"
    SERVING = "serving"


class MealType(StrEnum):
    """Same values as MealTypeSchema in packages/contracts."""

    BREAKFAST = "breakfast"
    LUNCH = "lunch"
    DINNER = "dinner"
    SNACK = "snack"


class MealDraftItem(BaseModel):
    """One food as the user described it, with what is still unknown listed in missing_fields."""

    model_config = ConfigDict(extra="forbid")

    description: Text = Field(description="The food as the user described it.")
    quantity: Annotated[float, Field(gt=0, allow_inf_nan=False)] | None
    unit: QuantityUnit | None
    preparation: Text | None
    missing_fields: list[MissingField]

    @model_validator(mode="after")
    def _missing_fields_match_values(self) -> Self:
        if len(set(self.missing_fields)) != len(self.missing_fields):
            raise ValueError("missing_fields must not contain duplicates")
        for field, value in (
            (MissingField.QUANTITY, self.quantity),
            (MissingField.UNIT, self.unit),
        ):
            if (value is None) != (field in self.missing_fields):
                raise ValueError(
                    f"{field} must be listed in missing_fields exactly when it is null"
                )
        # A null preparation can be fine ("an apple"), so it is only listed when it matters.
        if self.preparation is not None and MissingField.PREPARATION in self.missing_fields:
            raise ValueError("preparation has a value, so it must not be listed in missing_fields")
        return self


class MealDraft(BaseModel):
    """A model's reading of a free-text meal description, before any nutrition lookup.

    It carries no nutrition values: the Hono API resolves nutrition later through food providers.
    A schema-valid draft is not proof of accuracy; it still needs those lookups and user review.
    """

    model_config = ConfigDict(extra="forbid")

    items: list[MealDraftItem] = Field(min_length=1, max_length=30)
    meal_type: MealType | None
    clarifying_questions: list[Text] = Field(max_length=5)
