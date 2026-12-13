"""Hermetic tests: no developer environment, no .env files, no network."""

import os
import socket
from pathlib import Path
from typing import NoReturn

import pytest
from pydantic import SecretStr

from nouri_pilot_ai.core.settings import API_OWNED_CREDENTIALS, Settings

# pydantic-settings matches env names case-insensitively, so compare lowercased names.
_SERVICE_ENV_NAMES = {name.lower() for name in (*Settings.model_fields, *API_OWNED_CREDENTIALS)}
_LEAKY_ENV_PREFIXES = ("langsmith_", "langchain_", "openai_")


@pytest.fixture(autouse=True)
def _hermetic_env(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    # An empty working directory, so nothing can read the developer's services/ai/.env.
    monkeypatch.chdir(tmp_path)
    for name in list(os.environ):
        lowered = name.lower()
        if lowered in _SERVICE_ENV_NAMES or lowered.startswith(_LEAKY_ENV_PREFIXES):
            monkeypatch.delenv(name)


@pytest.fixture(autouse=True)
def _no_network(monkeypatch: pytest.MonkeyPatch) -> None:
    """Any attempt to reach OpenAI, LangSmith or another host fails the test."""

    def refuse(*_args: object, **_kwargs: object) -> NoReturn:
        raise RuntimeError("network access is disabled in tests")

    monkeypatch.setattr(socket.socket, "connect", refuse)
    monkeypatch.setattr(socket, "getaddrinfo", refuse)


@pytest.fixture
def settings() -> Settings:
    # Fixture token (35 characters), not a real secret.
    token = SecretStr("test-service-token-0123456789abcdef")
    return Settings(_env_file=None, app_env="test", ai_service_token=token)
