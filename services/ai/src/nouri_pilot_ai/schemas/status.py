from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from nouri_pilot_ai.core.settings import AppEnv


class ServiceStatus(BaseModel):
    """Service metadata for the Hono API. Reported from configuration only; no network calls."""

    model_config = ConfigDict(extra="forbid")

    service: Literal["nouri-pilot-ai"]
    version: str
    environment: AppEnv
    llm_configured: bool = Field(
        description="OPENAI_API_KEY and OPENAI_MODEL are set. Not verified against OpenAI."
    )
    tracing_enabled: bool
