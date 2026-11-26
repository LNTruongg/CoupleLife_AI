"""FastAPI Web Service cho Couple Assistant AI Recommendation Engine.

Cung cấp:
- GET  /health: Kiểm tra tình trạng hoạt động của service & mô hình.
- POST /api/internal/recommend: Gợi ý quán ăn cho cặp đôi theo tiêu chuẩn API Contract.

Bảo vệ:
- Chỉ bind vào localhost (127.0.0.1) trên cổng 8000.
- Xác thực qua header bí mật X-Internal-Token.
- Xử lý timeout, validation chặt chẽ và che giấu stack trace khi có lỗi nội bộ.
"""
import asyncio
import logging
import os
import sys
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

# Đảm bảo đường dẫn ai-service luôn có trong sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from auth import verify_internal_token
from schemas import (
    HealthResponse,
    ItineraryRequest,
    ItineraryResponse,
    RecommendRequest,
    RecommendResponse,
    RouteRequest,
    RouteResponse,
    MultiWaypointRouteRequest,
    MultiWaypointRouteResponse,
    RoutePoiDiscoveryRequest,
    RoutePoiDiscoveryResponse,
    ItineraryRefineRequest,
    ItineraryRefineResponse,
    GooglePlaceResolutionRequest,
    GooglePlaceResolutionResponse,
    GooglePlaceResolutionResult,
)
from itinerary_refinement import itinerary_refinement_service
from routing_service import (
    InvalidWaypointError,
    NoRouteFoundError,
    RoutingProviderError,
    RoutingTimeoutError,
    calculate_route,
    calculate_multi_waypoint_route,
)
from poi_discovery.service import (
    PreferenceRankingUnavailable,
    discover_and_rank_route_pois,
)
from service import (
    execute_recommendation,
    generate_itinerary,
    get_engine_status,
    warmup_engine,
)
from google_places_identity import SourcePoi, resolve_selected_poi
from career_tarot_service import (
    CareerTarotInterpretRequest,
    CareerTarotInterpretResponse,
    career_tarot_ai_service,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("ai_service")

# Thời gian chờ tối đa cho 1 request xử lý AI (giây)
REQUEST_TIMEOUT_SECONDS = float(os.environ.get("REQUEST_TIMEOUT_SECONDS", "30.0"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Quản lý vòng đời FastAPI: nạp và làm ấm model một lần duy nhất lúc khởi động."""
    logger.info("Khởi tạo FastAPI Application...")
    try:
        warmup_engine()
        logger.info("FastAPI Application đã sẵn sàng tiếp nhận request!")
    except Exception as e:
        logger.error("Lỗi khi làm ấm AI Engine (%s).", type(e).__name__)
        # Vẫn cho app chạy nhưng health sẽ cảnh báo
    yield
    logger.info("FastAPI Application đang dừng hoạt động...")


_production_environment = os.environ.get("ENV", "").strip().casefold() in {"production", "prod"}

app = FastAPI(
    title="Couple Assistant - AI Recommendation Service",
    description="Microservice nội bộ phục vụ gợi ý địa điểm hẹn hò bằng Semantic Search & TOPSIS",
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None if _production_environment else "/docs",
    redoc_url=None,
)


# ================= Global Exception Handlers =================

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Xử lý lỗi dữ liệu đầu vào không hợp lệ (422) theo cấu trúc chuẩn."""
    errors = []
    for err in exc.errors():
        field_path = " -> ".join(str(loc) for loc in err.get("loc", []))
        errors.append({
            "field": field_path,
            "message": err.get("msg", "Dữ liệu không hợp lệ"),
            "type": err.get("type", "value_error"),
        })
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={
            "status": "error",
            "error_code": "VALIDATION_FAILED",
            "message": "Dữ liệu yêu cầu không hợp lệ hoặc thiếu trường bắt buộc.",
            "details": errors,
        },
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    """Xử lý các lỗi HTTP có chủ đích (401, 403, 404, 500...)."""
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "status": "error",
            "error_code": f"HTTP_{exc.status_code}",
            "message": exc.detail,
        },
    )


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    """Xử lý ngoại lệ không mong muốn, không bao giờ lộ stack trace cho client."""
    logger.error("Lỗi không xác định khi xử lý request (%s).", type(exc).__name__)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "status": "error",
            "error_code": "INTERNAL_SERVER_ERROR",
            "message": "Đã xảy ra lỗi nội bộ trong quá trình xử lý đề xuất AI.",
        },
    )


