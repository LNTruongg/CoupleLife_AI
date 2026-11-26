"""Cấu hình chung: đường dẫn + tham số. Mọi script import từ đây."""
import os
from pathlib import Path

from dotenv import dotenv_values

BASE = Path(__file__).resolve().parent
_LOCAL_AI_ENV = dotenv_values(BASE / ".env")

# Cache model HuggingFace lưu trên ổ C (còn >100GB trống, bảo vệ ổ D chỉ còn ~10GB).
os.environ["HF_HOME"] = os.environ.get("HF_HOME", str(Path.home() / ".cache" / "huggingface"))
# Nạp trọng số song song (nhiều luồng) gây access violation trên Windows khi RAM căng -> tắt
os.environ.setdefault("HF_DEACTIVATE_ASYNC_LOAD", "1")  # transformers 5.x: nạp tuần tự
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

# ----- Dữ liệu thô (không sửa) -----
def _first_existing(*paths):
    return next((p for p in paths if p.exists()), paths[0])


RAW_DIR = BASE / "data" / "raw"
RAW_RESTAURANTS = _first_existing(RAW_DIR / "restaurants_hcm_fixed.csv",
                                  BASE / "restaurant-data-hcm" / "restaurant-data-hcm" / "data" / "restaurants_hcm_fixed.csv")
RAW_REVIEWS = _first_existing(RAW_DIR / "reviews_merged.csv", BASE / "data - reviews_merged.csv")

# ----- Dữ liệu sạch (đầu ra giai đoạn 1) -----
CLEAN_DIR = BASE / "data" / "clean"
RESTAURANTS_CLEAN = CLEAN_DIR / "restaurants_clean.csv"
REVIEWS_CLEAN = CLEAN_DIR / "reviews_clean.csv"
REVIEWS_OUT_OF_SCOPE = CLEAN_DIR / "reviews_out_of_scope.csv"
CATEGORY_MAP = CLEAN_DIR / "category_map.csv"
BAYES_PARAMS = CLEAN_DIR / "bayes_params.json"
TOP20 = CLEAN_DIR / "top20_bayes.csv"
STAGE1_REPORT = CLEAN_DIR / "stage1_report.txt"

# ----- Tham số -----
INITIAL_LOAD_DATE = "2026-10-14"   # ngày nạp dữ liệu gốc (first_seen của 853 quán ban đầu)
BAYES_M = 10                # số review "giả" kéo về trung bình (≈ trung vị số review/quán)
BAYES_DAILY_CAP = 3          # tối đa N review/quán/ngày được tính vào Bayes (chống seeding)
SUSPECT_MIN_N = 20           # quán có >= N review mới xét cờ rating_suspect
SUSPECT_PERFECT_SHARE = 0.9  # tỉ lệ review >= 9.8 điểm
SUSPECT_MAX_SPAN_DAYS = 31   # ...và tập trung trong <= N ngày, hoặc
SUSPECT_TOP_DAY_SHARE = 0.3  # ...ngày đông nhất chiếm >= 30% số review
PRICE_MIN_VALID = 1_000      # giá hợp lệ (VNĐ)
PRICE_MAX_VALID = 20_000_000
PRICE_SUSPECT_MAX = 2_000_000  # price_max vượt ngưỡng này -> gắn cờ nghi sai

# ----- Giai đoạn 2: embedding + tìm kiếm ngữ nghĩa -----
INDEX_DIR = BASE / "data" / "index"          # data/index/<version>/ + file con trỏ CURRENT
INDEX_KEEP_VERSIONS = 2                      # giữ lại N bản gần nhất để rollback
EMBED_MODEL = "BAAI/bge-m3"
EMBED_DEVICE = os.environ.get("EMBED_DEVICE", "auto")  # auto | cuda | cpu (đặt cpu khi GPU đang chạy Ollama)
EMBED_QUERY_PREFIX = ""                      # bge-m3 không cần; multilingual-e5 cần "query: "
EMBED_DOC_PREFIX = ""                        # multilingual-e5 cần "passage: "
EMBED_MAX_SEQ = 512                          # token; review dài được cắt chunk trước
EMBED_BATCH = 32
CHUNK_MAX_CHARS = 1000                       # review > ~1200 ký tự -> cắt thành nhiều chunk
SEM_TOP_REVIEWS = 3                          # điểm quán = trung bình top-3 review gần nhất
SEM_PROFILE_WEIGHT = 0.2                     # trọng số doc "hồ sơ quán" (tên, loại, món, quận, giá)

