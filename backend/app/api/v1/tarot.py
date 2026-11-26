"""Tarot API Router for CoupleLife AI Backend (Port 8080).
Cung cấp endpoint /api/v1/tarot/career/interpret kết nối React Frontend với Groq AI Engine.
Tuân thủ:
- Xác thực danh sách lá bài và loại trải bài.
- Forward an toàn sang microservice AI (Port 8000).
- Sanitize log: TUYỆT ĐỐI KHÔNG ghi log câu hỏi người dùng.
- Fallback tự động khi AI Service hoặc Groq gặp sự cố.
"""
import logging
from typing import Any, Dict, List, Optional
import httpx
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

try:
    from backend.app.core.config import settings
except ImportError:
    from app.core.config import settings

logger = logging.getLogger("tarot_api")
router = APIRouter(prefix="/tarot", tags=["Tarot & Astrology"])


class DrawnCardPayload(BaseModel):
    cardId: str = Field(..., min_length=1, max_length=100)
    cardName: str = Field(..., min_length=1, max_length=150)
    isReversed: bool = Field(False)
    positionId: str = Field(..., min_length=1, max_length=50)
    positionName: str = Field(..., min_length=1, max_length=100)
    datasetInterpretation: str = Field("", max_length=2000)
    keywords: List[str] = Field(default_factory=list)
    careerAdvice: str = Field("", max_length=1000)


class CareerTarotInterpretPayload(BaseModel):
    userQuestion: Optional[str] = Field(None, max_length=500)
    spreadType: str = Field("three", description="single, three, pentagram, celtic-cross")
    cards: List[DrawnCardPayload] = Field(..., min_length=1, max_length=10)


EXPECTED_COUNTS = {
    "single": 1,
    "three": 3,
    "pentagram": 5,
    "celtic-cross": 10,
}


@router.post("/career/interpret", summary="Luận giải trải bài Tarot Sự nghiệp bằng Groq GPT-OSS 20B")
async def interpret_career_tarot(payload: CareerTarotInterpretPayload):
    """Tiếp nhận yêu cầu trải bài sự nghiệp, kiểm tra tính hợp lệ và gọi AI Service."""
    expected = EXPECTED_COUNTS.get(payload.spreadType)
    if expected is not None and len(payload.cards) != expected:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Trải bài '{payload.spreadType}' yêu cầu đúng {expected} lá bài, nhận được {len(payload.cards)} lá.",
        )

    # Sanitize log: TUYỆT ĐỐI KHÔNG ghi log câu hỏi riêng tư của người dùng
    logger.info(
        "Xử lý luận giải Tarot Sự nghiệp: spreadType=%s, cardsCount=%d, hasQuestion=%s",
        payload.spreadType,
        len(payload.cards),
        bool(payload.userQuestion and payload.userQuestion.strip()),
    )

    ai_service_url = getattr(settings, "AI_SERVICE_URL", "http://127.0.0.1:8000").rstrip("/")
    endpoint = f"{ai_service_url}/api/internal/tarot-career-interpret"
    internal_token = getattr(settings, "INTERNAL_TOKEN", "")

    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "X-Internal-Token": internal_token,
    }

    try:
        async with httpx.AsyncClient(timeout=35.0, trust_env=False) as client:
            upstream = await client.post(
                endpoint,
                json=payload.model_dump(mode="json"),
                headers=headers,
            )
            if upstream.status_code == status.HTTP_200_OK:
                return {
                    "status": "success",
                    "data": upstream.json(),
                }
            logger.warning(
                "Upstream AI service trả mã lỗi HTTP %d, kích hoạt fallback.",
                upstream.status_code,
            )
    except Exception as exc:
        logger.warning(
            "Không thể kết nối AI Service (%s), kích hoạt fallback nội bộ.",
            type(exc).__name__,
        )

    # Fallback trực tiếp nếu AI service tạm thời không phản hồi
    fallback_cards = []
    advice_list = []
    for c in payload.cards:
        orientation = "Ngược" if c.isReversed else "Xuôi"
        fallback_cards.append({
            "cardId": c.cardId,
            "cardName": c.cardName,
            "isReversed": c.isReversed,
            "positionName": c.positionName,
            "interpretation": f"Tại vị trí [{c.positionName}], lá {c.cardName} ({orientation}) mang thông điệp: {c.datasetInterpretation or 'Năng lượng thúc đẩy sự phát triển tích cực.'}",
        })
        if c.careerAdvice and len(advice_list) < 3:
            advice_list.append(c.careerAdvice)

    if not advice_list:
        advice_list = [
            "Tập trung hoàn thiện năng lực cốt lõi và giữ kỷ luật hành động.",
            "Lắng nghe linh cảm kết hợp phân tích logic trước mỗi quyết định chuyển việc hay nhận dự án.",
            "Chủ động mở rộng mối quan hệ đồng nghiệp và đối tác chất lượng."
        ]

    return {
        "status": "success",
        "data": {
            "isAiGenerated": False,
            "model": "standard-dataset-engine",
            "overviewMessage": f"Trải bài sự nghiệp {payload.spreadType} phản ánh một bức tranh đa chiều với nhiều thời cơ chuyển mình mạnh mẽ. Hãy vững tin vào lộ trình phát triển đã vạch ra.",
            "cardInterpretations": fallback_cards,
            "opportunitiesAndChallenges": "Cơ hội đến từ việc dám bứt phá khỏi vùng an toàn. Thách thức lớn nhất là duy trì sự kiên nhẫn khi kết quả chưa đến ngay lập tức.",
            "practicalAdvice": advice_list,
            "careerDirection": "Duy trì năng suất ngắn hạn và tích lũy tri thức để sẵn sàng đón nhận cơ hội thăng tiến trung hạn.",
            "reflectionQuestion": "Đâu là giá trị thật sự mà bạn muốn tạo ra trong công việc hiện tại?",
            "notice": "Hệ thống AI đang bận, đã kích hoạt luận giải Tarot sự nghiệp chuẩn từ bộ tri thức.",
        }
    }
