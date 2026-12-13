"""Service settings from the process environment and ./.env in the working directory."""

import os
from typing import Any, Literal, Self

from dotenv import dotenv_values
from pydantic import AnyHttpUrl, Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

AppEnv = Literal["development", "test", "production"]

ENV_FILE = ".env"
MIN_SERVICE_TOKEN_LENGTH = 32

# Owned by the Hono API (database, Supabase admin, food providers). This service never touches the
# database or the providers, so get_settings() refuses to start while any of these is set.
API_OWNED_CREDENTIALS = (
    "DATABASE_URL",
    "DATABASE_MIGRATION_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_SECRET_KEY",
    "USDA_API_KEY",
)


def _split_service_tokens(value: str) -> list[str]:
    # One token, or "old,new" while rotating. Bearer tokens never contain commas (RFC 6750).
    return [token.strip() for token in value.split(",")]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_ignore_empty=True,
        extra="ignore",
        # Validation errors would otherwise print the raw input, including secrets.
        hide_input_in_errors=True,
    )

    app_env: AppEnv = "development"
    host: str = "127.0.0.1"
    port: int = Field(default=8000, ge=1, le=65535)

    # Reserved for future allowlisted tool callbacks into the Hono API. AnyHttpUrl adds a trailing
    # slash to host-only URLs and is not a str: use str(url) and avoid double slashes when joining.
    api_base_url: AnyHttpUrl | None = None

    # Shared with services/api: one token, or two comma-separated tokens (old,new) while rotating.
    # Each needs MIN_SERVICE_TOKEN_LENGTH characters (checked below); no development bypass.
    ai_service_token: SecretStr

    openai_api_key: SecretStr | None = None
    # No default model: choosing one is a deliberate project decision.
    openai_model: str | None = None
    openai_timeout_seconds: float = Field(default=30, gt=0, le=120)
    openai_max_retries: int = Field(default=2, ge=0, le=5)

    langsmith_tracing: bool = False
    langsmith_api_key: SecretStr | None = None
    langsmith_project: str | None = None
    langsmith_hide_inputs: bool = True
    langsmith_hide_outputs: bool = True

    @model_validator(mode="before")
    @classmethod
    def _check_service_token(cls, data: Any) -> Any:
        # Before field validation, so a missing or short token gets one actionable message.
        token = data.get("ai_service_token") if isinstance(data, dict) else None
        if isinstance(token, SecretStr):
            token = token.get_secret_value()
        tokens = _split_service_tokens(token) if isinstance(token, str) else []
        if len(tokens) > 2:
            raise ValueError(
                "AI_SERVICE_TOKEN holds at most two comma-separated tokens (old,new while rotating)"
            )
        if not tokens or any(len(part) < MIN_SERVICE_TOKEN_LENGTH for part in tokens):
            raise ValueError(
                f"AI_SERVICE_TOKEN must be at least {MIN_SERVICE_TOKEN_LENGTH} characters per "
                "token: run `just setup` to generate the token shared with services/api"
            )
        return data

    @model_validator(mode="after")
    def _tracing_requires_api_key(self) -> Self:
        if self.langsmith_tracing and self.langsmith_api_key is None:
            raise ValueError("LANGSMITH_TRACING=true requires LANGSMITH_API_KEY")
        return self

    @property
    def llm_configured(self) -> bool:
        """OPENAI_API_KEY and OPENAI_MODEL are both set. Nothing is verified against OpenAI."""
        return self.openai_api_key is not None and self.openai_model is not None

    @property
    def service_tokens(self) -> list[str]:
        """Every accepted service token: one, or old and new while rotating."""
        return _split_service_tokens(self.ai_service_token.get_secret_value())


def get_settings() -> Settings:
    """Load settings for the running service; create_app() and the contract export never call it.

    Raises RuntimeError when an API-owned credential is set, and pydantic.ValidationError for
    invalid values. Neither message contains a value.
    """
    # Settings ignores unknown keys, so look in both of its sources explicitly. Empty values count
    # as unset, as they do for Settings (env_ignore_empty).
    dotenv = dotenv_values(ENV_FILE)
    found = [name for name in API_OWNED_CREDENTIALS if os.environ.get(name) or dotenv.get(name)]
    if found:
        raise RuntimeError(
            f"Refusing to start: found API-owned credentials ({', '.join(found)}). The AI service "
            "never holds database or provider credentials; remove them from its environment and "
            ".env (see docs/architecture.md#configuration-boundaries)."
        )
    return Settings()