# ----- Giai đoạn 3: ABSA + food/date/couple score -----
ABSA_DIR = BASE / "data" / "absa"
ABSA_SAMPLE = ABSA_DIR / "absa_sample.csv"             # ~2.000 review được chọn để LLM gán nhãn
ABSA_SAMPLE_EXTRA = ABSA_DIR / "absa_sample_extra.csv" # review chứa từ khóa hẹn hò -> LLM gán trực tiếp
ABSA_LLM_LABELS =ABSA_DIR / "llm_labels.jsonl"        # cache nhãn LLM (chạy tiếp được nếu bị ngắt)
ABSA_MANUAL_CHECK = ABSA_DIR / "absa_manual_check.csv" # 200 dòng để kiểm tra tay
ABSA_REVIEW_PRED = ABSA_DIR / "review_aspects.csv"     # nhãn/xác suất khía cạnh cho TOÀN BỘ review
ABSA_PROBE = ABSA_DIR / "aspect_probe.pkl"             # bộ phân loại trên embedding (dùng cho review mới)
SCORES = CLEAN_DIR / "restaurant_scores.csv"
SCORE_REFERENCE = ABSA_DIR / "score_reference.json"    # phân phối tham chiếu để chuẩn hóa phân vị quán mới
TOP_COUPLE = CLEAN_DIR / "top_couple.csv"

ABSA_SAMPLE_SIZE = 2000
ABSA_TARGETED_SHARE = 0.5      # 50% mẫu lấy từ review gần các truy vấn hẹn hò (để có đủ ví dụ hiếm)
ABSA_MAX_PER_RESTAURANT = 8
ABSA_MANUAL_N = 200
OLLAMA_URL = "http://127.0.0.1:11434/api/chat"  # không dùng "localhost": Windows thử IPv6 trước, chậm ~2s/request
OLLAMA_MODEL = "qwen3:8b"
OLLAMA_WORKERS = 2             # số request song song tới Ollama
ROUTING_PROVIDER_URL = os.environ.get("ROUTING_PROVIDER_URL", "https://router.project-osrm.org").rstrip("/")
ROUTING_TIMEOUT_SECONDS = float(os.environ.get("ROUTING_TIMEOUT_SECONDS", "10.0"))

# ----- Route-based POI corridor & ranking -----
DEFAULT_ROUTE_CORRIDOR_RADIUS_METERS = float(
    os.environ.get("ROUTE_CORRIDOR_RADIUS_METERS", "1500.0")
)
MAX_ROUTE_CORRIDOR_RADIUS_METERS = float(
    os.environ.get("MAX_ROUTE_CORRIDOR_RADIUS_METERS", "50000.0")
)
ROUTE_POI_DEFAULT_LIMIT = int(
    os.environ.get("ROUTE_POI_DEFAULT_LIMIT", "50")
)

ROUTE_POI_RANKING_WEIGHTS = {
    "route_proximity": 0.40,
    "preference_relevance": 0.20,
    "poi_quality": 0.15,
    "route_progression": 0.10,
    "category_diversity": 0.05,
    "data_confidence": 0.10,
}
ROUTE_POI_RATING_PRIOR_STARS = 3.5
ROUTE_POI_RATING_HIGH_THRESHOLD_STARS = 4.0
ROUTE_POI_NEUTRAL_QUALITY_SCORE = 0.5
ROUTE_POI_NEAR_ROUTE_SCORE = 0.8
ROUTE_POI_COMPLETE_DETAILS_SCORE = 0.8
ROUTE_POI_DATA_CONFIDENCE_WEIGHTS = {
    "poi_id": 0.20,
    "name": 0.20,
    "category": 0.15,
    "address": 0.15,
    "district": 0.10,
    "price": 0.10,
    "opening_hours": 0.10,
}

