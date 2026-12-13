"""ASGI entry point (`nouri_pilot_ai.main:app`). Importing it validates settings and fails fast."""

from nouri_pilot_ai.app import create_app
from nouri_pilot_ai.core.settings import get_settings
from nouri_pilot_ai.core.tracing import configure_tracing

settings = get_settings()
configure_tracing(settings)
app = create_app(settings)
