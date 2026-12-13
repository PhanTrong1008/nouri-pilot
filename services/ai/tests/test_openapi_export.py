"""The OpenAPI contract that services/api generates its AI client types from."""

import json
from pathlib import Path

import pytest

from export_openapi import main, render_openapi


def test_render_is_deterministic() -> None:
    assert render_openapi() == render_openapi()


def test_export_ignores_unrelated_environment(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Values that would make get_settings() fail must not affect the contract export.
    monkeypatch.setenv("PORT", "not-a-port")
    monkeypatch.setenv("AI_SERVICE_TOKEN", "short")
    monkeypatch.setenv("LANGSMITH_TRACING", "true")
    monkeypatch.setenv("DATABASE_URL", "postgresql://fixture@db/app")

    assert main([str(tmp_path / "ai.openapi.json")]) == 0


def test_contract_describes_the_authenticated_status_route() -> None:
    schema = json.loads(render_openapi())
    status = schema["paths"]["/internal/v1/status"]["get"]
    responses = status["responses"]

    assert status["operationId"] == "service_status"
    assert status["security"] == [{"ServiceToken": []}]
    assert responses["200"]["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/ServiceStatus"
    }
    assert responses["401"]["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/ErrorResponse"
    }
    assert schema["components"]["securitySchemes"]["ServiceToken"]["scheme"] == "bearer"
    assert {"ServiceStatus", "ErrorResponse"} <= schema["components"]["schemas"].keys()
    assert "security" not in schema["paths"]["/health"]["get"]


def test_cli_writes_and_checks_without_env_or_dotenv(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.chdir(tmp_path)  # No .env here, and conftest already cleared the environment.
    output = tmp_path / "ai.openapi.json"

    assert main([str(output)]) == 0
    assert main([str(output), "--check"]) == 0

    output.write_text("{}\n")
    assert main([str(output), "--check"]) == 1
    assert output.read_text() == "{}\n"  # --check never writes.
    assert "is stale: run `just contracts-generate`" in capsys.readouterr().err
