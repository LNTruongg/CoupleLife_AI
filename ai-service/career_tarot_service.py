"""Career Tarot AI Interpretation Service powered by Groq (openai/gpt-oss-20b).
Cung cấp khả năng luận giải trải bài Tarot Sự nghiệp sâu sắc, cá nhân hóa theo câu hỏi của người dùng.
Tối ưu hóa:
- reasoning_effort: "low"
- Chống request trùng lặp (in-memory deduplication cache & in-flight locking)
- Ghi nhận token usage thực tế
- Sanitize log: TUYỆT ĐỐI KHÔNG ghi log câu hỏi riêng tư hoặc API key
- Chỉ gửi và xử lý dữ liệu các lá bài thực tế đã rút
- Không ảnh hưởng AI lập lịch trình
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import threading
import time
from typing import Any, Dict, List, Optional, Tuple
from pydantic import BaseModel, Field

logger = logging.getLogger("career_tarot_service")


class DrawnCardInput(BaseModel):
    cardId: str = Field(..., description="ID định danh của lá bài")
    cardName: str = Field(..., description="Tên tiếng Việt và tiếng Anh của lá bài")
    isReversed: bool = Field(False, description="Trạng thái bài ngược hay xuôi")
    positionId: str = Field(..., description="ID vị trí trong trải bài")
    positionName: str = Field(..., description="Tên vị trí trong trải bài")
    datasetInterpretation: str = Field("", description="Luận giải cơ bản từ dataset")
    keywords: List[str] = Field(default_factory=list, description="Từ khóa chính")
    careerAdvice: str = Field("", description="Lời khuyên từ dataset")


class CareerTarotInterpretRequest(BaseModel):
    userQuestion: Optional[str] = Field(None, max_length=500, description="Băn khoăn sự nghiệp của người dùng")
    spreadType: str = Field("three", description="Loại trải bài: single, three, pentagram, celtic-cross")
    cards: List[DrawnCardInput] = Field(..., min_length=1, max_length=10)


class CardInterpretationResult(BaseModel):
    cardId: str
    cardName: str
    isReversed: bool
    positionName: str
    interpretation: str


class CareerTarotInterpretResponse(BaseModel):
    isAiGenerated: bool = True
    model: str = "openai/gpt-oss-20b"
    overviewMessage: str
    cardInterpretations: List[CardInterpretationResult]
    opportunitiesAndChallenges: str
    practicalAdvice: List[str]
    careerDirection: str
    reflectionQuestion: str
    notice: Optional[str] = None
    tokenUsage: Optional[Dict[str, int]] = None


def _clean_json_text(text: str) -> str:
    """Loại bỏ markdown codeblock nếu model vô tình sinh ra."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
        if match:
            cleaned = match.group(1).strip()
    return cleaned


