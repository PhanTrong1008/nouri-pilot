"""Settings validation: what stops the service from starting."""

from pathlib import Path

import pytest
from dotenv import dotenv_values
from pydantic import SecretStr, ValidationError

from nouri_pilot_ai.core.settings import API_OWNED_CREDENTIALS, Settings, get_settings

# Fixture values, not real secrets.
TOKEN = "t" * 32
OLD_TOKEN = "o" * 32
NEW_TOKEN = "n" * 32
SENTINEL = "postgresql://user:sentinel-must-not-print@db/app"

ENV_EXAMPLE = Path(__file__).resolve().parents[1] / ".env.example"


@pytest.mark.parametrize("env_value", [None, ""], ids=["unset", "empty-like-env-example"])
def test_service_token_is_required(monkeypatch: pytest.MonkeyPatch, env_value: str | None) -> None:
    if env_value is not None:
        monkeypatch.setenv("AI_SERVICE_TOKEN", env_value)
    # This error covers the whole input; without hide_input_in_errors it would print every value.
    monkeypatch.setenv("OPENAI_API_KEY", "sk-sentinel-must-not-print")

    with pytest.raises(ValidationError, match="run `just setup`") as error:
        Settings(_env_file=None)
    assert "sk-sentinel" not in str(error.value)


def test_service_token_needs_32_characters_and_is_never_echoed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AI_SERVICE_TOKEN", "s" * 31)
    with pytest.raises(ValidationError, match="at least 32 characters per token") as error:
        Settings(_env_file=None)
    assert "s" * 31 not in str(error.value)
    with pytest.raises(ValidationError, match="at least 32"):
        Settings(_env_file=None, ai_service_token=SecretStr("s" * 31))

    monkeypatch.setenv("AI_SERVICE_TOKEN", "s" * 32)
    assert Settings(_env_file=None).service_tokens == ["s" * 32]


def test_two_comma_separated_tokens_are_accepted_while_rotating(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AI_SERVICE_TOKEN", f"{OLD_TOKEN}, {NEW_TOKEN}")

    assert Settings(_env_file=None).service_tokens == [OLD_TOKEN, NEW_TOKEN]


@pytest.mark.parametrize(
    ("value", "rule"),
    [
        (f"{OLD_TOKEN},{NEW_TOKEN},{TOKEN}", "at most two comma-separated tokens"),
        (f"{OLD_TOKEN},{'n' * 31}", "at least 32 characters per token"),
        (f"{OLD_TOKEN},", "at least 32 characters per token"),
    ],
    ids=["three-tokens", "short-second-token", "empty-second-token"],
)
def test_invalid_rotation_values_are_rejected_without_echo(
    monkeypatch: pytest.MonkeyPatch, value: str, rule: str
) -> None:
    monkeypatch.setenv("AI_SERVICE_TOKEN", value)

    with pytest.raises(ValidationError, match=rule) as error:
        Settings(_env_file=None)
    assert OLD_TOKEN not in str(error.value)


def test_empty_env_values_are_ignored(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_SERVICE_TOKEN", TOKEN)
    for name in ("PORT", "OPENAI_MODEL", "OPENAI_TIMEOUT_SECONDS", "LANGSMITH_TRACING"):
        monkeypatch.setenv(name, "")

    settings = Settings(_env_file=None)

    assert settings.port == 8000
    assert settings.openai_model is None
    assert settings.openai_timeout_seconds == 30
    assert settings.langsmith_tracing is False


def test_tracing_without_an_api_key_is_rejected() -> None:
    with pytest.raises(ValidationError, match="LANGSMITH_API_KEY"):
        Settings(_env_file=None, ai_service_token=SecretStr(TOKEN), langsmith_tracing=True)


def test_get_settings_reads_dotenv_from_the_working_directory(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Unknown keys must not crash startup when the .env holds more than this service reads.
    (tmp_path / ".env").write_text(f"AI_SERVICE_TOKEN={TOKEN}\nUNRELATED_KEY=1\nPORT=18000\n")
    monkeypatch.chdir(tmp_path)

    settings = get_settings()

    assert settings.ai_service_token.get_secret_value() == TOKEN
    assert settings.port == 18000


@pytest.mark.parametrize("source", ["environment", "dotenv"])
def test_api_owned_credentials_stop_startup_by_name_never_by_value(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, source: str
) -> None:
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("AI_SERVICE_TOKEN", TOKEN)
    if source == "environment":
        for name in API_OWNED_CREDENTIALS:
            monkeypatch.setenv(name, SENTINEL)
    else:
        lines = "".join(f"{name}={SENTINEL}\n" for name in API_OWNED_CREDENTIALS)
        (tmp_path / ".env").write_text(lines)

    with pytest.raises(RuntimeError, match=r"docs/architecture\.md") as error:
        get_settings()
    message = str(error.value)
    assert [name for name in API_OWNED_CREDENTIALS if name not in message] == []
    assert "sentinel" not in message


def test_empty_api_owned_credentials_count_as_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env").write_text(f"AI_SERVICE_TOKEN={TOKEN}\nDATABASE_URL=\nUSDA_API_KEY\n")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "")

    assert get_settings().service_tokens == [TOKEN]


def test_env_example_lists_exactly_the_settings_and_parses(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assert set(dotenv_values(ENV_EXAMPLE)) == {name.upper() for name in Settings.model_fields}

    # The example leaves AI_SERVICE_TOKEN empty for `just setup` to fill; the rest must validate.
    monkeypatch.setenv("AI_SERVICE_TOKEN", TOKEN)
    settings = Settings(_env_file=ENV_EXAMPLE)
    assert settings.api_base_url is not None  # Read from the example, not a default.
