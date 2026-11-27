"""Main FastAPI Application for CoupleLife AI Backend (Port 8080).
Serves all REST API v1 endpoints and connects React Frontend with AI Recommendation Engine.
"""
import sys
import os
import logging
from pathlib import Path
from contextlib import asynccontextmanager

# Ensure root and backend directory in sys.path
BASE_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(BASE_DIR))
sys.path.insert(0, str(BASE_DIR / "backend"))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

try:
    from backend.app.core.config import settings
    from backend.app.core.database import init_db
    from backend.app.api.v1.health import router as health_router
    from backend.app.api.v1.places import router as places_router
    from backend.app.api.v1.recommendations import router as recommendations_router
    from backend.app.api.v1.itineraries import router as itineraries_router
    from backend.app.api.v1.ai import router as ai_router
    from backend.app.api.v1.routing import router as routing_router
    from backend.app.api.v1.multi_waypoint_routing import router as multi_waypoint_routing_router
    from backend.app.api.v1.route_pois import router as route_pois_router
    from backend.app.api.v1.itinerary_refinement import router as itinerary_refinement_router
    from backend.app.api.v1.google_places import router as google_places_router
    from backend.app.api.v1.auth import router as auth_router, users_router
    from backend.app.api.v1.user_itineraries import router as user_itineraries_router
    from backend.app.api.v1.tarot import router as tarot_router
except ImportError:
    from app.core.config import settings
    from app.core.database import init_db
    from app.api.v1.health import router as health_router
    from app.api.v1.places import router as places_router
    from app.api.v1.recommendations import router as recommendations_router
    from app.api.v1.itineraries import router as itineraries_router
    from app.api.v1.ai import router as ai_router
    from app.api.v1.routing import router as routing_router
    from app.api.v1.multi_waypoint_routing import router as multi_waypoint_routing_router
    from app.api.v1.route_pois import router as route_pois_router
    from app.api.v1.itinerary_refinement import router as itinerary_refinement_router
    from app.api.v1.google_places import router as google_places_router
    from app.api.v1.auth import router as auth_router, users_router
    from app.api.v1.user_itineraries import router as user_itineraries_router
    from app.api.v1.tarot import router as tarot_router


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("backend_main")


def _documentation_urls(environment: str) -> tuple[str | None, str | None, str | None]:
    """Keep interactive API documentation out of production deployments."""
    production = environment.strip().casefold() in {"production", "prod"}
    return (None, None, None) if production else ("/docs", "/redoc", "/openapi.json")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing CoupleLife AI Backend...")
    auto_init_flag = os.getenv("AUTO_INIT_DB", "").strip().casefold()
    is_prod = settings.ENV.strip().casefold() in {"production", "prod"}

    # Ở môi trường production (hoặc khi AUTO_INIT_DB=false), tắt DDL tự động để tránh race condition khi nhiều EC2 cùng khởi động.
    skip_auto_init = (auto_init_flag == "false") or (auto_init_flag != "true" and is_prod)
    if skip_auto_init:
        logger.info("Auto database init skipped in production (managed via external migrations).")
    else:
        try:
            init_db()
            logger.info("Database initialized successfully.")
        except Exception as e:
            logger.error("Error initializing DB (%s).", type(e).__name__)
    yield
    logger.info("CoupleLife AI Backend shutting down...")


_docs_url, _redoc_url, _openapi_url = _documentation_urls(settings.ENV)

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Unified Backend & AI Gateway for CoupleLife AI Date Planning Platform",
    lifespan=lifespan,
    docs_url=_docs_url,
    redoc_url=_redoc_url,
    openapi_url=_openapi_url,
)

# Attest default loopback binding on app instance for local-only proxies
app.state.local_ai_proxy_bind_host = "127.0.0.1"
app.state.route_poi_proxy_bind_host = "127.0.0.1"
app.state.itinerary_refine_proxy_bind_host = "127.0.0.1"


# CORS Configuration for React Frontend
origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8088",
    "http://127.0.0.1:8088",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
]
if getattr(settings, "CORS_ORIGINS", ""):
    extra_origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()]
    origins.extend(extra_origins)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register v1 Routers
prefix = settings.API_V1_PREFIX  # "/api/v1"
app.include_router(health_router, prefix=prefix)
app.include_router(auth_router, prefix=prefix)
app.include_router(users_router, prefix=prefix)
app.include_router(user_itineraries_router, prefix=prefix)
app.include_router(places_router, prefix=prefix)
app.include_router(recommendations_router, prefix=prefix)
app.include_router(itineraries_router, prefix=prefix)
app.include_router(ai_router, prefix=prefix)
app.include_router(routing_router, prefix=prefix)
app.include_router(route_pois_router, prefix=prefix)
app.include_router(multi_waypoint_routing_router, prefix=prefix)
app.include_router(itinerary_refinement_router, prefix=prefix)
app.include_router(google_places_router, prefix=prefix)
app.include_router(tarot_router, prefix=prefix)



@app.get("/")
def root():
    return {
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "status": "online",
        "docs": "/docs",
        "health": f"{prefix}/health"
    }


if __name__ == "__main__":
    import uvicorn

    host = "127.0.0.1"
    port = int(os.environ.get("PORT", "8080"))
    # This attests loopback binding only; it is not user authentication.
    app.state.local_ai_proxy_bind_host = host
    app.state.route_poi_proxy_bind_host = host
    app.state.itinerary_refine_proxy_bind_host = host

    logger.info(f"Starting server at http://{host}:{port}")
    uvicorn.run(app, host=host, port=port)
