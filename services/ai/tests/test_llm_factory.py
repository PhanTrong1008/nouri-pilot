"""ChatOpenAI construction is explicit and offline (conftest blocks the network)."""

import pytest
from langchain_core.messages import HumanMessage
from pydantic import SecretStr

from nouri_pilot_ai.core.settings import Settings
from nouri_pilot_ai.llm.factory import LLMNotConfiguredError, create_chat_model

API_KEY = SecretStr("sk-test-fixture")  # Fixture value; nothing is sent anywhere.


@pytest.mark.parametrize(
    ("openai_api_key", "openai_model"),
    [(None, None), (API_KEY, None), (None, "test-model")],
    ids=["unset", "key-only", "model-only"],
)
def test_unconfigured_model_raises_a_clear_error(
    settings: Settings, openai_api_key: SecretStr | None, openai_model: str | None
) -> None:
    settings = settings.model_copy(
        update={"openai_api_key": openai_api_key, "openai_model": openai_model}
    )

    with pytest.raises(LLMNotConfiguredError, match="OPENAI_API_KEY and OPENAI_MODEL"):
        create_chat_model(settings)


def test_configured_model_uses_the_responses_api_with_explicit_limits(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Each of these would otherwise reroute requests, and the API key, to another host.
    monkeypatch.setenv("OPENAI_BASE_URL", "https://proxy.invalid/v1")
    monkeypatch.setenv("OPENAI_API_BASE", "https://proxy.invalid/v1")
    monkeypatch.setenv("LANGSMITH_GATEWAY", "true")
    settings = settings.model_copy(
        update={
            "openai_api_key": API_KEY,
            "openai_model": "test-model",
            "openai_timeout_seconds": 12.5,
            "openai_max_retries": 1,
        }
    )

    llm = create_chat_model(settings)

    assert llm.use_responses_api is True
    assert llm.output_version == "responses/v1"
    assert str(llm.root_client.base_url) == "https://api.openai.com/v1/"
    assert str(llm.root_async_client.base_url) == "https://api.openai.com/v1/"
    assert llm.request_timeout == 12.5
    assert llm.max_retries == 1
    # The request body the model would send, built offline.
    payload = llm._get_request_payload([HumanMessage("two eggs and toast")])
    assert payload["model"] == "test-model"
    assert payload["store"] is False
    assert {"temperature", "top_p"}.isdisjoint(payload)
