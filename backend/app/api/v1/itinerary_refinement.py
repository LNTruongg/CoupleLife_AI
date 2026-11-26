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
    from backend.app.schemas.itinerary_refinement import (
        ItineraryRefineRequest,
        ItineraryRefineResponse,
    )
except ImportError:
    from app.core.config import settings
    from app.api.v1.local_ai_proxy import require_local_ai_service_proxy
    from app.schemas.itinerary_refinement import (
        ItineraryRefineRequest,
        ItineraryRefineResponse,
    )


class ItineraryRefineProxyRoute(APIRoute):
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
    prefix="/itinerary/ai",
    tags=["AI Itinerary Refinement"],
    route_class=ItineraryRefineProxyRoute,
)


def require_local_itinerary_refine_proxy(request: Request) -> None:
    require_local_ai_service_proxy(
        request,
        settings=settings,
        enabled_flag="ENABLE_LOCAL_ITINERARY_REFINE_PROXY",
        proxy_name="AI-Itinerary-Refine",
    )


@router.post(
    "/refine",
    response_model=ItineraryRefineResponse,
    dependencies=[Depends(require_local_itinerary_refine_proxy)],
)
async def refine_itinerary(
    request: ItineraryRefineRequest,
) -> ItineraryRefineResponse:
    endpoint = f"{settings.AI_SERVICE_URL.rstrip('/')}/api/internal/itinerary-refine"
    headers = {
        "Accept": "application/json",
        "X-Internal-Token": settings.INTERNAL_TOKEN,
    }

    try:
        async with httpx.AsyncClient(
            timeout=settings.ITINERARY_REFINE_PROXY_TIMEOUT_SECONDS,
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
            detail="AI Service itinerary refinement request timed out.",
        ) from None
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Service itinerary refinement endpoint is unavailable.",
        ) from None

    if upstream.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="AI Service rejected the itinerary refinement request.",
        )
    if upstream.status_code == status.HTTP_503_SERVICE_UNAVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Service itinerary refinement is unavailable.",
        )
    if upstream.status_code == status.HTTP_504_GATEWAY_TIMEOUT:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="AI Service itinerary refinement request timed out.",
        )
    if upstream.status_code != status.HTTP_200_OK:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service itinerary refinement request failed.",
        )

    try:
        response = ItineraryRefineResponse.model_validate(upstream.json())
    except (ValueError, ValidationError):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid itinerary refinement response.",
        ) from None
    if settings.INTERNAL_TOKEN and settings.INTERNAL_TOKEN in response.model_dump_json():
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Service returned an invalid itinerary refinement response.",
        )
    return response
