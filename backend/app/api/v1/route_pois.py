from collections.abc import Awaitable, Callable

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from fastapi.routing import APIRoute
from pydantic import ValidationError

try:
    from backend.app.core.config import settings
    from backend.app.api.v1.local_ai_proxy import require_local_ai_service_proxy
    from backend.app.schemas.route_pois import (
        RoutePoiDiscoveryRequest,
        RoutePoiDiscoveryResponse,
    )
except ImportError:
    from app.core.config import settings
    from app.api.v1.local_ai_proxy import require_local_ai_service_proxy
    from app.schemas.route_pois import RoutePoiDiscoveryRequest, RoutePoiDiscoveryResponse


class RoutePoiProxyRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        route_handler = super().get_route_handler()

        async def handle_request(request: Request) -> Response:
            try:
                return await route_handler(request)
            except RequestValidationError as error:
                details = [
                    {
                        key: validation_error[key]
                        for key in ("loc", "msg", "type")
                        if key in validation_error
                    }
                    for validation_error in error.errors()
                ]
                return JSONResponse(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    content={"detail": details},
                )

        return handle_request


router = APIRouter(
    prefix="/route-pois",
    tags=["Route POI Discovery"],
    route_class=RoutePoiProxyRoute,
)


def require_local_route_poi_proxy(request: Request) -> None:
    require_local_ai_service_proxy(
        request,
        settings=settings,
        enabled_flag="ENABLE_LOCAL_ROUTE_POI_PROXY",
        proxy_name="Route-POI",
    )


@router.post(
    "",
    response_model=RoutePoiDiscoveryResponse,
    dependencies=[Depends(require_local_route_poi_proxy)],
)
async def discover_route_pois(
    request: RoutePoiDiscoveryRequest,
) -> RoutePoiDiscoveryResponse:
    endpoint = f"{settings.AI_SERVICE_URL.rstrip('/')}/api/internal/route-pois"
    headers = {
        "Accept": "application/json",
        "X-Internal-Token": settings.INTERNAL_TOKEN,
    }

    try:
        async with httpx.AsyncClient(
            timeout=settings.ROUTE_POI_PROXY_TIMEOUT_SECONDS,
            trust_env=False,
            follow_redirects=False,
        ) as client:
            upstream = await client.post(
                endpoint,
                json=request.model_dump(mode="json", exclude_none=True),
                headers=headers,
            )
    except httpx.TimeoutException:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="AI Service route-POI request timed out.",
        ) from None
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Service route-POI endpoint is unavailable.",
        ) from None

    if upstream.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="AI Service rejected the route-POI request.",
        )
    if upstream.status_code == status.HTTP_503_SERVICE_UNAVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Service route-POI ranking is unavailable.",
        )
    if upstream.status_code == status.HTTP_504_GATEWAY_TIMEOUT:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="AI Service route-POI request timed out.",
        )
    if upstream.status_code != status.HTTP_200_OK:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service route-POI request failed.",
        )

    try:
        response = RoutePoiDiscoveryResponse.model_validate(upstream.json())
    except (ValueError, ValidationError):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid route-POI response.",
        ) from None
    if settings.INTERNAL_TOKEN in response.model_dump_json():
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid route-POI response.",
        )
    return response
