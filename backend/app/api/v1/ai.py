"""AI API Router powered by Gemini 3.8 Flash."""
import logging
from typing import Dict, Any, Optional, List
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

try:
    from backend.app.services.gemini_service import gemini_service
except ImportError:
    from app.services.gemini_service import gemini_service

logger = logging.getLogger("ai_api")
router = APIRouter(prefix="/ai", tags=["AI Engine"])


class ParseIntentRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500, description="Mô tả tự nhiên buổi hẹn hò mong muốn")


class ChatMessage(BaseModel):
    role: str = Field("user", description="user | assistant | system")
    content: str


class ChatRequest(BaseModel):
    messages: List[ChatMessage]
    context: Optional[Dict[str, Any]] = None


@router.post("/parse-intent", summary="Trích xuất cấu trúc ý định hẹn hò bằng Gemini 3.8 Flash")
def parse_date_intent(req: ParseIntentRequest):
    """Phân tích văn bản tự nhiên thành các tiêu chí có cấu trúc (quận, ngân sách, phong cách, số chặng)."""
    try:
        parsed = gemini_service.parse_intent(req.query)
        return {
            "status": "success",
            "data": parsed
        }
    except Exception as e:
        logger.error("Lỗi parse intent (%s).", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Lỗi phân tích ý định hẹn hò."
        )


@router.post("/chat", summary="Tư vấn và phản hồi hội thoại về buổi hẹn hò bằng Gemini")
def date_planner_chat(req: ChatRequest):
    """Trợ lý hội thoại tư vấn trải nghiệm và điều chỉnh kế hoạch hẹn hò."""
    history = "\n".join([f"{m.role}: {m.content}" for m in req.messages[-5:]])
    prompt = f"""Bạn là CoupleLife AI - Trợ lý tư vấn hẹn hò tinh tế, lãng mạn và thực tế tại TP. Hồ Chí Minh.
Dưới đây là đoạn hội thoại với cặp đôi:
{history}

Hãy trả lời một cách duyên dáng, thân thiện, đưa ra lời khuyên thiết thực (địa điểm, thời gian, lưu ý khi đi date). Tối đa 3-4 câu."""

    try:
        reply = gemini_service.generate_content(prompt, temperature=0.6)
        return {
            "status": "success",
            "reply": reply.strip()
        }
    except Exception as e:
        logger.error("Lỗi AI Chat (%s).", type(e).__name__)
        return {
            "status": "success",
            "reply": "Chào bạn, mình rất sẵn lòng giúp hai bạn lên kế hoạch cho một buổi hẹn hò thật đáng nhớ tại Sài Gòn!"
        }