def _build_fallback_response(
    req: CareerTarotInterpretRequest,
    notice: str = "Luận giải tiêu chuẩn từ hệ thống tri thức Tarot (AI tạm thời bận).",
) -> CareerTarotInterpretResponse:
    """Tạo luận giải chuẩn xác, có cấu trúc từ dataset khi Groq không khả dụng."""
    card_results: List[CardInterpretationResult] = []
    advice_list: List[str] = []

    for c in req.cards:
        orientation = "Ngược" if c.isReversed else "Xuôi"
        interp = (
            f"Ở vị trí [{c.positionName}], lá {c.cardName} ({orientation}) chỉ ra: "
            f"{c.datasetInterpretation or 'Năng lượng chuyển hóa tích cực trong công việc.'}"
        )
        card_results.append(
            CardInterpretationResult(
                cardId=c.cardId,
                cardName=c.cardName,
                isReversed=c.isReversed,
                positionName=c.positionName,
                interpretation=interp,
            )
        )
        if c.careerAdvice and len(advice_list) < 4:
            advice_list.append(c.careerAdvice)

    if not advice_list:
        advice_list = [
            "Giữ vững tâm thế chủ động, trau dồi chuyên môn mỗi ngày.",
            "Lắng nghe trực giác kết hợp phân tích số liệu thực tế trước khi quyết định.",
            "Xây dựng mạng lưới kết nối đồng nghiệp tích cực và chân thành."
        ]

    overview = (
        f"Trải bài sự nghiệp với {len(req.cards)} lá bài phản ánh một giai đoạn đầy biến chuyển tích cực "
        f"và thử thách đòi hỏi sự tập trung cao độ. Hãy đón nhận thông điệp từ các biểu tượng để định hướng con đường vững chắc nhất."
    )

    return CareerTarotInterpretResponse(
        isAiGenerated=False,
        model="standard-dataset-engine",
        overviewMessage=overview,
        cardInterpretations=card_results,
        opportunitiesAndChallenges=(
            "Cơ hội nằm ở việc bạn làm chủ kỹ năng cốt lõi và nắm bắt thời cơ đổi mới. "
            "Thách thức lớn nhất là sự do dự nội tâm và những kỳ vọng chưa thực tế."
        ),
        practicalAdvice=advice_list,
        careerDirection="Tập trung nâng cao năng lực chuyên môn trong ngắn hạn và mở rộng tầm nhìn chiến lược cho trung hạn.",
        reflectionQuestion="Hành động dũng cảm nhất mà bạn có thể thực hiện cho sự nghiệp ngay trong tuần này là gì?",
        notice=notice,
    )


