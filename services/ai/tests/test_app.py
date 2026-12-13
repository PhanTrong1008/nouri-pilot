"""HTTP behaviour through the real ASGI app, in process (no server; conftest blocks the network)."""

import hmac
import re

import httpx
import pytest
from fastapi import FastAPI
from pydantic import SecretStr

from nouri_pilot_ai import __version__
from nouri_pilot_ai.app import create_app
from nouri_pilot_ai.core.settings import AppEnv, Settings
from nouri_pilot_ai.schemas.errors import ErrorResponse
from nouri_pilot_ai.schemas.health import HealthResponse
from nouri_pilot_ai.schemas.status import ServiceStatus

STATUS_PATH = "/internal/v1/status"
GENERATED_REQUEST_ID = re.compile(r"[0-9a-f]{32}")
# Fixture values (34 characters), not real secrets.
OLD_TOKEN = "old-service-token-0123456789abcdef"
NEW_TOKEN = "new-service-token-0123456789abcdef"


def client_for(app: FastAPI, *, raise_app_exceptions: bool = True) -> httpx.AsyncClient:
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=raise_app_exceptions)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


def assert_error(response: httpx.Response, status_code: int, code: str) -> ErrorResponse:
    assert response.status_code == status_code
    body = ErrorResponse.model_validate(response.json())
    assert body.error.code == code
    assert body.error.request_id == response.headers["x-request-id"]
    return body


async def test_health_is_ok_and_mints_a_request_id(settings: Settings) -> None:
    async with client_for(create_app(settings)) as client:
        response = await client.get("/health")

    assert response.status_code == 200
    assert HealthResponse.model_validate(response.json()) == HealthResponse(status="ok")
    assert GENERATED_REQUEST_ID.fullmatch(response.headers["x-request-id"])


async def test_safe_incoming_request_id_is_echoed(settings: Settings) -> None:
    async with client_for(create_app(settings)) as client:
        response = await client.get("/health", headers={"X-Request-Id": "hono-req_42="})

    assert response.headers["x-request-id"] == "hono-req_42="


@pytest.mark.parametrize("unsafe_id", ["has space", "a;b", "x" * 256])
async def test_unsafe_incoming_request_id_is_replaced(settings: Settings, unsafe_id: str) -> None:
    async with client_for(create_app(settings)) as client:
        response = await client.get("/health", headers={"X-Request-Id": unsafe_id})

    assert GENERATED_REQUEST_ID.fullmatch(response.headers["x-request-id"])


@pytest.mark.parametrize(
    "authorization",
    [None, "Bearer not-the-service-token-0123456789", "Bearer ", "Basic {token}"],
    ids=["missing", "wrong-token", "empty-credentials", "basic-scheme-with-right-token"],
)
async def test_status_requires_the_service_token(
    settings: Settings, authorization: str | None
) -> None:
    token = settings.ai_service_token.get_secret_value()
    headers = {} if authorization is None else {"Authorization": authorization.format(token=token)}
    async with client_for(create_app(settings)) as client:
        response = await client.get(STATUS_PATH, headers=headers)

    assert_error(response, 401, "unauthorized")
    assert response.headers["www-authenticate"] == "Bearer"
    assert token not in response.text


@pytest.mark.parametrize(
    ("presented", "status_code"),
    [
        (OLD_TOKEN, 200),
        (NEW_TOKEN, 200),
        ("not-the-service-token-0123456789", 401),
        (f"{OLD_TOKEN},{NEW_TOKEN}", 401),
    ],
    ids=["old", "new", "wrong-token", "raw-env-value"],
)
async def test_rotation_accepts_old_and_new_and_compares_both(
    monkeypatch: pytest.MonkeyPatch, presented: str, status_code: int
) -> None:
    rotating = SecretStr(f"{OLD_TOKEN},{NEW_TOKEN}")
    settings = Settings(_env_file=None, app_env="test", ai_service_token=rotating)
    compared: list[bytes] = []
    compare_digest = hmac.compare_digest

    def recording_compare_digest(given: bytes, accepted: bytes) -> bool:
        compared.append(accepted)
        return compare_digest(given, accepted)

    monkeypatch.setattr(hmac, "compare_digest", recording_compare_digest)
    async with client_for(create_app(settings)) as client:
        response = await client.get(STATUS_PATH, headers={"Authorization": f"Bearer {presented}"})

    assert response.status_code == status_code
    # Both slots are compared even when the first matches, so timing cannot reveal which matched.
    assert compared == [OLD_TOKEN.encode(), NEW_TOKEN.encode()]


@pytest.mark.parametrize(
    ("openai_api_key", "openai_model", "llm_configured"),
    [
        (None, None, False),
        (SecretStr("sk-test-fixture"), None, False),
        (SecretStr("sk-test-fixture"), "test-model", True),
    ],
    ids=["unset", "key-only", "key-and-model"],
)
async def test_status_reports_configuration(
    settings: Settings,
    openai_api_key: SecretStr | None,
    openai_model: str | None,
    llm_configured: bool,
) -> None:
    settings = settings.model_copy(
        update={"openai_api_key": openai_api_key, "openai_model": openai_model}
    )
    token = settings.ai_service_token.get_secret_value()
    async with client_for(create_app(settings)) as client:
        response = await client.get(STATUS_PATH, headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 200
    assert ServiceStatus.model_validate(response.json()) == ServiceStatus(
        service="nouri-pilot-ai",
        version=__version__,
        environment="test",
        llm_configured=llm_configured,
        tracing_enabled=False,
    )


async def test_unknown_route_uses_the_error_envelope(settings: Settings) -> None:
    async with client_for(create_app(settings)) as client:
        response = await client.get("/does-not-exist")

    assert_error(response, 404, "not_found")


async def test_wrong_method_keeps_the_allow_header(settings: Settings) -> None:
    async with client_for(create_app(settings)) as client:
        response = await client.post("/health")

    assert_error(response, 405, "method_not_allowed")
    assert response.headers["allow"] == "GET"


async def test_validation_errors_never_echo_input(settings: Settings) -> None:
    app = create_app(settings)

    @app.get("/test-only/items")
    async def list_test_items(limit: int) -> dict[str, int]:
        return {"limit": limit}

    async with client_for(app) as client:
        response = await client.get("/test-only/items", params={"limit": "private-input"})

    assert_error(response, 422, "validation_failed")
    assert "private-input" not in response.text


async def test_unhandled_errors_return_a_generic_500(
    settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    app = create_app(settings)

    @app.get("/test-only/boom")
    async def boom() -> None:
        raise RuntimeError("internal detail")

    # Starlette re-raises after sending the 500 (so servers can log it); test the response only.
    async with client_for(app, raise_app_exceptions=False) as client:
        response = await client.get("/test-only/boom", headers={"X-Request-Id": "req-500"})

    body = assert_error(response, 500, "internal_error")
    assert body.error.request_id == "req-500"
    assert "internal detail" not in response.text
    assert "Traceback" not in response.text
    assert "request_id=req-500" in caplog.text


@pytest.mark.parametrize(("app_env", "status_code"), [("test", 200), ("production", 404)])
async def test_docs_and_schema_are_hidden_in_production(
    settings: Settings, app_env: AppEnv, status_code: int
) -> None:
    app = create_app(settings.model_copy(update={"app_env": app_env}))
    async with client_for(app) as client:
        for path in ("/internal/docs", "/internal/openapi.json"):
            assert (await client.get(path)).status_code == status_code
