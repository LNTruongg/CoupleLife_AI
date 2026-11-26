from collections.abc import Awaitable, Callable

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import JSONResponse, Response
from fastapi.routing import APIRoute
from pydantic import ValidationError

try:
    from backend.app.api.v1.local_ai_proxy import require_local_ai_service_proxy
    from backend.app.api.v1.route_pois import RoutePoiProxyRoute
    from backend.app.core.config import settings
    from backend.app.schemas.routing import RouteRequest, RouteResponse
except ImportError:
    from app.api.v1.local_ai_proxy import require_local_ai_service_proxy
    from app.api.v1.route_pois import RoutePoiProxyRoute
    from app.core.config import settings
    from app.schemas.routing import RouteRequest, RouteResponse


MAX_ROUTE_REQUEST_BYTES = 16 * 1024
MAX_UPSTREAM_RESPONSE_BYTES = 8 * 1024 * 1024


class RoutingProxyRoute(RoutePoiProxyRoute):
    """Apply a raw body bound before FastAPI parses the public route request."""

    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        route_handler = super().get_route_handler()

        async def handle_request(request: Request) -> Response:
            content_length = request.headers.get("content-length")
            if content_length is not None:
                try:
                    if int(content_length) > MAX_ROUTE_REQUEST_BYTES:
                        return JSONResponse(
                            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                            content={"detail": "Route request is too large."},
                        )
                except ValueError:
                    return JSONResponse(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        content={"detail": "Route request content length is invalid."},
                    )

            if len(await request.body()) > MAX_ROUTE_REQUEST_BYTES:
                return JSONResponse(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    content={"detail": "Route request is too large."},
                )
            return await route_handler(request)

        return handle_request


router = APIRouter(
    prefix="/routes",
    tags=["Routing"],
    route_class=RoutingProxyRoute,
)


def require_local_route_proxy(request: Request) -> None:
    require_local_ai_service_proxy(
        request,
        settings=settings,
        enabled_flag="ENABLE_LOCAL_ROUTE_PROXY",
        proxy_name="Routing",
    )


@router.post(
    "",
    response_model=RouteResponse,
    summary="Calculate a local development A-to-B road route",
    dependencies=[Depends(require_local_route_proxy)],
)
async def calculate_route(request: RouteRequest) -> RouteResponse:
    """Proxy a validated A-to-B request to the fixed internal AI Service route."""
    endpoint = f"{settings.AI_SERVICE_URL.rstrip('/')}/api/internal/route"
    headers = {
        "Accept": "application/json",
        "X-Internal-Token": settings.INTERNAL_TOKEN,
    }

    try:
        async with httpx.AsyncClient(
            timeout=settings.ROUTE_PROXY_TIMEOUT_SECONDS,
            trust_env=False,
            follow_redirects=False,
        ) as client:
            upstream = await client.post(
                endpoint,
                json=request.model_dump(mode="json"),
                headers=headers,
            )
    except httpx.TimeoutException:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="AI Service route request timed out.",
        ) from None
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Service route endpoint is unavailable.",
        ) from None

    if upstream.status_code == status.HTTP_404_NOT_FOUND:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No road route is available.",
        )
    if upstream.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="AI Service rejected the route request.",
        )
    if upstream.status_code == status.HTTP_503_SERVICE_UNAVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Service routing is unavailable.",
        )
    if upstream.status_code == status.HTTP_504_GATEWAY_TIMEOUT:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="AI Service route request timed out.",
        )
    if upstream.status_code != status.HTTP_200_OK:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service route request failed.",
        )
    if len(upstream.content) > MAX_UPSTREAM_RESPONSE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid route response.",
        )

    try:
        response = RouteResponse.model_validate(upstream.json())
    except (ValueError, ValidationError):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid route response.",
        ) from None

    if (
        response.origin != request.origin
        or response.destination != request.destination
        or (
            bool(settings.INTERNAL_TOKEN)
            and settings.INTERNAL_TOKEN in response.model_dump_json()
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid route response.",
        )
    return response
