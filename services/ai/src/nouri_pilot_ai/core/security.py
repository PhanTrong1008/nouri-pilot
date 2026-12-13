"""Service authentication: the Hono API sends `Authorization: Bearer <AI_SERVICE_TOKEN>`."""

import hmac
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from nouri_pilot_ai.core.settings import Settings

# auto_error=False: a missing header, another scheme and empty credentials all return None, so
# every failure below gets the same 401 envelope instead of FastAPI's default body.
_service_token = HTTPBearer(
    auto_error=False,
    scheme_name="ServiceToken",
    description="Shared AI_SERVICE_TOKEN, held only by the Hono API.",
)


async def require_service_token(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_service_token)],
) -> None:
    settings: Settings = request.app.state.settings
    matched = False
    if credentials is not None:
        presented = credentials.credentials.encode()
        for accepted in settings.service_tokens:
            # `|=`, not `or` or any(): every accepted token is compared, so while rotating the
            # response time does not reveal which one matched.
            matched |= hmac.compare_digest(presented, accepted.encode())
    if not matched:
        raise HTTPException(
            status_code=401,
            detail="Missing or invalid service token",
            headers={"WWW-Authenticate": "Bearer"},
        )