# ================= Endpoints =================

@app.get(
    "/health",
    response_model=HealthResponse,
    summary="Kiểm tra trạng thái sức khỏe service",
    tags=["System"],
)
async def health_check():
    """Kiểm tra service có đang sống và mô hình/index đã nạp hay chưa."""
    try:
        return get_engine_status()
    except Exception as e:
        logger.error("Lỗi khi kiểm tra health (%s).", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Service chưa sẵn sàng phục vụ.",
        )


@app.post(
    "/api/internal/recommend",
    response_model=RecommendResponse,
    summary="Tạo đề xuất địa điểm hẹn hò cho cặp đôi",
    tags=["Internal Recommendation"],
    dependencies=[Depends(verify_internal_token)],
)
async def create_recommendation(request: RecommendRequest):
    """Endpoint nội bộ nhận yêu cầu từ Spring Boot và tính toán danh sách quán ăn tối ưu."""
    try:
        # Giới hạn thời gian xử lý AI tối đa để tránh nghẽn luồng
        loop = asyncio.get_running_loop()
        response = await asyncio.wait_for(
            loop.run_in_executor(None, execute_recommendation, request),
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        return response
    except asyncio.TimeoutError:
        logger.error(f"Quá thời gian xử lý request ({REQUEST_TIMEOUT_SECONDS}s).")
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=f"Thời gian tính toán gợi ý AI vượt quá giới hạn cho phép ({REQUEST_TIMEOUT_SECONDS}s).",
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Lỗi trong quá trình tính toán recommendation (%s).", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Lỗi xử lý thuật toán gợi ý.",
        )


@app.post(
    "/api/internal/itineraries/generate",
    response_model=ItineraryResponse,
    summary="Sinh lịch trình hẹn hò đa chặng cho cặp đôi",
    tags=["Internal Itinerary"],
    dependencies=[Depends(verify_internal_token)],
)
async def create_itinerary_endpoint(request: ItineraryRequest):
    """Endpoint nội bộ nhận yêu cầu từ Spring Boot và xây dựng lịch trình hẹn hò đa chặng."""
    try:
        loop = asyncio.get_running_loop()
        response = await asyncio.wait_for(
            loop.run_in_executor(None, generate_itinerary, request),
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        return response
    except asyncio.TimeoutError:
        logger.error(f"Quá thời gian xử lý itinerary request ({REQUEST_TIMEOUT_SECONDS}s).")
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=f"Thời gian tính toán lịch trình vượt quá giới hạn cho phép ({REQUEST_TIMEOUT_SECONDS}s).",
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Lỗi trong quá trình tính toán lịch trình (%s).", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Lỗi xử lý thuật toán lịch trình.",
        )


@app.post(
    "/api/internal/route",
    response_model=RouteResponse,
    summary="Tính tuyến đường bộ giữa hai tọa độ",
    tags=["Internal Routing"],
    dependencies=[Depends(verify_internal_token)],
)
async def create_route_endpoint(request: RouteRequest):
    """Trả về tuyến đường OSRM với geometry GeoJSON LineString."""
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, calculate_route, request)
    except RoutingTimeoutError as error:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Routing provider request timed out.",
        ) from error
    except NoRouteFoundError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No road route was found for the supplied coordinates.",
        ) from error
    except RoutingProviderError as error:
        logger.error("Routing provider request failed (%s).", type(error).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Routing provider request failed.",
        ) from error


