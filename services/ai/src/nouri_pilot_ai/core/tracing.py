"""LangSmith tracing policy, applied once per process by main.py."""

import langsmith
from langsmith.anonymizer import create_secret_anonymizer

from nouri_pilot_ai.core.settings import Settings


def configure_tracing(settings: Settings) -> None:
    """Apply the Settings choice in code, overriding env switches such as LANGCHAIN_TRACING_V2.

    shortcut: no shutdown flush yet; call wait_for_all_tracers() in a lifespan once a workflow
    emits traces, or runs finished just before shutdown may be lost.
    """
    api_key = settings.langsmith_api_key
    if not settings.langsmith_tracing or api_key is None:  # Settings rejects tracing without a key.
        langsmith.configure(enabled=False)
        return
    langsmith.configure(
        enabled=True,
        project_name=settings.langsmith_project,
        client=langsmith.Client(
            api_key=api_key.get_secret_value(),
            hide_inputs=settings.langsmith_hide_inputs,
            hide_outputs=settings.langsmith_hide_outputs,
            # Masks detected secrets client-side whenever inputs or outputs are not hidden.
            anonymizer=create_secret_anonymizer(),
        ),
    )
