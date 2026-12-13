from fastapi import APIRouter, Depends, Request

from nouri_pilot_ai import __version__
from nouri_pilot_ai.core.security import require_service_token
from nouri_pilot_ai.core.settings import Settings
from nouri_pilot_ai.schemas.errors import ErrorResponse
from nouri_pilot_ai.schemas.status import ServiceStatus

router = APIRouter(
    prefix="/internal/v1",
    dependencies=[Depends(require_service_token)],
    responses={401: {"model": ErrorResponse, "description": "Missing or invalid service token"}},
)


@router.get("/status")
async def service_status(request: Request) -> ServiceStatus:
    settings: Settings = request.app.state.settings
    return ServiceStatus(
        service="nouri-pilot-ai",
        version=__version__,
        environment=settings.app_env,
        llm_configured=settings.llm_configured,
        tracing_enabled=settings.langsmith_tracing,
    )
