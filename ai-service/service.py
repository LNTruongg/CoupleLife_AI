"""Tầng nghiệp vụ (Service Layer) kết nối FastAPI với Recommendation Engine hiện có.

Đảm bảo:
1. Nạp và khởi tạo mô hình + index duy nhất 1 lần khi service khởi động (Startup Warmup).
2. Không viết lại logic thuật toán của nhóm (TOPSIS, ABSA, BGE-M3).
3. Chuyển đổi dữ liệu từ Pydantic Schema sang các cấu trúc nội bộ của ranker/recommend.
4. Trích xuất chính xác food_score, date_score, highlight_aspects, và fairness_score.
"""
import json
import logging
import math
import os
from pathlib import Path
import re
import time
import uuid
from typing import Dict, List, Optional, Tuple
from urllib.parse import quote_plus

from fastapi import HTTPException
import numpy as np
import pandas as pd

import config as cfg
from embedding_provider import get_embedding_provider
from ranker import Person, rank_for_couple, shared_budget
from recommend import recommend
from schemas import (
    HealthResponse,
    ItineraryRequest,
    ItineraryResponse,
    ItineraryResponseData,
    ItineraryStop,
    QuerySummary,
    RecommendRequest,
    RecommendResponse,
    RecommendResponseData,
    RestaurantItem,
)
from semantic import Searcher

logger = logging.getLogger("ai_service")

# Bộ đệm toàn cục cho dữ liệu đã nạp sẵn
_warmup_done: bool = False
_scores_df: Optional[pd.DataFrame] = None
_aspect_labels = {
    "romantic_pct": "lãng mạn",
    "view_pct": "view đẹp",
    "food_pct": "món ăn ngon",
    "quiet_pct": "yên tĩnh",
    "ambience_pct": "không gian đẹp",
    "privacy_pct": "riêng tư",
    "service_pct": "phục vụ chu đáo",
    "price_pct": "giá cả hợp lý",
}

_restaurant_metadata: Optional[Dict[str, dict]] = None


def load_aspect_scores() -> pd.DataFrame:
    """Nạp bảng điểm khía cạnh chi tiết để trích xuất highlight_aspects."""
    global _scores_df
    if _scores_df is None:
        try:
            cols = ["restaurant_id", "food_score", "date_score", "couple_score"] + list(_aspect_labels.keys())
            _scores_df = pd.read_csv(cfg.SCORES, encoding="utf-8-sig", usecols=lambda c: c in cols).set_index("restaurant_id")
        except Exception as e:
            logger.warning("Không thể nạp bảng scores chi tiết (%s). Sẽ dùng fallback.", type(e).__name__)
            _scores_df = pd.DataFrame()
    return _scores_df


def load_restaurant_metadata() -> Dict[str, dict]:
    """Nạp metadata của 853 quán ăn từ restaurants_clean.csv (tọa độ, rating_mean, n_reviews, opening_hours, category).

    Quy tắc dữ liệu nghiêm ngặt:
    - community_stars = round(rating_mean / 2.0, 1) NẾU rating_mean hợp lệ VÀ n_reviews > 0.
    - KHÔNG dùng bayes_rating làm fallback cho community_stars.
    - Thiếu rating hợp lệ hoặc n_reviews == 0 -> community_stars = None (JSON serialize thành null).
    - Thiếu tọa độ -> latitude = None, longitude = None.
    - Thiếu giờ mở cửa -> opening_hours = None.
    """
    global _restaurant_metadata
    if _restaurant_metadata is None:
        try:
            from ranker import load_candidates
            cand = load_candidates()
            meta = {}
            for _, r in cand.iterrows():
                rid = str(r["restaurant_id"])

                # 1. Tọa độ GPS
                lat = None
                lon = None
                if bool(r.get("has_coords")) and pd.notna(r.get("latitude")) and pd.notna(r.get("longitude")):
                    try:
                        lat_val = float(r["latitude"])
                        lon_val = float(r["longitude"])
                        if -90.0 <= lat_val <= 90.0 and -180.0 <= lon_val <= 180.0:
                            lat = round(lat_val, 6)
                            lon = round(lon_val, 6)
                    except (ValueError, TypeError):
                        pass

                # 2. Điểm sao cộng đồng & review count (Tuân thủ nghiêm quy tắc)
                comm_stars = None
                rev_count = 0
                if pd.notna(r.get("n_reviews")):
                    try:
                        rev_count = max(0, int(r["n_reviews"]))
                    except (ValueError, TypeError):
                        rev_count = 0

                if pd.notna(r.get("rating_mean")) and rev_count > 0:
                    try:
                        r_mean = float(r["rating_mean"])
                        if 1.0 <= r_mean <= 10.0:
                            comm_stars = round(r_mean / 2.0, 1)
                    except (ValueError, TypeError):
                        pass

                # 3. Giờ mở cửa
                hours = None
                if pd.notna(r.get("opening_hours")):
                    h_str = str(r["opening_hours"]).strip()
                    if h_str and h_str.lower() != "nan":
                        hours = h_str

                # 4. Thể loại (place_type / cuisines)
                cat = None
                if pd.notna(r.get("place_type")):
                    pt_str = str(r["place_type"]).strip()
                    if pt_str and pt_str.lower() != "nan":
                        cat = pt_str
                if not cat and pd.notna(r.get("cuisines")):
                    c_str = str(r["cuisines"]).strip()
                    if c_str and c_str.lower() != "nan":
                        cat = c_str
                if not cat and pd.notna(r.get("category_raw")):
                    cr_str = str(r["category_raw"]).strip()
                    if cr_str and cr_str.lower() != "nan":
                        cat = cr_str

                p_min = int(r["price_min"]) if pd.notna(r.get("price_min")) else None
                p_max = int(r["price_max"]) if pd.notna(r.get("price_max")) else None
                p_mid = int(r["price_mid"]) if pd.notna(r.get("price_mid")) else None

                meta[rid] = {
                    "restaurant_id": rid,
                    "name": str(r.get("name", "")).strip(),
                    "district": str(r.get("district", "")).strip(),
                    "address": str(r.get("address", "")).strip() if pd.notna(r.get("address")) else None,
                    "latitude": lat,
                    "longitude": lon,
                    "has_coords": bool(r.get("has_coords")),
                    "community_stars": comm_stars,
                    "review_count": rev_count,
                    "opening_hours": hours,
                    "category": cat,
                    "price_min": p_min,
                    "price_max": p_max,
                    "price_mid": p_mid,
                    "date_score": float(r["date_score"]) if pd.notna(r.get("date_score")) else 0.7,
                    "couple_score": float(r["couple_score"]) if pd.notna(r.get("couple_score")) else 0.7,
                    "food_score": float(r["food_score"]) if pd.notna(r.get("food_score")) else 0.7,
                }
            _restaurant_metadata = meta
            logger.info(f"Đã nạp metadata cho {len(meta)} quán ăn từ restaurants_clean.csv.")
        except Exception as e:
            logger.error("Lỗi khi nạp metadata quán ăn (%s).", type(e).__name__)
            _restaurant_metadata = {}
    return _restaurant_metadata


_sandbox_restaurant_metadata: Optional[Dict[str, dict]] = None
_sandbox_id_aliases: Dict[str, str] = {}


def is_sandbox_v1_allowed() -> bool:
    """Kiểm tra xem chế độ Sandbox V1 có được phép kích hoạt hay không.

    Nguyên tắc bảo mật Feature Flag (Server-Gated Strict):
    1. Cấu hình tường minh cấp Server: Nếu ALLOW_SANDBOX_V1='true' -> Sandbox ON.
    2. Nếu ENV hoặc ENVIRONMENT được xác định rõ là môi trường phát triển/thử nghiệm
       ('development', 'dev', 'local', 'staging', 'test') -> Sandbox ON.
    3. Production ('production', 'prod') -> Sandbox OFF.
    4. Unknown/Missing environment (không set ENV hoặc ENV lạ) -> Sandbox OFF theo mặc định.
    5. Client tuyệt đối không thể tự vượt qua điều kiện server chỉ bằng cách gửi sandbox_v1=true.
    """
    allow_explicit = (os.getenv("ALLOW_SANDBOX_V1") or "").strip().lower() == "true"
    if allow_explicit:
        return True

    env = (os.getenv("ENV") or os.getenv("ENVIRONMENT") or "").strip().lower()
    if env in ("development", "dev", "local", "staging", "test"):
        return True

    # Unknown environment hoặc Production: Mặc định Sandbox OFF hoàn toàn
    return False