@app.post(
    "/api/internal/route-multi-waypoint",
    response_model=MultiWaypointRouteResponse,
    summary="Tính tuyến đường bộ qua danh sách tọa độ có thứ tự",
    tags=["Internal Routing"],
    dependencies=[Depends(verify_internal_token)],
)
async def create_multi_waypoint_route_endpoint(
    request: MultiWaypointRouteRequest,
) -> MultiWaypointRouteResponse:
    """Trả về tuyến OSRM cùng các chặng, theo đúng thứ tự waypoint nhận được."""
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            None,
            calculate_multi_waypoint_route,
            request,
        )
    except RoutingTimeoutError as error:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Routing provider request timed out.",
        ) from error
    except NoRouteFoundError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No road route was found for the supplied waypoints.",
        ) from error
    except InvalidWaypointError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="A supplied waypoint could not be matched to a road.",
        ) from error
    except RoutingProviderError as error:
        logger.error(
            "Multi-waypoint routing provider request failed: %s",
            type(error).__name__,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Routing provider request failed.",
        ) from error


@app.post(
    "/api/internal/route-pois",
    response_model=RoutePoiDiscoveryResponse,
    summary="Tìm địa điểm gần toàn bộ hành lang tuyến đường",
    tags=["Internal Routing"],
    dependencies=[Depends(verify_internal_token)],
)
async def discover_route_pois_endpoint(request: RoutePoiDiscoveryRequest):
    """Tìm và xếp hạng địa điểm trong bán kính cấu hình quanh GeoJSON LineString."""
    loop = asyncio.get_running_loop()
    try:
        return await loop.run_in_executor(None, discover_and_rank_route_pois, request)
    except PreferenceRankingUnavailable as error:
        logger.error("Local semantic preference search failed (%s).", type(error).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Local semantic preference search is unavailable.",
        ) from error


@app.post(
    "/api/internal/itinerary-refine",
    response_model=ItineraryRefineResponse,
    summary="Tinh chỉnh lịch trình bằng AI dựa trên ngôn ngữ tự nhiên",
    tags=["Internal Itinerary"],
    dependencies=[Depends(verify_internal_token)],
)
async def refine_itinerary_endpoint(request: ItineraryRefineRequest):
    """Phân tích yêu cầu tự nhiên của cặp đôi và đề xuất điều chỉnh lịch trình với AI."""
    loop = asyncio.get_running_loop()
    try:
        return await loop.run_in_executor(
            None,
            itinerary_refinement_service.refine_itinerary,
            request,
        )
    except Exception as e:
        logger.error("Lỗi xử lý tinh chỉnh lịch trình AI (%s).", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Lỗi xử lý tinh chỉnh lịch trình.",
        )


@app.post(
    "/api/internal/google-places/resolve-selected",
    response_model=GooglePlaceResolutionResponse,
    summary="Resolve selected POIs to Google Place IDs",
    tags=["Internal Google Places"],
    dependencies=[Depends(verify_internal_token)],
)
async def resolve_selected_google_places(
    request: GooglePlaceResolutionRequest,
) -> GooglePlaceResolutionResponse:
    """Resolve only the supplied selected POIs; failures remain per-POI results."""
    loop = asyncio.get_running_loop()
    results = []
    for poi in request.pois:
        result = await loop.run_in_executor(
            None,
            resolve_selected_poi,
            SourcePoi(
                poi_id=poi.poi_id,
                name=poi.name,
                latitude=poi.latitude,
                longitude=poi.longitude,
                category=poi.category,
                address=poi.address,
            ),
        )
        results.append(GooglePlaceResolutionResult(**result.__dict__))
    return GooglePlaceResolutionResponse(results=results)


@app.post(
    "/api/internal/tarot-career-interpret",
    response_model=CareerTarotInterpretResponse,
    summary="Luận giải trải bài Tarot Sự nghiệp bằng Groq GPT-OSS 20B",
    tags=["Internal Career Tarot"],
    dependencies=[Depends(verify_internal_token)],
)
async def handle_tarot_career_interpret(
    request: CareerTarotInterpretRequest,
) -> CareerTarotInterpretResponse:
    """Luận giải trải bài Tarot Sự nghiệp dựa trên bối cảnh và câu hỏi người dùng."""
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(
        None,
        career_tarot_ai_service.interpret,
        request,
    )


if __name__ == "__main__":
    import uvicorn
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "8000"))
    logger.info(f"Khởi chạy AI Service tại http://{host}:{port}")
    uvicorn.run(app, host=host, port=port, log_level="info")
