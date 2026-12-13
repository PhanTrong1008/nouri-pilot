"""Request correlation via X-Request-Id, shared with the Hono API."""

import re
import uuid

from starlette.datastructures import MutableHeaders
from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

# Same rule as Hono's requestId middleware, so ids forwarded by the API propagate unchanged.
_SAFE_REQUEST_ID = re.compile(r"[A-Za-z0-9_=-]{1,255}")


class RequestIdMiddleware:
    """Pure ASGI middleware: reuse a safe incoming X-Request-Id or mint one, and echo it."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        incoming = next(
            (
                value.decode("latin-1")
                for name, value in scope["headers"]
                if name == b"x-request-id"
            ),
            "",
        )
        request_id = incoming if _SAFE_REQUEST_ID.fullmatch(incoming) else uuid.uuid4().hex
        scope.setdefault("state", {})["request_id"] = request_id

        async def send_with_request_id(message: Message) -> None:
            if message["type"] == "http.response.start":
                # ASGI allows a response start without headers.
                message.setdefault("headers", [])
                MutableHeaders(scope=message)["X-Request-Id"] = request_id
            await send(message)

        await self.app(scope, receive, send_with_request_id)


def get_request_id(request: Request) -> str:
    # The fallback only matters if the middleware is missing; never fail while reporting an error.
    return str(getattr(request.state, "request_id", "unknown"))
