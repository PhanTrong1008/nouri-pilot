from typing import Literal

from pydantic import BaseModel, ConfigDict


class HealthResponse(BaseModel):
    """Process liveness. No dependency is checked."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"]
