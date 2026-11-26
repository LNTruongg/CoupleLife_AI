import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import ValidationError

try:
    from backend.app.api.v1.local_ai_proxy import require_local_ai_service_proxy
    from backend.app.api.v1.route_pois import RoutePoiProxyRoute
    from backend.app.core.config import settings
    from backend.app.schemas.multi_waypoint_routing import (
        MultiWaypointRouteRequest,
        MultiWaypointRouteResponse,
    )
except ImportError:
    from app.api.v1.local_ai_proxy import require_local_ai_service_proxy
    from app.api.v1.route_pois import RoutePoiProxyRoute
    from app.core.config import settings
    from app.schemas.multi_waypoint_routing import (
        MultiWaypointRouteRequest,
        MultiWaypointRouteResponse,
    )


router = APIRouter(
    prefix="/routes",
    tags=["Multi-Waypoint Routing"],
    route_class=RoutePoiProxyRoute,
)

MAX_UPSTREAM_RESPONSE_BYTES = 8 * 1024 * 1024


def require_local_multi_waypoint_proxy(request: Request) -> None:
    require_local_ai_service_proxy(
        request,
        settings=settings,
        enabled_flag="ENABLE_LOCAL_MULTI_WAYPOINT_PROXY",
        proxy_name="Multi-waypoint routing",
    )


@router.post(
    "/multi-waypoint",
    response_model=MultiWaypointRouteResponse,
    summary="Calculate a local development multi-waypoint road route",
    dependencies=[Depends(require_local_multi_waypoint_proxy)],
)
async def calculate_multi_waypoint_route(
    request: MultiWaypointRouteRequest,
) -> MultiWaypointRouteResponse:
    """Local-development-only proxy; this gateway has no user-level authentication."""
    endpoint = (
        f"{settings.AI_SERVICE_URL.rstrip('/')}"
        "/api/internal/route-multi-waypoint"
    )
    headers = {
        "Accept": "application/json",
        "X-Internal-Token": settings.INTERNAL_TOKEN,
    }

    try:
        async with httpx.AsyncClient(
            timeout=settings.MULTI_WAYPOINT_PROXY_TIMEOUT_SECONDS,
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
            detail="AI Service multi-waypoint request timed out.",
        ) from None
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Service multi-waypoint endpoint is unavailable.",
        ) from None

    if upstream.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="AI Service rejected the multi-waypoint request.",
        )
    if upstream.status_code == status.HTTP_404_NOT_FOUND:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No multi-waypoint route is available.",
        )
    if upstream.status_code == status.HTTP_503_SERVICE_UNAVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Service multi-waypoint routing is unavailable.",
        )
    if upstream.status_code == status.HTTP_504_GATEWAY_TIMEOUT:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="AI Service multi-waypoint request timed out.",
        )
    if upstream.status_code != status.HTTP_200_OK:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service multi-waypoint request failed.",
        )
    if len(upstream.content) > MAX_UPSTREAM_RESPONSE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid multi-waypoint response.",
        )

    try:
        response = MultiWaypointRouteResponse.model_validate(upstream.json())
    except (ValueError, ValidationError):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid multi-waypoint response.",
        ) from None

    if (
        response.request_id != request.request_id
        or settings.INTERNAL_TOKEN in response.model_dump_json()
        or len(response.waypoints) != len(request.waypoints)
    ):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid multi-waypoint response.",
        )
    for submitted, resolved in zip(request.waypoints, response.waypoints):
        if (
            resolved.waypoint_id != submitted.waypoint_id
            or resolved.role != submitted.role
            or resolved.original_coordinate != submitted.coordinate
        ):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="AI Service returned an invalid multi-waypoint response.",
            )
    if len(response.legs) != len(request.waypoints) - 1:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid multi-waypoint response.",
        )
    return response