def load_sandbox_restaurant_metadata() -> Tuple[Dict[str, dict], Dict[str, str]]:
    """Nạp metadata của 3.072 địa điểm ăn uống từ Sandbox V1 dataset.

    Quy tắc dữ liệu nghiêm ngặt:
    - Định danh độc lập theo sandbox_id, hỗ trợ ánh xạ ngược từ original_id và osm_id.
    - Không bịa đặt rating/giá: nếu thiếu review hoặc giá -> None (null trong JSON).
    - Bảo đảm tính toàn vẹn độc lập với 853 quán Production.
    """
    global _sandbox_restaurant_metadata, _sandbox_id_aliases
    if _sandbox_restaurant_metadata is None:
        try:
            csv_path = Path(__file__).parent / "data" / "sandbox" / "restaurants_v1_sandbox.csv"
            if not csv_path.exists():
                csv_path = Path("data_new/sandbox_unified_restaurants.csv")
            if not csv_path.exists():
                logger.error(f"Sandbox dataset không tồn tại tại {csv_path}")
                return {}, {}

            df = pd.read_csv(csv_path, encoding="utf-8")
            meta = {}
            aliases = {}
            for _, r in df.iterrows():
                sid = str(r["sandbox_id"]).strip()
                tier = str(r.get("tier", "tier_2_discovery")).strip()

                lat = None
                lon = None
                if pd.notna(r.get("latitude")) and pd.notna(r.get("longitude")):
                    try:
                        lat_val = float(r["latitude"])
                        lon_val = float(r["longitude"])
                        if -90.0 <= lat_val <= 90.0 and -180.0 <= lon_val <= 180.0:
                            lat = round(lat_val, 6)
                            lon = round(lon_val, 6)
                    except (ValueError, TypeError):
                        pass

                rev_count = 0
                if pd.notna(r.get("review_count")):
                    try:
                        rev_count = max(0, int(r["review_count"]))
                    except (ValueError, TypeError):
                        rev_count = 0

                comm_stars = None
                # Dữ liệu đánh giá từ Foody sử dụng thang 10.0 (1.0 - 10.0).
                # Quy chuẩn sang thang 5 sao theo hợp đồng dữ liệu: comm_stars = round(r_val / 2.0, 1)
                if pd.notna(r.get("rating")) and rev_count > 0:
                    try:
                        r_val = float(r["rating"])
                        if 1.0 <= r_val <= 10.0:
                            comm_stars = round(r_val / 2.0, 1)
                    except (ValueError, TypeError):
                        pass

                cat = None
                if pd.notna(r.get("category")):
                    cat_str = str(r["category"]).strip()
                    if cat_str and cat_str.lower() != "nan":
                        cat = cat_str
                if not cat and pd.notna(r.get("cuisine")):
                    c_str = str(r["cuisine"]).strip()
                    if c_str and c_str.lower() != "nan":
                        cat = c_str

                p_min = int(r["price_min"]) if pd.notna(r.get("price_min")) else None
                p_max = int(r["price_max"]) if pd.notna(r.get("price_max")) else None
                p_mid = int((p_min + p_max) / 2) if (p_min is not None and p_max is not None) else p_min

                meta[sid] = {
                    "restaurant_id": sid,
                    "sandbox_id": sid,
                    "name": str(r.get("name", "")).strip(),
                    "district": str(r.get("district", "")).strip() if pd.notna(r.get("district")) else "",
                    "address": str(r.get("address", "")).strip() if pd.notna(r.get("address")) and str(r.get("address")).strip() != "nan" else None,
                    "latitude": lat,
                    "longitude": lon,
                    "has_coords": lat is not None and lon is not None,
                    "community_stars": comm_stars,
                    "review_count": rev_count,
                    "opening_hours": None,
                    "category": cat,
                    "price_min": p_min,
                    "price_max": p_max,
                    "price_mid": p_mid,
                    "tier": tier,
                    "data_status": str(r.get("data_status", "")),
                    "source_license": str(r.get("source_license", "OpenStreetMap (ODbL)")),
                    "date_score": 0.75,
                    "couple_score": 0.75,
                    "food_score": 0.75,
                }

                orig_id = str(r.get("original_id", "")).strip()
                if orig_id and orig_id != "nan" and orig_id != sid:
                    aliases[orig_id] = sid
                if pd.notna(r.get("osm_id")):
                    try:
                        osm_num = int(r["osm_id"])
                        aliases[str(osm_num)] = sid
                        aliases[f"osm_{osm_num}"] = sid
                    except (ValueError, TypeError):
                        pass

            _sandbox_restaurant_metadata = meta
            _sandbox_id_aliases = aliases
            logger.info(f"Đã nạp metadata cho {len(meta)} địa điểm từ Sandbox dataset ({csv_path}).")
        except Exception as e:
            logger.error("Lỗi khi nạp metadata sandbox (%s).", type(e).__name__)
            _sandbox_restaurant_metadata = {}
            _sandbox_id_aliases = {}
    return _sandbox_restaurant_metadata, _sandbox_id_aliases


def find_restaurant(res_id: str, meta: Dict[str, dict], aliases: Optional[Dict[str, str]] = None) -> Optional[dict]:
    """Tìm địa điểm theo mã định danh hoặc alias độc lập với thứ tự file CSV."""
    if res_id in meta:
        return meta[res_id]
    if aliases and res_id in aliases:
        canonical_id = aliases[res_id]
        if canonical_id in meta:
            return meta[canonical_id]
    return None


def warmup_engine():
    """Khởi tạo một lần toàn bộ mô hình và dữ liệu khi khởi động service."""
    global _warmup_done
    if _warmup_done:
        return

    logger.info("Bắt đầu khởi động và làm ấm (warm-up) AI Recommendation Engine...")
    start_time = time.time()

    # 1. Nạp và kiểm tra tương thích embedding provider
    provider = get_embedding_provider()
    logger.info(f"Đang làm ấm Embedding Provider: {provider.model_name} (dim={provider.dimension})")
    _ = provider.embed_query("warmup truy vấn khởi động")

    # 2. Nạp Searcher và vector index
    import semantic
    if semantic._searcher is None:
        semantic._searcher = Searcher()
    logger.info(f"Đã nạp Vector Index với {len(semantic._searcher.rest)} quán ăn.")

    # 3. Nạp bảng ứng viên và scores
    from ranker import load_candidates
    _ = load_candidates()
    _ = load_aspect_scores()
    _ = load_restaurant_metadata()

    _warmup_done = True
    elapsed = time.time() - start_time
    logger.info(f"Hoàn tất làm ấm AI Engine trong {elapsed:.2f} giây.")


def get_engine_status() -> HealthResponse:
    """Lấy trạng thái vận hành hiện tại của Engine."""
    provider = get_embedding_provider()
    import semantic
    index_loaded = semantic._searcher is not None
    total_rest = len(semantic._searcher.rest) if index_loaded else 0

    return HealthResponse(
        status="healthy",
        service="couple-assistant-ai-engine",
        model=provider.model_name,
        dimension=provider.dimension,
        index_loaded=index_loaded,
        total_restaurants=total_rest,
        version="1.0.0",
    )


def _get_highlight_aspects(restaurant_id: str, scores_df: pd.DataFrame) -> List[str]:
    """Trích xuất 2-3 khía cạnh nổi bật nhất của quán ăn dựa trên phân vị ABSA."""
    if scores_df.empty or restaurant_id not in scores_df.index:
        return ["không gian hẹn hò"]

    row = scores_df.loc[restaurant_id]
    highlights = []

    # Ưu tiên các khía cạnh có phân vị >= 0.70 (top 30%)
    scored_aspects = []
    for col, label in _aspect_labels.items():
        if col in row and pd.notna(row[col]):
            scored_aspects.append((label, float(row[col])))

    # Sắp xếp giảm dần theo phân vị
    scored_aspects.sort(key=lambda x: x[1], reverse=True)

    # Chọn tối đa 3 khía cạnh có điểm cao nhất
    for label, score in scored_aspects[:3]:
        if score >= 0.60:
            highlights.append(label)

    return highlights or ["không gian hẹn hò", "món ăn vừa miệng"]


