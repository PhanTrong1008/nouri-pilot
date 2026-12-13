"""Exception handlers that render every error as ErrorResponse."""

import logging
from collections.abc import Mapping

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from nouri_pilot_ai.core.request_id import get_request_id
from nouri_pilot_ai.schemas.errors import ErrorBody, ErrorResponse

logger = logging.getLogger(__name__)

_CODES_BY_STATUS = {401: "unauthorized", 404: "not_found", 405: "method_not_allowed"}


def _error_response(
    request: Request,
    status_code: int,
    code: str,
    message: str,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    error = ErrorBody(code=code, message=message, request_id=get_request_id(request))
    return JSONResponse(
        ErrorResponse(error=error).model_dump(), status_code=status_code, headers=headers
    )


async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    """Router 404/405 and our own HTTPExceptions (FastAPI's subclasses Starlette's)."""
    code = _CODES_BY_STATUS.get(exc.status_code, "http_error")
    # exc.headers carries WWW-Authenticate on 401 and Allow on 405.
    return _error_response(request, exc.status_code, code, str(exc.detail), exc.headers)


async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    # exc.errors() contains the raw input values, so none of it reaches the client.
    return _error_response(request, 422, "validation_failed", "Request validation failed")


async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    request_id = get_request_id(request)
    logger.error("Unhandled error (request_id=%s)", request_id, exc_info=exc)
    # Starlette runs this handler outside all user middleware, so set the header here.
    return _error_response(
        request, 500, "internal_error", "Internal server error", {"X-Request-Id": request_id}
    )
