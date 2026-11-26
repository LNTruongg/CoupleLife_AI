import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import ValidationError

try:
    from backend.app.core.config import settings
    from backend.app.api.v1.local_ai_proxy import require_local_ai_service_proxy
    from backend.app.schemas.google_places import (
        GooglePlaceResolutionRequest,
        GooglePlaceResolutionResponse,
    )
except ImportError:
    from app.core.config import settings
    from app.api.v1.local_ai_proxy import require_local_ai_service_proxy
    from app.schemas.google_places import (
        GooglePlaceResolutionRequest,
        GooglePlaceResolutionResponse,
    )


router = APIRouter(prefix="/google-places", tags=["Google Places Identity"])


def require_local_google_places_proxy(request) -> None:
    require_local_ai_service_proxy(
        request,
        settings=settings,
        enabled_flag="ENABLE_LOCAL_ROUTE_POI_PROXY",
        proxy_name="Google Places",
    )


@router.post(
    "/resolve-selected",
    response_model=GooglePlaceResolutionResponse,
    dependencies=[Depends(require_local_google_places_proxy)],
)
async def resolve_selected_google_places(
    request: GooglePlaceResolutionRequest,
) -> GooglePlaceResolutionResponse:
    endpoint = f"{settings.AI_SERVICE_URL.rstrip('/')}/api/internal/google-places/resolve-selected"
    try:
        async with httpx.AsyncClient(
            timeout=10.0, trust_env=False, follow_redirects=False
        ) as client:
            upstream = await client.post(
                endpoint,
                json=request.model_dump(mode="json"),
                headers={
                    "Accept": "application/json",
                    "X-Internal-Token": settings.INTERNAL_TOKEN,
                },
            )
    except httpx.TimeoutException:
        raise HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail="Google Places resolution timed out.") from None
    except httpx.RequestError:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Google Places resolution is unavailable.") from None

    if upstream.status_code != status.HTTP_200_OK:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Google Places resolution failed.")
    try:
        return GooglePlaceResolutionResponse.model_validate(upstream.json())
    except (ValueError, ValidationError):
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Google Places returned an invalid response.") from None
