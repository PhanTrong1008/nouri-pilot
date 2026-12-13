from fastapi import APIRouter

from nouri_pilot_ai.schemas.health import HealthResponse

router = APIRouter()


@router.get("/health")
async def health() -> HealthResponse:
    """Liveness only, unauthenticated. Never depends on OpenAI, LangSmith or any other service."""
    return HealthResponse(status="ok")