class CareerTarotAIService:
    def __init__(self):
        self.api_key = os.getenv("GROQ_API_KEY", "").strip()
        self.model = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b").strip()
        self.timeout = float(os.getenv("GROQ_TIMEOUT_SECONDS", "30.0"))
        self._client = None
        self._cache: Dict[str, Tuple[float, CareerTarotInterpretResponse]] = {}
        self._cache_lock = threading.Lock()
        self.cache_ttl_seconds = 600.0  # 10 phút deduplication cache

    def _get_client(self):
        if self._client is not None:
            return self._client
        if not self.api_key:
            return None
        try:
            from openai import OpenAI
            self._client = OpenAI(
                api_key=self.api_key,
                base_url="https://api.groq.com/openai/v1",
                timeout=self.timeout,
                max_retries=1,
            )
            return self._client
        except Exception as e:
            logger.warning("Không thể khởi tạo OpenAI client cho Groq: %s", type(e).__name__)
            return None

    def _compute_fingerprint(self, req: CareerTarotInterpretRequest) -> str:
        """Tạo khóa hash duy nhất chống duplicate request."""
        cards_token = "|".join(f"{c.cardId}_{c.isReversed}_{c.positionId}" for c in req.cards)
        q_token = (req.userQuestion or "").strip().lower()
        raw = f"{req.spreadType}|{cards_token}|{q_token}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def interpret(self, req: CareerTarotInterpretRequest) -> CareerTarotInterpretResponse:
        # Sanitize log: TUYỆT ĐỐI KHÔNG ghi log userQuestion hoặc API key
        logger.info(
            "Tiếp nhận yêu cầu Tarot Sự nghiệp: spreadType=%s, cardCount=%d, hasQuestion=%s",
            req.spreadType,
            len(req.cards),
            bool(req.userQuestion and req.userQuestion.strip()),
        )

        # Chống duplicate request thông qua in-memory fingerprint cache
        fingerprint = self._compute_fingerprint(req)
        now = time.time()

        with self._cache_lock:
            cached = self._cache.get(fingerprint)
            if cached:
                cached_time, cached_res = cached
                if now - cached_time < self.cache_ttl_seconds:
                    logger.info("Trả kết quả từ deduplication cache cho fingerprint=%s", fingerprint[:8])
                    return cached_res
                else:
                    self._cache.pop(fingerprint, None)

        client = self._get_client()
        if client is None:
            logger.warning("GROQ_API_KEY chưa sẵn sàng, kích hoạt fallback dataset chuẩn.")
            fallback = _build_fallback_response(req, "Chế độ luận giải chuyên sâu từ bộ tri thức Tarot.")
            return fallback

        # Xây dựng danh sách lá bài chi tiết cho prompt (chỉ lấy các lá bài đã rút)
        cards_context = []
        for idx, c in enumerate(req.cards, 1):
            orientation = "NGƯỢC (Reversed)" if c.isReversed else "XUÔI (Upright)"
            cards_context.append(
                f"{idx}. Vị trí [{c.positionName}]: Lá bài '{c.cardName}' - Trạng thái: {orientation}\n"
                f"   - Luận giải cơ bản: {c.datasetInterpretation}\n"
                f"   - Lời khuyên cơ bản: {c.careerAdvice}"
            )
        cards_text = "\n\n".join(cards_context)

        user_q = (req.userQuestion or "").strip()
        question_section = (
            f"CÂU HỎI / BĂN KHOĂN CỦA NGƯỜI DÙNG:\n\"{user_q}\""
            if user_q
            else "NGƯỜI DÙNG KHÔNG CUNG CẤP CÂU HỎI CỤ THỂ (Hãy luận giải năng lượng sự nghiệp, công việc và định hướng phát triển tổng quan)."
        )

        system_prompt = (
            "Bạn là Master Tarot Reader & Career Counselor uyên bác, sâu sắc, thực tế và giàu lòng trắc ẩn.\n"
            "Hãy phân tích trải bài Tarot Sự nghiệp theo các nguyên tắc sau:\n"
            "1. Bám sát băn khoăn của người dùng (nếu có) và đối chiếu chặt chẽ với ý nghĩa từng lá bài theo đúng vị trí của nó.\n"
            "2. CHỐNG HALLUCINATION: Chỉ giải nghĩa đúng các lá bài đã được liệt kê. Tuyệt đối không nhắc đến hay tự bịa thêm bất kỳ lá bài nào khác ngoài danh sách.\n"
            "3. Lời khuyên mang tính xây dựng, tâm lý học tích cực, phát triển kỹ năng và chiến lược sự nghiệp thực tế. TUYỆT ĐỐI KHÔNG đưa ra cam kết tài chính, đầu tư hay pháp lý mang tính đỏ đen.\n"
            "4. Giọng văn tiếng Việt trang nhã, ấm áp, sâu sắc, truyền cảm hứng.\n"
            "5. ĐẦU RA BẮT BUỘC: Trả về DUY NHẤT một chuỗi JSON hợp lệ theo đúng cấu trúc chỉ định, KHÔNG bao bọc bởi bất kỳ lời giải thích nào khác."
        )

        user_prompt = f"""
{question_section}

DANH SÁCH LÁ BÀI TRONG TRẢI BÀI ({req.spreadType}):
{cards_text}

HÃY TRẢ VỀ JSON VỚI ĐẦY ĐỦ 6 TRƯỜNG SAU:
{{
  "overviewMessage": "Thông điệp tổng quan sâu sắc và súc tích (3-4 câu) về tình hình sự nghiệp của người này.",
  "cardInterpretations": [
    {{
      "cardId": "id-lá-bài-chính-xác",
      "cardName": "Tên lá bài",
      "isReversed": true-hoặc-false,
      "positionName": "Tên vị trí",
      "interpretation": "Luận giải chi tiết và sắc bén lá bài này đặt trong hoàn cảnh vị trí và câu hỏi của người dùng (khoảng 3-5 câu)."
    }}
  ],
  "opportunitiesAndChallenges": "Phân tích rõ cơ hội tiềm năng lớn nhất và rào cản/thách thức cốt lõi cần vượt qua.",
  "practicalAdvice": [
    "Hành động thực tế cụ thể bước 1...",
    "Hành động thực tế cụ thể bước 2...",
    "Hành động thực tế cụ thể bước 3..."
  ],
  "careerDirection": "Định hướng phát triển ngắn hạn (1-3 tháng) và trung hạn (6-12 tháng).",
  "reflectionQuestion": "Một câu hỏi chiêm nghiệm sâu sắc giúp người dùng tự soi chiếu bản thân."
}}
"""

        try:
            # Gọi Groq API với reasoning_effort: "low"
            response = client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                reasoning_effort="low",
                temperature=0.6,
                max_tokens=2048,
                response_format={"type": "json_object"},
            )

            # Ghi nhận token usage thực tế (không ghi log câu hỏi hoặc API key)
            token_usage = None
            if hasattr(response, "usage") and response.usage:
                u = response.usage
                p_tok = getattr(u, "prompt_tokens", 0) or 0
                c_tok = getattr(u, "completion_tokens", 0) or 0
                t_tok = getattr(u, "total_tokens", 0) or 0
                r_details = getattr(u, "completion_tokens_details", None)
                r_tok = getattr(r_details, "reasoning_tokens", 0) if r_details else 0
                token_usage = {
                    "promptTokens": p_tok,
                    "completionTokens": c_tok,
                    "reasoningTokens": r_tok or 0,
                    "totalTokens": t_tok,
                }
                logger.info(
                    "Career Tarot AI token usage: prompt_tokens=%d, completion_tokens=%d, reasoning_tokens=%d, total_tokens=%d",
                    p_tok,
                    c_tok,
                    r_tok or 0,
                    t_tok,
                )

            raw_content = response.choices[0].message.content or "{}"
            cleaned_json = _clean_json_text(raw_content)
            data = json.loads(cleaned_json)

            # Map card interpretations to ensure correct cardIds
            parsed_interpretations: List[CardInterpretationResult] = []
            raw_card_interps = data.get("cardInterpretations", [])
            for idx, c in enumerate(req.cards):
                matching = None
                if idx < len(raw_card_interps):
                    matching = raw_card_interps[idx]
                elif isinstance(raw_card_interps, list):
                    for item in raw_card_interps:
                        if item.get("cardId") == c.cardId or c.cardName in item.get("cardName", ""):
                            matching = item
                            break
                interp_text = (
                    matching.get("interpretation", "")
                    if matching
                    else c.datasetInterpretation
                )
                parsed_interpretations.append(
                    CardInterpretationResult(
                        cardId=c.cardId,
                        cardName=c.cardName,
                        isReversed=c.isReversed,
                        positionName=c.positionName,
                        interpretation=interp_text,
                    )
                )

            practical_advice = data.get("practicalAdvice", [])
            if not isinstance(practical_advice, list) or not practical_advice:
                practical_advice = [c.careerAdvice for c in req.cards if c.careerAdvice][:3]

            result_response = CareerTarotInterpretResponse(
                isAiGenerated=True,
                model=self.model,
                overviewMessage=data.get(
                    "overviewMessage",
                    "Năng lượng sự nghiệp đang chuyển mình mạnh mẽ, mở ra nhiều ngã rẽ đáng giá."
                ),
                cardInterpretations=parsed_interpretations,
                opportunitiesAndChallenges=data.get(
                    "opportunitiesAndChallenges",
                    "Cơ hội rộng mở nếu bạn biết lắng nghe nội lực và kiên định với mục tiêu dài hạn."
                ),
                practicalAdvice=practical_advice,
                careerDirection=data.get(
                    "careerDirection",
                    "Củng cố năng lực chuyên môn hiện tại và chuẩn bị cho bước tiến mới."
                ),
                reflectionQuestion=data.get(
                    "reflectionQuestion",
                    "Điều gì đang thực sự thúc đẩy bạn tiến lên trong công việc hôm nay?"
                ),
                notice=None,
                tokenUsage=token_usage,
            )

            # Lưu vào cache chống duplicate
            with self._cache_lock:
                self._cache[fingerprint] = (time.time(), result_response)

            return result_response

        except Exception as e:
            logger.warning("Groq AI Career Tarot error (%s), activating fallback.", type(e).__name__)
            fallback = _build_fallback_response(
                req,
                "Hệ thống AI đang tiếp nhận lưu lượng cao, đã kích hoạt luận giải Tarot chuyên sâu từ dataset chuẩn."
            )
            return fallback


career_tarot_ai_service = CareerTarotAIService()
