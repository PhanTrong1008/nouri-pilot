from pydantic import BaseModel, ConfigDict, Field


class ErrorBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(
        description="Stable machine-readable code, e.g. `unauthorized` or `not_found`."
    )
    message: str = Field(description="Human-readable summary. Never echoes request input.")
    request_id: str = Field(description="Same value as the X-Request-Id response header.")


class ErrorResponse(BaseModel):
    """Envelope for every non-2xx response."""

    model_config = ConfigDict(extra="forbid")

    error: ErrorBody