# Small, deterministic product-intent preferences for route POI ranking.
# Values are internal relevance scores on a 1-5 scale, not ratings or reviews.
ROUTE_POI_INTENT_ALIASES = {
    "shopping": ("shopping", "mua sam", "shop"),
    "chill": ("chill", "relax", "thu gian", "thu thai", "nhẹ nhàng"),
    "walking": ("walking", "walk", "di bo", "dao pho", "stroll"),
    "sightseeing": ("sightseeing", "tham quan", "ngam canh", "scenic"),
}
ROUTE_POI_INTENT_RELEVANCE = {
    "shopping": {"shopping": 4},
    "chill": {
        "shopping": 5,
        "park": 4,
        "attraction": 5,
        "museum": 5,
        "historical_attraction": 5,
        "zoo": 5,
    },
    "walking": {
        "shopping": 5,
        "park": 4,
        "attraction": 5,
        "museum": 5,
        "historical_attraction": 5,
        "zoo": 5,
    },
    "sightseeing": {
        "attraction": 5,
        "museum": 5,
        "historical_attraction": 5,
        "zoo": 5,
    },
}
ROUTE_POI_INTENT_CATEGORY_ALIASES = {
    "mall": "shopping",
    "shopping mall": "shopping",
    "historical": "historical_attraction",
    "historic": "historical_attraction",
    "historical attraction": "historical_attraction",
}

ASPECT_MIN_PROB = 0.5          # chỉ đếm review có xác suất khen/chê >= ngưỡng (tránh cộng dồn nhiễu)
ASPECT_PRIOR_STRENGTH_DATE = 20   # khía cạnh hẹn hò (hiếm): làm mượt mạnh hơn, tránh quán 3 review có 1 lần "lãng mạn" vượt quán 40 review
ASPECT_PRIOR_STRENGTH = 5    # alpha: số review "giả" trong làm mượt Bayes cho từng khía cạnh
DATE_WEIGHTS = {"ambience": 0.30, "romantic": 0.25, "quiet": 0.15, "view": 0.15, "privacy": 0.15}
FOOD_RATING_WEIGHT = 0.5       # food_score = 0.5·phân vị(bayes_rating) + 0.5·phân vị(khía cạnh món ăn)
COUPLE_W = 0.5                 # couple = food^w · date^(1-w)
COUPLE_FOOD_MIN = 0.55
COUPLE_DATE_MIN = 0.50
COUPLE_MIN_PASS = 20           # ít hơn N quán qua ngưỡng -> hạ ngưỡng dần
COUPLE_RELAX_STEP = 0.05

# ----- Giai đoạn 4: TOPSIS + gộp hai người -----
# Tiêu chí: (tên cột, loại) — "benefit" càng cao càng tốt, "cost" càng thấp càng tốt
TOPSIS_CRITERIA = {
    "couple_score": "benefit",
    "personality_fit": "benefit",   # GĐ5; chưa có -> trung tính
    "semantic_match": "benefit",    # chỉ có khi người dùng nhập câu hỏi
    "price_fit": "benefit",
    "distance_km": "cost",          # Haversine từ vị trí MỖI người
    "image_score": "benefit",       # GĐ10; hiện để trống
}
DEFAULT_WEIGHTS = {"couple_score": 0.35, "semantic_match": 0.25, "price_fit": 0.15,
                   "distance_km": 0.15, "personality_fit": 0.10, "image_score": 0.0}
SEMANTIC_PRESELECT = 80        # có câu hỏi -> giữ top-N quán theo ngữ nghĩa trước khi áp ngưỡng couple
SEMANTIC_ALWAYS_KEEP = 5      # top-N khớp câu hỏi nhất luôn được xét dù chưa qua ngưỡng couple (gắn nhãn đánh đổi)
RANK_MIN_PASS = 10            # ít hơn N ứng viên qua ngưỡng couple -> hạ ngưỡng
GROUP_MEAN_WEIGHT = 0.5

