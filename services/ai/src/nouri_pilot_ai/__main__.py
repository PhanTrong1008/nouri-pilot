"""`python -m nouri_pilot_ai`: run uvicorn, reloading on code changes in development."""

from pathlib import Path

import uvicorn

from nouri_pilot_ai.core.settings import get_settings

settings = get_settings()
reload = settings.app_env == "development"
uvicorn.run(
    "nouri_pilot_ai.main:app",
    host=settings.host,
    port=settings.port,
    reload=reload,
    # uvicorn logs a warning when reload_dirs is set without reload.
    reload_dirs=[str(Path(__file__).parent)] if reload else None,
    timeout_graceful_shutdown=20,
)
