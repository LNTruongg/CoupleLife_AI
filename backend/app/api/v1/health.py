"""Health check endpoint checking Database, Gemini, and AI Engine status."""
import logging
from typing import Dict, Any
import httpx
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import text

try:
    from backend.app.core.config import settings
    from backend.app.core.database import get_db
    from backend.app.models.place import Place
except ImportError:
    from app.core.config import settings
    from app.core.database import get_db
    from app.models.place import Place

logger = logging.getLogger("health_api")
router = APIRouter(prefix="/health", tags=["System"])


@router.get("/live", summary="Liveness check phục vụ ALB Target Group")
async def liveness_check():
    """Kiểm tra sự sống của Backend Gateway và AI Microservice nội bộ trên cùng EC2.
    
    Quy tắc phân định HA (Instance vs Shared Failures):
    - Trả về 200 OK nếu cả Backend và AI Service nội bộ (localhost:8000) hoạt động bình thường.
    - Trả về 503 Service Unavailable nếu AI Service nội bộ không phản hồi (để ALB cô lập node lỗi).
    - KHÔNG kiểm tra RDS PostgreSQL hay API bên ngoài ở đây nhằm tránh ASG Death Spiral khi gặp sự cố dùng chung.
    """
    ai_ok = False
    ai_detail = None
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            resp = await client.get(f"{settings.AI_SERVICE_URL}/health")
            if resp.status_code == 200:
                ai_ok = True
                ai_detail = resp.json()
    except Exception as e:
        logger.warning("Local AI Service liveness probe failed: %s", type(e).__name__)
        ai_ok = False

    if not ai_ok:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "unhealthy",
                "node_status": "ai_service_offline",
                "backend": "online",
                "ai_service": "offline",
                "message": "Local AI microservice is not responding. Marking instance unhealthy for ALB failover."
            }
        )

    return {
        "status": "healthy",
        "node_status": "all_local_services_online",
        "backend": "online",
        "ai_service": "online",
        "version": settings.VERSION
    }


@router.get("", summary="Kiểm tra trạng thái toàn bộ hệ thống CoupleLife AI")
async def health_check(db: Session = Depends(get_db)):
    # 1. Database check
    db_ok = False
    total_places = 0
    try:
        total_places = db.query(Place).count()
        db_ok = True
    except Exception as e:
        logger.error("Database health failed (%s).", type(e).__name__)

    # 2. AI Microservice check (port 8000)
    ai_service_ok = False
    ai_status_detail = None
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(f"{settings.AI_SERVICE_URL}/health")
            if resp.status_code == 200:
                ai_service_ok = True
                ai_status_detail = resp.json()
    except Exception:
        ai_service_ok = False

    return {
        "status": "healthy" if db_ok else "degraded",
        "service": "couplelife-unified-backend",
        "version": settings.VERSION,
        "database": {
            "status": "connected" if db_ok else "disconnected",
            "total_places": total_places
        },
        "gemini_model": settings.GEMINI_MODEL,
        "ai_microservice": {
            "status": "online" if ai_service_ok else "offline_or_fallback_active",
            "details": ai_status_detail
        }
    }