# Thử nghiệm Geo-Aware Candidate Pooling (Feature Flag & Tham số)
GEO_AWARE_ENABLED = False          # Mặc định False để bảo đảm an toàn Baseline
GEO_AWARE_SEMANTIC_TOP_N = 50     # Giữ Top 50 ứng viên ngữ nghĩa từ BGE-M3
GEO_AWARE_GEO_TOP_N = 30          # Giữ Top 30 ứng viên gần cặp đôi nhất (deduplicated)

# Thử nghiệm Recommendation Strategy V2 (Multi-Source Pooling + Bayesian Rating + Price/Rating Priority)
RANKING_V2_ENABLED = False         # Cờ thử nghiệm toàn cục: mặc định False (Baseline an toàn)
TOPSIS_CRITERIA_V2 = {
    "price_fit": "benefit",           # 30%: Độ vừa túi tiền cặp đôi
    "community_rating": "benefit",    # 25%: Đánh giá cộng đồng đã điều chỉnh Bayesian
    "distance_km": "cost",            # 25%: Khoảng cách Haversine từ vị trí MỖI người
    "semantic_match": "benefit",      # 12%: Độ khớp nội dung tìm kiếm BGE-M3
    "date_vibe": "benefit",           # 8%: Không gian hẹn hò theo ABSA (ambience/view/quiet)
    "personality_fit": "benefit",     # Tùy chọn (GĐ5)
}
DEFAULT_WEIGHTS_V2 = {
    "price_fit": 0.30,
    "community_rating": 0.25,
    "distance_km": 0.25,
    "semantic_match": 0.12,
    "date_vibe": 0.08,
    "personality_fit": 0.00,
}
# Tham số Multi-Source Candidate Pooling V2
V2_POOL_SEMANTIC_N = 35           # Top N khớp ngữ nghĩa câu hỏi
V2_POOL_GEO_N = 25                # Top N cự ly di chuyển thuận tiện cho cặp đôi (min max distance)
V2_POOL_BUDGET_N = 15             # Top N quán vừa ngân sách nhất
V2_POOL_RATING_N = 15             # Top N quán có điểm Bayesian cao và đáng tin cậy nhất
V2_QUALITY_GATE_RATING_MIN = 5.5  # Ngưỡng sàn Bayesian rating cho quán bình dân/vỉa hè khi không có ABSA lãng mạn

# ----- Giai đoạn 5: tính cách -----
PROFILE_DIR = BASE / "data" / "profiles"     # dữ liệu cá nhân nhạy cảm: mỗi người 1 file JSON, xóa được
RESTAURANT_TRAITS = CLEAN_DIR / "restaurant_traits.csv"
PERSONALITY_WEIGHT_FLOOR = 0.2               # trọng số chiều = floor + |p - 0.5| (rồi chuẩn hóa)
PERSONALITY_WEIGHT_NUDGE = 0.05              # hồ sơ chỉ chỉnh trọng số TOPSIS tối đa ±0.05 mỗi tiêu chí

# ----- Giai đoạn 6: LLM + phản hồi -----
BUDGET_UNSPECIFIED_SCOPE = "total"           # "dưới 400k" không nói rõ -> hiểu là tổng cho 2 người
EXPLAIN_TOP_K = 5
FEEDBACK_DIR = BASE / "data" / "feedback"
FEEDBACK_EVENTS = FEEDBACK_DIR / "events.jsonl"  # nhật ký thích/không thích + đặc trưng -> dữ liệu LTR sau này
FEEDBACK_PRIOR_N = 10                        # độ "cứng" của hồ sơ từ bảng hỏi (số lượt phản hồi giả)
FEEDBACK_LIKE_STEP = 1.0                     # 1 lượt thích = 1 pseudo-count kéo p về phía q của quán
FEEDBACK_DISLIKE_STEP = 0.5