_sandbox_engine = None


def get_sandbox_engine():
    global _sandbox_engine
    if _sandbox_engine is None:
        from sandbox_recommend import SandboxRecommendationEngine
        _sandbox_engine = SandboxRecommendationEngine()
    return _sandbox_engine


def _execute_sandbox_recommendation(request: RecommendRequest, p_a: Person, p_b: Person, start_time: float) -> RecommendResponse:
    """Thực thi gợi ý qua Sandbox Two-Tier Recommendation Engine (Development Mode)."""
    from sandbox_recommend import Person as SandPerson
    engine = get_sandbox_engine()

    sand_a = SandPerson(p_a.name, location=p_a.location, budget_max=p_a.budget_max)
    sand_b = SandPerson(p_b.name, location=p_b.location, budget_max=p_b.budget_max)

    k_total = request.limit
    k_ranked = max(1, k_total // 2)
    k_discovery = k_total - k_ranked

    res = engine.recommend(
        query=request.query,
        person_a=sand_a,
        person_b=sand_b,
        k_ranked=k_ranked,
        k_discovery=k_discovery,
        user_budget=min([b for b in (p_a.budget_max, p_b.budget_max) if b is not None], default=None)
    )

    t1_list = res.get("tier_1_ranked", [])
    t2_list = res.get("tier_2_discovery", [])

    # Proximity-aware ordering: Nếu cặp đôi ở vùng xa (Tier 1 gần nhất > 15km) và có Tier 2 địa phương (<= 15km),
    # đưa các quán Tier 2 địa phương lên trước để người dùng ngoại thành nhận đúng quán gần.
    t1_close = [it for it in t1_list if it.get("geo_dist_km", {}).get("max_distance_km", 999.0) <= 15.0]
    t2_close = [it for it in t2_list if it.get("geo_dist_km", {}).get("max_distance_km", 999.0) <= 15.0]

    if not t1_close and t2_close:
        combined_candidates = [(it, "tier_2") for it in t2_list] + [(it, "tier_1") for it in t1_list]
    else:
        combined_candidates = [(it, "tier_1") for it in t1_list] + [(it, "tier_2") for it in t2_list]

    items: List[RestaurantItem] = []
    current_rank = 1

    def _clean_str(val):
        if val is None or pd.isna(val):
            return None
        s = str(val).strip()
        return None if s.lower() == "nan" or not s else s

    for it, tier_type in combined_candidates:
        rid = it.get("sandbox_id")
        addr = _clean_str(it.get("address"))
        distr = _clean_str(it.get("district"))
        cat = _clean_str(it.get("category"))

        if tier_type == "tier_1":
            items.append(
                RestaurantItem(
                    rank=current_rank,
                    restaurant_id=rid,
                    name=it["name"],
                    district=distr,
                    address=addr,
                    latitude=it.get("latitude"),
                    longitude=it.get("longitude"),
                    price_min=it.get("price_min"),
                    price_max=it.get("price_max"),
                    community_stars=round(float(it["rating"]) / 2.0, 1) if (it.get("rating") is not None and it.get("review_count", 0) > 0) else None,
                    review_count=it.get("review_count", 0),
                    opening_hours=None,
                    category=cat,
                    group_score=it.get("rank_score", 0.85),
                    food_score=it.get("rank_score", 0.85),
                    date_score=it.get("rank_score", 0.85),
                    tradeoff_label="Xác minh đánh giá & giá đầy đủ",
                    explanation=f"Quán {it['name']} ({distr}) đạt chuẩn xếp hạng đầy đủ với điểm số hòa hợp {it.get('rank_score', 0.85):.2f}.",
                    highlight_aspects=["ẩm thực chọn lọc", "đánh giá thực tế"],
                    tier="tier_1_ranked",
                    data_status="ranking_ready",
                    source_license="Proprietary",
                    price_status=None,
                    rating_status=None,
                    geo_dist_km=it.get("geo_dist_km"),
                    image_url=None,
                    image_attribution=None
                )
            )
        else:
            license_type = it.get("source_license", "ODbL-1.0")
            items.append(
                RestaurantItem(
                    rank=current_rank,
                    restaurant_id=rid,
                    name=it["name"],
                    district=distr,
                    address=addr,
                    latitude=it.get("latitude"),
                    longitude=it.get("longitude"),
                    price_min=None,
                    price_max=None,
                    community_stars=None,
                    review_count=0,
                    opening_hours=None,
                    category=cat,
                    group_score=it.get("discovery_score", 0.70),
                    food_score=None,
                    date_score=None,
                    tradeoff_label="Địa điểm khám phá quanh bạn",
                    explanation=f"Địa điểm {it['name']} ({distr}) được định vị quanh vị trí của hai bạn qua dữ liệu OpenStreetMap. Chưa có đánh giá cộng đồng và khoảng giá cụ thể.",
                    highlight_aspects=["địa điểm mới", "gần vị trí hẹn"],
                    tier="tier_2_discovery",
                    data_status="discovery_ready",
                    source_license=license_type,
                    price_status=it.get("price_status", "Chưa có thông tin giá"),
                    rating_status=it.get("community_rating_status", "Chưa có đánh giá cộng đồng"),
                    geo_dist_km=it.get("geo_dist_km"),
                    image_url=None,
                    image_attribution=None
                )
            )
        current_rank += 1

    eff_budget = res.get("shared_budget")
    query_summary = QuerySummary(
        parsed_districts=res.get("districts_filtered") or [],
        shared_budget=float(eff_budget) if eff_budget is not None else None,
        fairness_score=0.90,
        semantic_query=request.query
    )

    elapsed_ms = round((time.time() - start_time) * 1000, 2)
    debug_log = {
        "execution_time_ms": elapsed_ms,
        "mode": "sandbox_v1_two_tier",
        "n_ranked": len(res.get("tier_1_ranked", [])),
        "n_discovery": len(res.get("tier_2_discovery", [])),
        "llm_used": False
    }

    return RecommendResponse(
        status="success",
        data=RecommendResponseData(
            query_summary=query_summary,
            items=items,
            debug_log=debug_log
        )
    )


def execute_recommendation(request: RecommendRequest) -> RecommendResponse:
    """Thực thi gợi ý quán ăn cho cặp đôi theo request."""
    start_time = time.time()

    # Đảm bảo engine đã được làm ấm
    if not _warmup_done:
        warmup_engine()

    # 1. Chuyển đổi dữ liệu Person A và Person B
    weights_a = request.person_a.weights.model_dump(exclude_none=True) if request.person_a.weights else {}
    loc_a = (request.person_a.latitude, request.person_a.longitude) if request.person_a.latitude is not None and request.person_a.longitude is not None else None
    person_a = Person(
        name=request.person_a.name,
        location=loc_a,
        budget_max=request.person_a.budget_max,
        weights=weights_a,
    )

    weights_b = request.person_b.weights.model_dump(exclude_none=True) if request.person_b.weights else {}
    loc_b = (request.person_b.latitude, request.person_b.longitude) if request.person_b.latitude is not None and request.person_b.longitude is not None else None
    person_b = Person(
        name=request.person_b.name,
        location=loc_b,
        budget_max=request.person_b.budget_max,
        weights=weights_b,
    )

    # 1.1 Kiểm tra kích hoạt Development Sandbox V1 Two-Tier Engine với Server Security Gate
    requested_sandbox = request.sandbox_v1 if request.sandbox_v1 is not None else getattr(cfg, "SANDBOX_V1_ENABLED", False)
    if requested_sandbox:
        if is_sandbox_v1_allowed():
            return _execute_sandbox_recommendation(request, person_a, person_b, start_time)
        else:
            logger.warning("Sandbox V1 recommendation requested but rejected by server security gate. Falling back to Production Baseline.")

    # 2. Gọi hàm recommend của Engine gốc
    # use_llm mặc định False cho MVP cục bộ để bảo đảm độ trễ thấp và độc lập
    engine_result = recommend(
        query=request.query,
        a=person_a,
        b=person_b,
        k=request.limit,
        use_llm=request.use_llm,
        geo_aware=request.geo_aware,
        ranking_v2=request.ranking_v2,
    )

    parsed = engine_result.get("parsed", {})
    ranked_frame = engine_result.get("ranked_frame")
    ranking_log = engine_result.get("ranking_log", {})
    scores_df = load_aspect_scores()

    # 3. Tính toán Fairness Score giữa 2 người (1 - độ chênh lệch TOPSIS trung bình)
    fairness_score = 0.85  # mặc định
    if ranked_frame is not None and f"topsis_{person_a.name}" in ranked_frame.columns and f"topsis_{person_b.name}" in ranked_frame.columns:
        diff = np.abs(ranked_frame[f"topsis_{person_a.name}"] - ranked_frame[f"topsis_{person_b.name}"])
        fairness_score = float(np.clip(1.0 - diff.mean(), 0.0, 1.0))

    # 4. Tạo QuerySummary
    districts = parsed.get("districts") or []
    eff_budget = parsed.get("budget_per_person") or shared_budget(person_a, person_b)
    semantic_q = parsed.get("semantic_query") or request.query

    query_summary = QuerySummary(
        parsed_districts=districts,
        shared_budget=float(eff_budget) if eff_budget is not None else None,
        fairness_score=round(fairness_score, 3),
        semantic_query=semantic_q,
    )

    # 5. Định dạng danh sách RestaurantItem
    items: List[RestaurantItem] = []
    raw_items = engine_result.get("items", [])

    for item in raw_items:
        rid = item["restaurant_id"]
        food_score = None
        date_score = None

        if ranked_frame is not None and rid in ranked_frame["restaurant_id"].values:
            row = ranked_frame[ranked_frame["restaurant_id"] == rid].iloc[0]
            if "food_score" in row and pd.notna(row["food_score"]):
                food_score = round(float(row["food_score"]), 3)
            if "date_score" in row and pd.notna(row["date_score"]):
                date_score = round(float(row["date_score"]), 3)

        aspects = _get_highlight_aspects(rid, scores_df)
        meta = load_restaurant_metadata().get(rid, {})

        # Fallback lời giải thích nếu use_llm=False
        explanation = item.get("explanation")
        if not explanation:
            tradeoff = item.get("tradeoff_label")
            district_str = f" tại {item.get('district')}" if item.get("district") else ""
            explanation = f"Quán {item['name']}{district_str} có điểm hòa hợp cặp đôi {item['group_score']:.2f}. "
            if tradeoff:
                explanation += f"Đặc điểm: {tradeoff}. "
            if aspects:
                explanation += f"Nổi bật về {', '.join(aspects)}."

        items.append(
            RestaurantItem(
                rank=item["rank"],
                restaurant_id=rid,
                name=item["name"],
                district=item.get("district"),
                address=item.get("address"),
                latitude=meta.get("latitude"),
                longitude=meta.get("longitude"),
                price_min=item.get("price_min"),
                price_max=item.get("price_max"),
                community_stars=meta.get("community_stars"),
                review_count=meta.get("review_count", 0),
                opening_hours=meta.get("opening_hours"),
                category=meta.get("category"),
                group_score=item["group_score"],
                food_score=food_score,
                date_score=date_score,
                tradeoff_label=item.get("tradeoff_label"),
                explanation=explanation,
                highlight_aspects=aspects,
                image_url=None,
                image_attribution=None,
            )
        )

    elapsed_ms = round((time.time() - start_time) * 1000, 2)
    debug_log = {
        "execution_time_ms": elapsed_ms,
        "n_candidates": ranking_log.get("n_candidates"),
        "n_after_semantic": ranking_log.get("n_after_semantic"),
        "thresholds": ranking_log.get("thresholds"),
        "llm_used": request.use_llm,
    }

    return RecommendResponse(
        status="success",
        data=RecommendResponseData(
            query_summary=query_summary,
            items=items,
            debug_log=debug_log,
        ),
    )


# ================= Phase 1B: Itinerary Planning Helper Functions & Logic =================

def haversine_distance_km(lat1: Optional[float], lon1: Optional[float], lat2: Optional[float], lon2: Optional[float]) -> Optional[float]:
    """Tính khoảng cách đường chim bay theo công thức Haversine (km)."""
    if lat1 is None or lon1 is None or lat2 is None or lon2 is None:
        return None
    try:
        r = 6371.0
        dlat = math.radians(lat2 - lat1)
        dlon = math.radians(lon2 - lon1)
        a = (
            math.sin(dlat / 2.0) ** 2
            + math.cos(math.radians(lat1))
            * math.cos(math.radians(lat2))
            * math.sin(dlon / 2.0) ** 2
        )
        c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
        return round(r * c, 2)
    except Exception:
        return None


def parse_time_minutes(t_str: str) -> int:
    """Chuyển chuỗi HH:mm thành số phút tính từ 00:00."""
    try:
        parts = t_str.strip().split(":")
        return int(parts[0]) * 60 + int(parts[1])
    except Exception:
        return 18 * 60  # Mặc định 18:00 nếu chuỗi không hợp lệ


def format_time_minutes(minutes: int) -> str:
    """Chuyển số phút thành chuỗi định dạng HH:mm (hỗ trợ xoay vòng 24h)."""
    m = minutes % (24 * 60)
    h = m // 60
    mins = m % 60
    return f"{h:02d}:{mins:02d}"


def add_minutes(time_str: str, delta: int) -> str:
    """Cộng thêm số phút vào thời gian HH:mm."""
    return format_time_minutes(parse_time_minutes(time_str) + delta)


def check_hours_compatibility(hours_str: Optional[str], sched_start: str, sched_end: str) -> Tuple[str, str, bool]:
    """Kiểm tra độ tương thích giữa khung giờ hẹn và giờ mở cửa tham khảo từ dữ liệu thực tế.

    Returns:
        (hours_compatibility, hours_notes, is_compatible)
        trong đó hours_compatibility thuộc: COMPATIBLE | POTENTIAL_CONFLICT | UNKNOWN_OR_UNPARSED
    """
    if not hours_str or str(hours_str).lower() == "nan" or not str(hours_str).strip():
        return (
            "UNKNOWN_OR_UNPARSED",
            "Hệ thống chưa có thông tin giờ mở cửa tham khảo từ dữ liệu. Khuyến nghị bạn chủ động liên hệ quán trước khi đến.",
            False,
        )

    s_start_m = parse_time_minutes(sched_start)
    s_end_m = parse_time_minutes(sched_end)

    intervals = hours_str.split("|")
    matched = False
    valid_intervals = 0

    for inter in intervals:
        m = re.match(r"^\s*(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\s*$", inter.strip())
        if not m:
            continue
        valid_intervals += 1
        o_start_m = parse_time_minutes(m.group(1))
        o_end_m = parse_time_minutes(m.group(2))

        # Khung giờ mở cả ngày / 24h (ví dụ: 00:00 - 23:59, 00:00 - 24:00, 00:00 - 00:00)
        if o_start_m == 0 and (o_end_m >= 23 * 60 + 50 or o_end_m == 0):
            matched = True
            break

        # Khung giờ mở xuyên đêm qua nửa đêm (ví dụ: 17:00 - 02:00)
        if o_end_m <= o_start_m:
            o_end_m_adj = o_end_m + 24 * 60
            s_end_m_adj = s_end_m + 24 * 60 if s_end_m <= s_start_m else s_end_m
            if (s_start_m >= o_start_m and s_end_m_adj <= o_end_m_adj) or (s_start_m < o_end_m and s_end_m <= o_end_m):
                matched = True
                break
        else:
            if o_start_m <= s_start_m and s_end_m <= o_end_m:
                matched = True
                break

    if valid_intervals == 0:
        return (
            "UNKNOWN_OR_UNPARSED",
            f"Định dạng giờ mở cửa tham khảo ({hours_str}) chưa thể xác định tự động. Khuyến nghị liên hệ quán để xác nhận.",
            False,
        )

    if matched:
        return (
            "COMPATIBLE",
            f"Khung giờ hẹn ({sched_start} - {sched_end}) phù hợp với giờ mở cửa tham khảo ({hours_str}). Lưu ý giờ phục vụ thực tế có thể thay đổi vào cuối tuần hoặc ngày lễ.",
            True,
        )
    else:
        return (
            "POTENTIAL_CONFLICT",
            f"Khung giờ hẹn ({sched_start} - {sched_end}) có thể nằm ngoài khung giờ mở cửa tham khảo ({hours_str}). Khuyến nghị liên hệ quán xác nhận giờ phục vụ.",
            False,
        )


def verify_opening_hours(hours_str: Optional[str], sched_start: str, sched_end: str) -> Tuple[bool, str]:
    """Hàm bọc tương thích ngược phục vụ các bài test và module cũ."""
    status, notes, is_compat = check_hours_compatibility(hours_str, sched_start, sched_end)
    return is_compat, notes


def build_google_maps_place_url(name: str, district: Optional[str], lat: Optional[float], lon: Optional[float]) -> str:
    """Tạo liên kết Google Maps tìm kiếm/chỉ đường tới 1 địa điểm."""
    if lat is not None and lon is not None:
        return f"https://www.google.com/maps/search/?api=1&query={lat:.6f},{lon:.6f}"
    dist_str = f", {district}" if district else ""
    q = quote_plus(f"{name}{dist_str}, TP. Hồ Chí Minh")
    return f"https://www.google.com/maps/search/?api=1&query={q}"


def build_google_maps_route_url(stops: List[dict]) -> str:
    """Tạo liên kết chỉ đường nhiều chặng (Multi-stop Route) theo chuẩn Google Maps Universal URL."""
    if not stops:
        return "https://www.google.com/maps"
    if len(stops) == 1:
        s = stops[0]
        return build_google_maps_place_url(s["name"], s.get("district"), s.get("latitude"), s.get("longitude"))

    def stop_to_loc(s: dict) -> str:
        if s.get("latitude") is not None and s.get("longitude") is not None:
            return f"{s['latitude']:.6f},{s['longitude']:.6f}"
        dist_str = f", {s.get('district')}" if s.get("district") else ""
        return quote_plus(f"{s['name']}{dist_str}, TP. Hồ Chí Minh")

    origin = stop_to_loc(stops[0])
    destination = stop_to_loc(stops[-1])

    if len(stops) == 2:
        return f"https://www.google.com/maps/dir/?api=1&origin={origin}&destination={destination}"
    else:
        waypoints = "|".join(stop_to_loc(s) for s in stops[1:-1])
        return f"https://www.google.com/maps/dir/?api=1&origin={origin}&destination={destination}&waypoints={waypoints}"


def get_venue_nature(cand: dict) -> str:
    """Xác định bản chất thể loại của địa điểm dựa trên category và tên quán:
    MEAL | COFFEE_DESSERT | CHILL_BAR | STREET_FOOD | EXCLUDED
    Hỗ trợ cả phân loại Foody tiếng Việt và phân loại OpenStreetMap.
    """
    cat = (cand.get("category") or "").strip()
    name = (cand.get("name") or "").lower()

    if cat in ["Shop Online", "Giao cơm văn phòng"]:
        return "EXCLUDED"

    if cat in ["Bar/Pub", "Beer club"] or any(k in name for k in ["bar", "pub", "lounge", "cocktail", "beer club", "rooftop", "wine"]):
        if "barbecue" in name and cat in ["Nhà hàng", "Quán ăn", "restaurant"]:
            return "MEAL"
        return "CHILL_BAR"

    if cat in ["Café/Dessert", "Tiệm bánh", "cafe", "bakery", "ice_cream"] or any(k in name for k in ["coffee", "cà phê", "café", "cafe", "tea", "trà sữa", "dessert", "bakery", "tiệm bánh", "kem"]):
        return "COFFEE_DESSERT"

    if cat in ["Ăn vặt/vỉa hè", "fast_food", "food_court"] or any(k in name for k in ["cá viên", "ăn vặt", "trà chanh"]):
        return "STREET_FOOD"

    return "MEAL"


def is_distinct_and_suitable_for_stop3(cand: dict, chosen_stops: List[dict]) -> bool:
    """Kiểm tra ứng viên chặng 3 có thực sự tạo giá trị trải nghiệm khác biệt, không trùng thương hiệu hay thể loại.

    Quy tắc nghiệp vụ khắt khe:
    1. TUYỆT ĐỐI không nhận Ăn vặt/vỉa hè, Quán ăn, hoặc đồ ăn mặn/nặng làm chặng 3.
    2. Loại trừ triệt để tokbokki, mì cay, bánh gạo, cá viên, bánh tráng, v.v.
    3. Không trùng thương hiệu với các chặng trước.
    4. Chỉ chấp nhận CHILL_BAR hoặc Tiệm bánh / Kem / Chè / Dessert ngọt chuyên biệt.
    """
    c_name = (cand.get("name") or "").lower()
    c_cat = (cand.get("category") or "").strip()

    # 1. Loại trừ các category ẩm thực mặn hoặc ăn vặt đường phố
    if c_cat in ["Ăn vặt/vỉa hè", "Quán ăn", "Nhà hàng", "Ăn chay", "Sang trọng", "restaurant", "fast_food", "food_court"]:
        return False

    # 2. Loại trừ các món mặn / ăn vặt bị lọt từ khóa
    forbidden_food = [
        "tokbokki", "mì cay", "bánh gạo", "cá viên", "bánh tráng", "bánh mì",
        "bánh cuốn", "bánh xèo", "bánh canh", "nướng", "lẩu", "bún", "phở",
        "hủ tiếu", "cháo", "ốc", "cơm", "gà rán", "xiên que",
    ]
    if any(fb in c_name for fb in forbidden_food):
        return False

    # 3. Kiểm tra trùng lặp thương hiệu
    c_first_word = c_name.split()[0] if c_name else ""
    for s in chosen_stops:
        s_name = (s.get("name") or "").lower()
        if c_first_word and len(c_first_word) >= 3 and s_name.startswith(c_first_word):
            return False
        if (cand.get("name") or "") == (s.get("name") or ""):
            return False

    nature = get_venue_nature(cand)

    # 4. Bar/Pub chuẩn chill
    if nature == "CHILL_BAR":
        return True

    # 5. Tiệm bánh ngọt chuẩn / tiệm kem
    if c_cat in ["Tiệm bánh", "bakery", "ice_cream"]:
        return True

    has_coffee_stop = any(s.get("place_category") in ["Café/Dessert", "cafe"] for s in chosen_stops)
    if has_coffee_stop:
        # Nếu đã có Cafe ở chặng trước, chỉ chấp nhận kem / dessert / chè / sweet / patisserie
        if any(w in c_name for w in ["kem ", "ice cream", "gelato", "chè ", "dessert", "sweet", "patisserie"]):
            return True
        return False

    # 6. Nếu chưa có Cafe/Dessert nào ở các chặng trước
    if nature == "COFFEE_DESSERT":
        return True

    return False

    return False


def generate_itinerary(request: ItineraryRequest) -> ItineraryResponse:
    """Sinh lịch trình hẹn hò đa chặng (2 hoặc 3 chặng), cố định quán người dùng đã chọn.

    Tuân thủ các nguyên tắc nghiệp vụ cốt lõi:
    1. Giữ cố định quán người dùng chọn làm Chặng 1.
    2. Phân loại vai trò chặng chính xác (MAIN_MEAL, COFFEE_CHAT, CHILL_BAR, LIGHT_DESSERT, STREET_FOOD).
    3. Không ép 3 chặng nếu không có điểm chill/dessert phù hợp ở gần; tự động tối ưu 2 chặng lịch sự.
    4. Không tự tiện gán nhãn quán ăn là CHILL_WALK.
    5. Bảo toàn cá nhân hóa cặp đôi dựa trên điểm ABSA có sẵn trong _scores_df và ngân sách chung.
    6. Tính toán chi phí trung thực: giá trong dataset là giá 1 người, cặp đôi = 2 x giá 1 người.
    7. Minh bạch về giờ mở cửa tham khảo và khoảng cách Haversine.
    """
    use_sandbox = bool(request.sandbox_v1) and is_sandbox_v1_allowed()
    if request.sandbox_v1 and not use_sandbox:
        logger.warning("Sandbox V1 itinerary requested but rejected by server security gate. Falling back to Production Baseline.")

    if use_sandbox:
        meta, aliases = load_sandbox_restaurant_metadata()
    else:
        meta = load_restaurant_metadata()
        aliases = {}

    fixed_res = find_restaurant(request.fixed_restaurant_id, meta, aliases)
    if not fixed_res:
        raise HTTPException(
            status_code=404,
            detail=f"Không tìm thấy quán ăn chính đã chọn với ID: {request.fixed_restaurant_id}",
        )

    canonical_fixed_id = fixed_res["restaurant_id"]

    # Chuẩn hóa giờ bắt đầu
    start_time = request.start_time or "18:00"
    if not re.match(r"^([01]?[0-9]|2[0-3]):[0-5][0-9]$", start_time):
        start_time = "18:00"

    requested_stops = request.num_stops if request.num_stops in (2, 3) else 3

    # Phân loại Chặng 1 (Quán chính cố định)
    nature_1 = get_venue_nature(fixed_res)
    cat_1 = fixed_res.get("category")

    if nature_1 == "MEAL":
        s1_role = "MAIN_MEAL"
        s1_title = "Bữa tối ẩm thực"
        s1_type = "DINING"
        s1_duration = 90
    elif nature_1 == "COFFEE_DESSERT":
        s1_role = "COFFEE_CHAT"
        s1_title = "Cà phê & Trò chuyện"
        s1_type = "COFFEE_DESSERT"
        s1_duration = 75
    elif nature_1 == "CHILL_BAR":
        s1_role = "CHILL_BAR"
        s1_title = "Không gian Chill & Trò chuyện đêm"
        s1_type = "CHILL_BAR"
        s1_duration = 90
    else:  # STREET_FOOD
        s1_role = "STREET_FOOD"
        s1_title = "Khám phá ẩm thực đường phố"
        s1_type = "DINING"
        s1_duration = 60

    s1_start = start_time
    s1_end = add_minutes(s1_start, s1_duration)
    s1_compat, s1_note, s1_verified = check_hours_compatibility(fixed_res.get("opening_hours"), s1_start, s1_end)

    p_min_1 = fixed_res.get("price_min")
    p_max_1 = fixed_res.get("price_max")
    if p_min_1 is not None and p_max_1 is not None:
        cost_c_min_1 = p_min_1 * 2
        cost_c_max_1 = p_max_1 * 2
        cost_c_est_1 = int((p_min_1 + p_max_1) / 2) * 2
        is_price_avail_1 = True
    elif p_min_1 is not None:
        cost_c_min_1 = p_min_1 * 2
        cost_c_max_1 = None
        cost_c_est_1 = p_min_1 * 2
        is_price_avail_1 = True
    else:
        cost_c_min_1 = None
        cost_c_max_1 = None
        cost_c_est_1 = None
        is_price_avail_1 = False

    stop1_dict = {
        "stop_order": 1,
        "stop_role": s1_role,
        "role_title": s1_title,
        "stop_type": s1_type,
        "is_fixed": True,
        "restaurant_id": canonical_fixed_id,
        "name": fixed_res.get("name") or "Quán chính đã chọn",
        "district": fixed_res.get("district") or "",
        "address": fixed_res.get("address"),
        "latitude": fixed_res.get("latitude"),
        "longitude": fixed_res.get("longitude"),
        "place_category": cat_1,
        "category": cat_1,
        "community_stars": fixed_res.get("community_stars"),
        "review_count": fixed_res.get("review_count", 0),
        "price_min": p_min_1,
        "price_max": p_max_1,
        "price_unit": "VND/người",
        "cost_couple_min": cost_c_min_1,
        "cost_couple_max": cost_c_max_1,
        "cost_couple_estimated": cost_c_est_1,
        "estimated_cost_per_person": int(cost_c_est_1 / 2) if cost_c_est_1 else None,
        "estimated_cost_couple": cost_c_est_1,
        "is_price_available": is_price_avail_1,
        "is_cost_certain": is_price_avail_1 and (p_max_1 is not None),
        "scheduled_start_time": s1_start,
        "scheduled_end_time": s1_end,
        "opening_hours_reference": fixed_res.get("opening_hours"),
        "opening_hours": fixed_res.get("opening_hours"),
        "hours_compatibility": s1_compat,
        "is_hours_verified": s1_verified,
        "hours_notes": s1_note,
        "opening_hours_note": s1_note,
        "travel_buffer_minutes": 15,
        "haversine_distance_from_previous_km": None,
        "google_maps_place_url": build_google_maps_place_url(
            fixed_res.get("name") or "", fixed_res.get("district"), fixed_res.get("latitude"), fixed_res.get("longitude")
        ),
        "image_url": None,
        "image_attribution": None,
    }

    chosen_stops = [stop1_dict]
    exclude_set = set(request.exclude_ids or [])
    exclude_set.add(request.fixed_restaurant_id)
    exclude_set.add(canonical_fixed_id)

    # Khai thác Couple Context & Ngân sách
    person_a = request.person_a
    person_b = request.person_b
    query_text = (request.query or "").lower().strip()
    target_vibes = [v.lower().strip() for v in (request.target_vibes or [])]

    couple_budget = request.total_budget_couple
    if couple_budget is None and person_a and person_b and person_a.budget_max and person_b.budget_max:
        couple_budget = int(person_a.budget_max + person_b.budget_max)

    scores_df = load_aspect_scores()

    # --- CHỌN CHẶNG 2: Vai trò bổ trợ cân xứng ---
    if s1_role in ["MAIN_MEAL", "STREET_FOOD"]:
        target_s2_nature = "COFFEE_DESSERT"
        s2_role = "COFFEE_CHAT"
        s2_title = "Cà phê & Trò chuyện"
        s2_type = "COFFEE_DESSERT"
        s2_duration = 75
    elif s1_role == "COFFEE_CHAT":
        target_s2_nature = "MEAL"
        s2_role = "MAIN_MEAL"
        s2_title = "Bữa tối ẩm thực"
        s2_type = "DINING"
        s2_duration = 90
    else:  # CHILL_BAR
        target_s2_nature = "COFFEE_DESSERT"
        s2_role = "COFFEE_CHAT"
        s2_title = "Cà phê & Trò chuyện"
        s2_type = "COFFEE_DESSERT"
        s2_duration = 75

    s2_sched_start = add_minutes(s1_end, 15)
    s2_sched_end = add_minutes(s2_sched_start, s2_duration)

    scored_s2 = []
    current_cost = cost_c_est_1 or 0
    seen_venues_s2 = set()

    for rid, cand in meta.items():
        cand_id = cand["restaurant_id"]
        if cand_id in seen_venues_s2 or cand_id in exclude_set or rid in exclude_set:
            continue
        seen_venues_s2.add(cand_id)

        if cand.get("name") == fixed_res.get("name"):
            continue
        nature = get_venue_nature(cand)
        if nature != target_s2_nature:
            continue

        # 1. Khoảng cách địa lý từ Chặng 1
        dist = haversine_distance_km(
            fixed_res.get("latitude"), fixed_res.get("longitude"),
            cand.get("latitude"), cand.get("longitude"),
        )
        if dist is not None:
            # Bán kính mục tiêu tối đa 3.5 km; nới rộng tối đa 5.0 km nếu ngoại thành thưa quán
            if dist > 5.0:
                continue
            dist_score = max(0.0, 1.0 - (dist / 3.5))
        else:
            dist_score = 0.35

        district_bonus = 0.25 if cand.get("district") == fixed_res.get("district") else 0.0
        target_radius_bonus = 0.35 if (dist is not None and dist <= 3.5) else 0.0
        spatial_score = dist_score + district_bonus + target_radius_bonus

        # 2. Cân bằng vị trí Bạn A & Bạn B
        if person_a and person_b and person_a.latitude and person_b.latitude and cand.get("latitude"):
            da = haversine_distance_km(person_a.latitude, person_a.longitude, cand["latitude"], cand["longitude"]) or 5.0
            db = haversine_distance_km(person_b.latitude, person_b.longitude, cand["latitude"], cand["longitude"]) or 5.0
            diff = abs(da - db)
            geo_fairness = max(0.0, 1.0 - (diff / 10.0))
        else:
            geo_fairness = 0.5

        # 3. ABSA Aspect Matching
        c_score = cand.get("couple_score", 0.7)
        d_score = cand.get("date_score", 0.7)
        vibe_bonus = 0.0
        if rid in scores_df.index:
            row = scores_df.loc[rid]
            if any(k in query_text or any(k in v for v in target_vibes) for k in ["lãng mạn", "romantic"]):
                vibe_bonus += float(row.get("romantic_pct", 0.5)) * 0.25
            if any(k in query_text or any(k in v for v in target_vibes) for k in ["view", "ngắm cảnh"]):
                vibe_bonus += float(row.get("view_pct", 0.5)) * 0.25
            if any(k in query_text or any(k in v for v in target_vibes) for k in ["yên tĩnh", "quiet", "riêng tư"]):
                vibe_bonus += float(row.get("quiet_pct", 0.5)) * 0.25
            if any(k in query_text or any(k in v for v in target_vibes) for k in ["ấm cúng", "ambience"]):
                vibe_bonus += float(row.get("ambience_pct", 0.5)) * 0.25

        quality_score = 0.5 * c_score + 0.5 * d_score + vibe_bonus

        stars = cand.get("community_stars")
        star_score = (stars / 5.0) if stars is not None else 0.7

        # 4. Ngân sách
        c_pmin = cand.get("price_min")
        c_pmax = cand.get("price_max")
        if c_pmin and c_pmax:
            cand_est = int((c_pmin + c_pmax) / 2) * 2
        elif c_pmin:
            cand_est = c_pmin * 2
        else:
            cand_est = 100000

        projected = current_cost + cand_est
        if couple_budget is not None:
            if projected <= couple_budget:
                budget_score = 1.0 - 0.2 * (projected / couple_budget)
            else:
                budget_score = -3.0
        else:
            budget_score = 1.0

        # 5. Giờ mở cửa
        h_st, _, h_ok = check_hours_compatibility(cand.get("opening_hours"), s2_sched_start, s2_sched_end)
        hours_bonus = 0.2 if h_ok else (-0.3 if h_st == "POTENTIAL_CONFLICT" else 0.0)

        total_score = (
            0.35 * spatial_score
            + 0.15 * geo_fairness
            + 0.25 * quality_score
            + 0.10 * star_score
            + 0.15 * budget_score
            + hours_bonus
        )
        scored_s2.append((total_score, dist, cand, cand_est, h_st, h_ok))

    if scored_s2:
        scored_s2.sort(key=lambda x: x[0], reverse=True)
        best_s2 = scored_s2[0]
        c2 = best_s2[2]
        dist_2 = best_s2[1]
        h_st_2, h_note_2, h_ok_2 = check_hours_compatibility(c2.get("opening_hours"), s2_sched_start, s2_sched_end)

        c2_pmin = c2.get("price_min")
        c2_pmax = c2.get("price_max")
        if c2_pmin is not None and c2_pmax is not None:
            c2_cmin = c2_pmin * 2
            c2_cmax = c2_pmax * 2
            c2_cest = int((c2_pmin + c2_pmax) / 2) * 2
            c2_price_avail = True
        elif c2_pmin is not None:
            c2_cmin = c2_pmin * 2
            c2_cmax = None
            c2_cest = c2_pmin * 2
            c2_price_avail = True
        else:
            c2_cmin = None
            c2_cmax = None
            c2_cest = None
            c2_price_avail = False

        stop2_dict = {
            "stop_order": 2,
            "stop_role": s2_role,
            "role_title": s2_title,
            "stop_type": s2_type,
            "is_fixed": False,
            "restaurant_id": c2["restaurant_id"],
            "name": c2.get("name") or "Địa điểm chặng 2",
            "district": c2.get("district") or "",
            "address": c2.get("address"),
            "latitude": c2.get("latitude"),
            "longitude": c2.get("longitude"),
            "place_category": c2.get("category"),
            "category": c2.get("category"),
            "community_stars": c2.get("community_stars"),
            "review_count": c2.get("review_count", 0),
            "price_min": c2_pmin,
            "price_max": c2_pmax,
            "price_unit": "VND/người",
            "cost_couple_min": c2_cmin,
            "cost_couple_max": c2_cmax,
            "cost_couple_estimated": c2_cest,
            "estimated_cost_per_person": int(c2_cest / 2) if c2_cest else None,
            "estimated_cost_couple": c2_cest,
            "is_price_available": c2_price_avail,
            "is_cost_certain": c2_price_avail and (c2_pmax is not None),
            "scheduled_start_time": s2_sched_start,
            "scheduled_end_time": s2_sched_end,
            "opening_hours_reference": c2.get("opening_hours"),
            "opening_hours": c2.get("opening_hours"),
            "hours_compatibility": h_st_2,
            "is_hours_verified": h_ok_2,
            "hours_notes": h_note_2,
            "opening_hours_note": h_note_2,
            "travel_buffer_minutes": 15,
            "haversine_distance_from_previous_km": dist_2,
            "google_maps_place_url": build_google_maps_place_url(
                c2.get("name") or "", c2.get("district"), c2.get("latitude"), c2.get("longitude")
            ),
            "image_url": None,
            "image_attribution": None,
        }
        chosen_stops.append(stop2_dict)
        exclude_set.add(c2["restaurant_id"])

    # --- CHỌN CHẶNG 3: Chỉ thêm khi có điểm chill/dessert thật sự phù hợp ---
    if requested_stops == 3 and len(chosen_stops) == 2:
        prev_stop = chosen_stops[-1]
        s3_sched_start = add_minutes(prev_stop["scheduled_end_time"], 15)
        s3_sched_end = add_minutes(s3_sched_start, 75)

        scored_s3 = []
        current_2_stops_cost = sum(s["cost_couple_estimated"] or 0 for s in chosen_stops)
        seen_venues_s3 = set()

        for rid, cand in meta.items():
            cand_id = cand["restaurant_id"]
            if cand_id in seen_venues_s3 or cand_id in exclude_set or rid in exclude_set:
                continue
            seen_venues_s3.add(cand_id)

            if not is_distinct_and_suitable_for_stop3(cand, chosen_stops):
                continue

            dist = haversine_distance_km(
                prev_stop.get("latitude"), prev_stop.get("longitude"),
                cand.get("latitude"), cand.get("longitude"),
            )
            if dist is None or dist > 3.5:
                continue

            c3_pmin = cand.get("price_min")
            c3_pmax = cand.get("price_max")
            cand_c3_est = int((c3_pmin + c3_pmax) / 2) * 2 if (c3_pmin and c3_pmax) else (c3_pmin * 2 if c3_pmin else None)
            if couple_budget is not None and cand_c3_est is not None and (current_2_stops_cost + cand_c3_est > couple_budget):
                continue

            h_st, _, h_ok = check_hours_compatibility(cand.get("opening_hours"), s3_sched_start, s3_sched_end)
            if h_st == "POTENTIAL_CONFLICT":
                continue

            dist_score = max(0.0, 1.0 - (dist / 3.5))
            nature = get_venue_nature(cand)
            nature_bonus = 0.5 if nature == "CHILL_BAR" else 0.2
            scored_s3.append((dist_score + nature_bonus, dist, cand, cand_c3_est, nature, h_st, h_ok))

        if scored_s3:
            scored_s3.sort(key=lambda x: x[0], reverse=True)
            best_s3 = scored_s3[0]
            c3 = best_s3[2]
            dist_3 = best_s3[1]
            nature_3 = best_s3[4]
            h_st_3, h_note_3, h_ok_3 = check_hours_compatibility(c3.get("opening_hours"), s3_sched_start, s3_sched_end)

            if nature_3 == "CHILL_BAR":
                s3_role = "CHILL_BAR"
                s3_title = "Không gian Chill & Trò chuyện đêm"
                s3_type = "CHILL_BAR"
            else:
                s3_role = "LIGHT_DESSERT"
                s3_title = "Tráng miệng & Thư giãn đêm"
                s3_type = "COFFEE_DESSERT"

            c3_pmin = c3.get("price_min")
            c3_pmax = c3.get("price_max")
            if c3_pmin is not None and c3_pmax is not None:
                c3_cmin = c3_pmin * 2
                c3_cmax = c3_pmax * 2
                c3_cest = int((c3_pmin + c3_pmax) / 2) * 2
                c3_price_avail = True
            elif c3_pmin is not None:
                c3_cmin = c3_pmin * 2
                c3_cmax = None
                c3_cest = c3_pmin * 2
                c3_price_avail = True
            else:
                c3_cmin = None
                c3_cmax = None
                c3_cest = None
                c3_price_avail = False

            stop3_dict = {
                "stop_order": 3,
                "stop_role": s3_role,
                "role_title": s3_title,
                "stop_type": s3_type,
                "is_fixed": False,
                "restaurant_id": c3["restaurant_id"],
                "name": c3.get("name") or "Địa điểm chặng 3",
                "district": c3.get("district") or "",
                "address": c3.get("address"),
                "latitude": c3.get("latitude"),
                "longitude": c3.get("longitude"),
                "place_category": c3.get("category"),
                "category": c3.get("category"),
                "community_stars": c3.get("community_stars"),
                "review_count": c3.get("review_count", 0),
                "price_min": c3_pmin,
                "price_max": c3_pmax,
                "price_unit": "VND/người",
                "cost_couple_min": c3_cmin,
                "cost_couple_max": c3_cmax,
                "cost_couple_estimated": c3_cest,
                "estimated_cost_per_person": int(c3_cest / 2) if c3_cest else None,
                "estimated_cost_couple": c3_cest,
                "is_price_available": c3_price_avail,
                "is_cost_certain": c3_price_avail and (c3_pmax is not None),
                "scheduled_start_time": s3_sched_start,
                "scheduled_end_time": s3_sched_end,
                "opening_hours_reference": c3.get("opening_hours"),
                "opening_hours": c3.get("opening_hours"),
                "hours_compatibility": h_st_3,
                "is_hours_verified": h_ok_3,
                "hours_notes": h_note_3,
                "opening_hours_note": h_note_3,
                "travel_buffer_minutes": 15,
                "haversine_distance_from_previous_km": dist_3,
                "google_maps_place_url": build_google_maps_place_url(
                    c3.get("name") or "", c3.get("district"), c3.get("latitude"), c3.get("longitude")
                ),
                "image_url": None,
                "image_attribution": None,
            }
            chosen_stops.append(stop3_dict)

    # Tổng hợp chi phí & trạng thái
    total_min = sum(s["cost_couple_min"] for s in chosen_stops if s["cost_couple_min"] is not None)
    total_max = sum(s["cost_couple_max"] for s in chosen_stops if s["cost_couple_max"] is not None)
    total_est = sum(s["cost_couple_estimated"] for s in chosen_stops if s["cost_couple_estimated"] is not None)
    all_prices_available = all(s["is_price_available"] for s in chosen_stops)

    if not all_prices_available:
        cost_status = "PARTIAL_PRICE_DATA"
        cost_notes = "Một số địa điểm trong lịch trình không có dữ liệu giá niêm yết trong hệ thống. Do đó không thể đảm bảo chắc chắn toàn bộ chi phí thực tế nằm trong ngân sách."
    elif couple_budget is not None and total_est > couple_budget:
        cost_status = "BUDGET_EXCEEDED"
        cost_notes = f"Tổng chi phí ước tính ({total_est:,} VNĐ) vượt ngân sách dự kiến ({couple_budget:,} VNĐ). Hệ thống đã ưu tiên các địa điểm phù hợp nhất nhưng mức giá thực tế cao hơn mong đợi."
    else:
        cost_status = "VERIFIED_WITHIN_BUDGET"
        cost_notes = "Toàn bộ các địa điểm đều có khoảng giá tham khảo rõ ràng trong hệ thống và tổng chi phí ước tính nằm trong hạn mức ngân sách dự kiến của cặp đôi."

    total_haversine = sum(
        s["haversine_distance_from_previous_km"]
        for s in chosen_stops
        if s["haversine_distance_from_previous_km"] is not None
    )
    total_haversine = round(total_haversine, 2)
    dist_notes = "Khoảng cách giữa các chặng được tính theo công thức Haversine (đường chim bay) với bán kính mục tiêu <= 3.5 km; lộ trình đường bộ thực tế phụ thuộc vào hướng tuyến và điều kiện giao thông tại thời điểm di chuyển."

    full_route_url = build_google_maps_route_url(chosen_stops)
    maps_disclaimer = "Đường dẫn chỉ đường sử dụng Google Maps Universal URL chuẩn. Việc mở trang web hoặc ứng dụng Google Maps phụ thuộc vào hệ điều hành và trình duyệt của thiết bị."

    if len(chosen_stops) == requested_stops:
        itinerary_status = "SUCCESS"
        msg = f"Đã lập lịch trình hẹn hò trọn gói {len(chosen_stops)} chặng thành công với quán chính cố định '{chosen_stops[0]['name']}'."
    elif requested_stops == 3 and len(chosen_stops) == 2:
        itinerary_status = "OPTIMIZED_2_STOPS"
        msg = f"Lịch trình đã được tối ưu hoàn hảo với 2 chặng (Bữa tối ↔ Cà phê trò chuyện). Hệ thống không tìm thấy quán Bar/Pub hoặc điểm tráng miệng đêm muộn thực sự phù hợp trong bán kính gần quán chính hoặc trong giới hạn ngân sách của cặp đôi."
    else:
        itinerary_status = "PARTIAL_STOPS"
        msg = f"Hệ thống chỉ tìm được {len(chosen_stops)} chặng phù hợp do giới hạn về ngân sách hoặc danh sách loại trừ."

    couple_notes_parts = []
    if person_a and person_b:
        couple_notes_parts.append(f"Lịch trình được thiết kế dung hòa tiêu chí giữa {person_a.name} và {person_b.name}")
        if person_a.district and person_b.district:
            if person_a.district == person_b.district:
                couple_notes_parts.append(f"tập trung thuận tiện tại khu vực {person_a.district}")
            else:
                couple_notes_parts.append(f"cân bằng vị trí giữa {person_a.district} và {person_b.district}")
    if target_vibes:
        couple_notes_parts.append(f"ưu tiên không gian {', '.join(target_vibes)}")
    couple_notes = ". ".join(couple_notes_parts) + "." if couple_notes_parts else "Lịch trình tối ưu hóa điểm số hẹn hò và vị trí thuận tiện cho cặp đôi."

    return ItineraryResponse(
        status="success",
        data=ItineraryResponseData(
            itinerary_id=f"itin_{uuid.uuid4().hex[:12]}",
            date=request.date,
            start_time=s1_start,
            total_stops=len(chosen_stops),
            requested_stops=requested_stops,
            stops=[ItineraryStop(**s) for s in chosen_stops],
            total_cost_couple_min=total_min if total_min > 0 else None,
            total_cost_couple_max=total_max if total_max > 0 else None,
            total_cost_couple_estimated=total_est if total_est > 0 else None,
            cost_status=cost_status,
            cost_notes=cost_notes,
            total_haversine_distance_km=total_haversine,
            distance_notes=dist_notes,
            travel_buffer_note="Thời gian đệm 15 phút giữa các chặng chỉ mang tính chất tham khảo cho việc di chuyển trong nội thành; thời gian thực tế phụ thuộc tình hình giao thông.",
            google_maps_full_route_url=full_route_url,
            google_maps_disclaimer=maps_disclaimer,
            status=itinerary_status,
            message=msg,
            couple_personalization_notes=couple_notes,
        ),
    )
