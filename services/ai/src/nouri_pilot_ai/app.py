from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from nouri_pilot_ai import __version__
from nouri_pilot_ai.api import health, internal
from nouri_pilot_ai.core.errors import (
    http_exception_handler,
    unhandled_exception_handler,
    validation_exception_handler,
)
from nouri_pilot_ai.core.request_id import RequestIdMiddleware
from nouri_pilot_ai.core.settings import Settings


def create_app(settings: Settings) -> FastAPI:
    """Build the ASGI app. Pure: no env reads, no network, no global side effects.

    No CORS: only the Hono API calls this service, never a browser.
    """
    docs_enabled = settings.app_env != "production"
    app = FastAPI(
        title="NouriPilot AI service (internal)",
        version=__version__,
        docs_url="/internal/docs" if docs_enabled else None,
        redoc_url=None,
        openapi_url="/internal/openapi.json" if docs_enabled else None,
        # operationId = function name: stable for generated clients (one method per route).
        generate_unique_id_function=lambda route: route.name,
        exception_handlers={
            StarletteHTTPException: http_exception_handler,
            RequestValidationError: validation_exception_handler,
            Exception: unhandled_exception_handler,
        },
    )
    app.state.settings = settings
    app.add_middleware(RequestIdMiddleware)
    app.include_router(health.router)
    app.include_router(internal.router)
    return app