# ----- Giai đoạn 7: ingest quán mới -----
STAGING_DIR = BASE / "data" / "staging"      # mỗi đợt nhập: data/staging/<batch>/{restaurants,reviews}.csv
INGEST_LOG_DIR = BASE / "data" / "ingest_log"
INGEST_MAX_REJECT_SHARE = 0.3                # > 30% dòng lỗi -> hủy cả đợt (không ghi gì)
HCM_BBOX = (10.3, 11.2, 106.3, 107.1)        # lat_min, lat_max, lon_min, lon_max
NEW_RESTAURANT_DAYS = 60                     # quán nhập trong N ngày gần đây = "quán mới"
NEW_RESTAURANT_BONUS = 0.05                  # điểm cộng tối đa vào couple_score, giảm dần khi quán có đủ review                 # không thích: tín hiệu yếu hơn (không rõ lý do)       # điểm đôi = 0.5·trung bình + 0.5·min (least-misery)

# ----- Groq Route Itinerary Refinement -----
def _ai_setting(name: str, default: str) -> str:
    """Read a provider setting without exporting unrelated .env values globally."""
    return os.getenv(name, _LOCAL_AI_ENV.get(name, default))


AI_PROVIDER = _ai_setting("AI_PROVIDER", "groq").strip().lower()
GROQ_API_KEY = _ai_setting("GROQ_API_KEY", "")
GROQ_MODEL = _ai_setting("GROQ_MODEL", "openai/gpt-oss-20b")
GROQ_TIMEOUT_SECONDS = float(_ai_setting("GROQ_TIMEOUT_SECONDS", "30"))
GROQ_MAX_RETRIES = int(_ai_setting("GROQ_MAX_RETRIES", "2"))
AI_FALLBACK_ENABLED = _ai_setting("AI_FALLBACK_ENABLED", "true").strip().lower() == "true"
EMBED_PROVIDER = _ai_setting("EMBED_PROVIDER", "sentence_transformers").strip().lower()

# ----- Cloudflare Workers AI Remote BGE-M3 -----
CLOUDFLARE_ACCOUNT_ID = _ai_setting("CLOUDFLARE_ACCOUNT_ID", "").strip()
CLOUDFLARE_API_TOKEN = _ai_setting("CLOUDFLARE_API_TOKEN", "").strip()
CLOUDFLARE_BGE_MODEL = _ai_setting("CLOUDFLARE_BGE_MODEL", "@cf/baai/bge-m3").strip()
CLOUDFLARE_TIMEOUT_SECONDS = float(_ai_setting("CLOUDFLARE_TIMEOUT_SECONDS", "5.0"))

# ----- OpenStreetMap route POI discovery -----
OSM_DISCOVERY_ENABLED = _ai_setting("OSM_DISCOVERY_ENABLED", "false").strip().lower() == "true"
OSM_OVERPASS_URL = _ai_setting(
    "OSM_OVERPASS_URL", "https://overpass-api.de/api/interpreter"
).strip().rstrip("/")
OSM_TIMEOUT_SECONDS = float(_ai_setting("OSM_TIMEOUT_SECONDS", "12"))
OSM_MAX_RETRIES = int(_ai_setting("OSM_MAX_RETRIES", "1"))
OSM_MAX_ROUTE_POINTS = int(_ai_setting("OSM_MAX_ROUTE_POINTS", "8"))
OSM_MAX_ELEMENTS = int(_ai_setting("OSM_MAX_ELEMENTS", "500"))

# ----- Google Places identity resolution (selected POIs only) -----
GOOGLE_PLACES_API_KEY = _ai_setting("GOOGLE_PLACES_API_KEY", "")
GOOGLE_PLACES_TIMEOUT_SECONDS = float(_ai_setting("GOOGLE_PLACES_TIMEOUT_SECONDS", "8"))
GOOGLE_PLACES_SEARCH_RADIUS_METERS = float(
    _ai_setting("GOOGLE_PLACES_SEARCH_RADIUS_METERS", "150")
)
GOOGLE_PLACES_MAX_RESULTS = int(_ai_setting("GOOGLE_PLACES_MAX_RESULTS", "10"))


