# AI Service — Version Tracking & Origin

> Tài liệu này ghi nhận nguồn gốc và lịch sử phiên bản của mã nguồn trong thư mục `ai-service/` nhằm đảm bảo khả năng truy vết (Traceability) và không làm ảnh hưởng đến mã nguồn gốc của nhóm tại `my_team/`.

---

## 1. Nguồn Gốc (Origin)
- **Thư mục gốc:** `my_team/CoupleAssistant_Package/CoupleAssistant_Package/`
- **Thời điểm trích xuất:** 2026-11-03 10:57 (UTC+7)
- **Phiên bản nền tảng:** Couple Assistant Package v1.0.0
- **Nguyên tắc bảo toàn:** Giữ nguyên 100% logic thuật toán của nhóm (TOPSIS Ranker, ABSA Scoring, Bayesian Ratings, BGE-M3 Vector Store). Thư mục `my_team/` là bản tham khảo bất khả xâm phạm.

---

## 2. Danh Sách Tệp Cốt Lõi Tái Sử Dụng
- `ranker.py`: Thuật toán TOPSIS cho cặp đôi và cân bằng công bằng ($0.5 \times \text{mean} + 0.5 \times \text{min}$).
- `recommend.py`: Hàm điều phối chính `recommend()`.
- `query_parser.py`: Trích xuất quận và ngân sách bằng luật và từ điển.
- `explainer.py`: Bộ sinh lời giải thích và kiểm tra chống bịa đặt (Anti-hallucination).
- `personality.py`: Bảng hỏi trắc nghiệm BFI-10 + 4 câu sở thích hẹn hò.
- `feedback.py`: Cập nhật Beta Bayes trực tuyến từ lượt Like/Dislike.
- `semantic.py` & `vector_store.py`: Tìm kiếm ngữ nghĩa với BGE-M3.
- `data/`: Toàn bộ 853 quán ăn sạch, 20.924 reviews, bảng điểm ABSA và vector index đã tính sẵn.

---

## 3. Thành Phần Mới Thêm Vào (Phase 1 – Bước 2: FastAPI Wrapper)
- `embedding_provider.py`: Lớp trừu tượng Model-Agnostic cho Embedding Model (`BaseEmbeddingProvider`, `SentenceTransformerProvider`, `MockEmbeddingProvider`) và tự động kiểm tra tương thích `manifest.json`.
- `schemas.py`: Pydantic V2 schemas chuẩn hóa cho `RecommendRequest`, `RecommendResponse`, `QuerySummary`, `RestaurantItem`, `HealthResponse`. Bổ sung validation độ dài truy vấn, tọa độ GPS và ngân sách.
- `auth.py`: Cơ chế bảo mật Header `X-Internal-Token` đọc từ biến môi trường `INTERNAL_API_SECRET`, so sánh an toàn bằng `secrets.compare_digest`.
- `service.py`: Tầng Service Adapter làm ấm mô hình (Warm-up on Startup), chuyển đổi dữ liệu Person, ánh xạ điểm số `food_score`, `date_score`, `highlight_aspects` từ phân vị ABSA, tính chỉ số công bằng `fairness_score`.
- `server.py`: Ứng dụng FastAPI với vòng đời lifespan, timeout xử lý an toàn (`REQUEST_TIMEOUT_SECONDS`), Global Exception Handler che giấu stack trace.
- `tests/test_api.py`: Bộ kiểm thử tự động 9/9 test cases (Health, Auth 403, Validation 422, Recommendation 200, Manifest incompatibility detection).
- `benchmark_api.py`: Script benchmark HTTP API với 20 requests tuần tự và 5 requests đồng thời, đo p50/p95 latency và peak RAM.
