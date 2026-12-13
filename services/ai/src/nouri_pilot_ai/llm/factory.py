"""Explicit OpenAI chat model construction for future model-backed workflows."""

from langchain_openai import ChatOpenAI

from nouri_pilot_ai.core.settings import Settings

# Pinned, so an ambient OPENAI_BASE_URL, OPENAI_API_BASE or LANGSMITH_GATEWAY setting cannot send
# requests, and the API key, to another host.
OPENAI_BASE_URL = "https://api.openai.com/v1"


class LLMNotConfiguredError(RuntimeError):
    """A model-backed workflow ran without OPENAI_API_KEY and OPENAI_MODEL."""


def create_chat_model(settings: Settings) -> ChatOpenAI:
    """Build the chat model. Construction does no network I/O; the first invoke does."""
    if settings.openai_api_key is None or settings.openai_model is None:
        # Otherwise the SDK raises a vague credentials error, or LangChain silently uses its own
        # default model.
        raise LLMNotConfiguredError(
            "Set OPENAI_API_KEY and OPENAI_MODEL in services/ai/.env to run model-backed workflows"
        )
    # Field names rather than the documented aliases (model, api_key, base_url, timeout), so the
    # pydantic mypy plugin type-checks every argument.
    return ChatOpenAI(
        model_name=settings.openai_model,
        openai_api_key=settings.openai_api_key,
        openai_api_base=OPENAI_BASE_URL,
        use_responses_api=True,  # No heuristic routing to Chat Completions.
        output_version="responses/v1",  # Ignore an ambient LC_OUTPUT_VERSION.
        request_timeout=settings.openai_timeout_seconds,  # LangChain's default: no timeout.
        max_retries=settings.openai_max_retries,
        store=False,  # Responses are stored by default; health-adjacent data opts out.
    )
