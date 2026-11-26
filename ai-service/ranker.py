"""Giai đoạn 4: xếp hạng xác định (deterministic) cho một cặp đôi.

    lọc cứng -> (có câu hỏi) top-N ngữ nghĩa -> ngưỡng couple (hạ dần) -> TOPSIS từng người
    -> gộp: 0.5·trung bình + 0.5·min

Dùng:
    from ranker import Person, rank_for_couple
    a = Person("An", location=(10.7769, 106.7009), budget_max=300_000, weights={"semantic_match": 0.4})
    b = Person("Bình", location=(10.8494, 106.7537))
    rank_for_couple(a, b, query="ăn tối lãng mạn", k=10)
"""
import re
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

import config as cfg
from common import fold, infer_type_from_name
from scoring import apply_threshold


def is_matching_category(df, target_types):
    """Kiểm tra quán có khớp với danh sách loại hình mục tiêu không:
    ưu tiên place_type, place_types đã được chuẩn hóa trong dataset.
    Chỉ suy diễn từ tên quán (infer_type_from_name) khi dữ liệu category bị thiếu (khuyết thiếu dữ liệu)."""
    if not target_types:
        return pd.Series(True, index=df.index)
    c1 = df["place_type"].isin(target_types)
    c2 = df["place_types"].fillna("").apply(lambda s: any(t in s for t in target_types))
    has_type = df["place_type"].notna() & (df["place_type"].astype(str).str.strip() != "")
    inferred = df["name"].apply(infer_type_from_name)
    c3 = (~has_type) & inferred.isin(target_types)
    return c1 | c2 | c3


@dataclass
class Person:
    name: str
    location: tuple | None = None      # (lat, lon)
    budget_max: float | None = None    # VNĐ/người
    weights: dict = field(default_factory=dict)  # ghi đè một phần DEFAULT_WEIGHTS
    personality: dict | None = None    # GĐ5

    def full_weights(self, base_weights=None):
        base = base_weights if base_weights is not None else cfg.DEFAULT_WEIGHTS
        w = {**base, **self.weights}
        s = sum(w.values())
        return {k: v / s for k, v in w.items()} if s > 0 else {}


# ======================= Tiêu chí =======================

def haversine_km(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = map(np.radians, (lat1, lon1, lat2, lon2))
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 6371.0 * 2 * np.arcsin(np.sqrt(a))


def price_fit(price_min, price_max, budget):
    """Tỉ lệ khoảng giá của quán nằm trong ngân sách: 1 = cả thực đơn vừa túi, 0 = món rẻ nhất đã vượt.
    Thiếu giá hoặc không có ngân sách -> NaN (trung tính)."""
    if budget is None:
        return np.full(len(price_min), np.nan)
    lo, hi = np.asarray(price_min, float), np.asarray(price_max, float)
    span = np.where(hi > lo, hi - lo, 1.0)
    fit = np.clip((budget - lo) / span, 0, 1)
    fit = np.where(hi <= budget, 1.0, fit)
    return np.where(np.isnan(lo), np.nan, fit)


def shared_budget(a, b):
    """Ngân sách chung của đôi = mức thấp hơn trong hai người (không ai phải chi quá sức)."""
    vals = [x for x in (a.budget_max, b.budget_max) if x is not None]
    return min(vals) if vals else None


# ======================= TOPSIS =======================

def topsis(X, weights, kinds):
    """X: DataFrame tiêu chí (NaN được điền trung vị cột = trung tính).
    Tiêu chí toàn NaN hoặc hằng số bị bỏ qua (không phân biệt được ứng viên).
    Trả về (closeness 0-1, trọng số thực dùng)."""
    X = X.astype(float).copy()
    used = {}
    for c in X.columns:
        col = X[c]
        if col.isna().all() or weights.get(c, 0) <= 0:
            continue
        X[c] = col.fillna(col.median())
        if X[c].nunique() > 1:
            used[c] = weights[c]
    if not used:
        return np.full(len(X), 0.5), {}
    s = sum(used.values())
    used = {c: w / s for c, w in used.items()}
    cols = list(used)
    # Min-max về [0,1] trước: chuẩn hóa vector thuần "bóp" tiêu chí biên độ hẹp (vd semantic_match 0.55-0.65)
    # làm mọi ứng viên gần như bằng nhau -> trọng số của tiêu chí đó mất tác dụng.
    M = X[cols].to_numpy()
    lo, hi = M.min(axis=0), M.max(axis=0)
    M = (M - lo) / np.where(hi > lo, hi - lo, 1.0)
    norm = np.linalg.norm(M, axis=0)
    V = M / np.where(norm == 0, 1, norm) * np.array([used[c] for c in cols])
    benefit = np.array([kinds[c] == "benefit" for c in cols])
    best = np.where(benefit, V.max(axis=0), V.min(axis=0))
    worst = np.where(benefit, V.min(axis=0), V.max(axis=0))
    d_best = np.linalg.norm(V - best, axis=1)
    d_worst = np.linalg.norm(V - worst, axis=1)
    denom = d_best + d_worst
    return np.where(denom == 0, 0.5, d_worst / np.where(denom == 0, 1, denom)), used


# ======================= Xếp hạng cho cặp đôi =======================

_cache = {}


def new_restaurant_bonus(df, today=None):
    """Cold-start: quán nhập trong NEW_RESTAURANT_DAYS ngày được cộng tối đa NEW_RESTAURANT_BONUS vào couple_score,
    giảm tuyến tính về 0 khi số review đạt m (lúc đó Bayes đã đủ tin cậy)."""
    if "first_seen" not in df.columns:
        return np.zeros(len(df))
    today = pd.Timestamp(today or pd.Timestamp.now().normalize())
    age = (today - pd.to_datetime(df["first_seen"], errors="coerce")).dt.days
    fresh = age.between(0, cfg.NEW_RESTAURANT_DAYS)
    shrink = np.clip(1 - df["rating_n"].fillna(0) / cfg.BAYES_M, 0, 1)
    return np.where(fresh, cfg.NEW_RESTAURANT_BONUS * shrink, 0.0)


def load_candidates():
    if "base" not in _cache:
        R = pd.read_csv(cfg.RESTAURANTS_CLEAN, encoding="utf-8-sig")
        S = pd.read_csv(cfg.SCORES, encoding="utf-8-sig")
        base = R.merge(S[["restaurant_id", "food_score", "date_score", "couple_score"]], on="restaurant_id", how="left")
        base["image_score"] = np.nan  # GĐ10
        base["new_bonus"] = new_restaurant_bonus(base)
        base["couple_score"] = (base["couple_score"] + base["new_bonus"]).clip(upper=1.0)
        _cache["base"] = base
    return _cache["base"].copy()


def rank_for_couple(a, b, query=None, k=10, districts=None, place_types=None,
                    personality_fit=None, mean_weight=cfg.GROUP_MEAN_WEIGHT,
                    geo_aware=None, ranking_v2=None):
    """personality_fit: tùy chọn, dict {person_name: Series theo restaurant_id} (GĐ5)."""
    if ranking_v2 is None:
        ranking_v2 = getattr(cfg, "RANKING_V2_ENABLED", False)
    if geo_aware is None:
        geo_aware = getattr(cfg, "GEO_AWARE_ENABLED", False)

    C = load_candidates()
    budget = shared_budget(a, b)
    log = {"n_all": len(C), "ranking_v2": bool(ranking_v2)}

    # 1) Lọc cứng do người dùng chỉ định (thiếu dữ liệu -> giữ lại)
    if districts:
        C = C[C["district"].isna() | C["district"].isin(districts)]
    if not ranking_v2 and place_types:
        C = C[C["place_type"].isin(place_types)]
    if budget is not None:
        C = C[C["price_min"].isna() | (C["price_min"] <= budget)]
    log["n_after_filters"] = len(C)

    # 2) Ngữ nghĩa & Ứng viên:
    C["semantic_match"] = np.nan
    evidence = {}
    if query:
        from semantic import search
        sem = search(query, k=10_000, evidence=3)
        sem_filtered = sem[sem["restaurant_id"].isin(C["restaurant_id"])]

        if ranking_v2:
            # === Multi-Source Candidate Pooling V2 ===
            # Trích xuất loại hình ẩm thực mục tiêu từ query nếu chưa có place_types rõ ràng
            effective_pts = place_types
            if not effective_pts and query:
                from query_parser import extract_category_intent
                intent = extract_category_intent(query)
                if intent["is_explicit"]:
                    effective_pts = intent["target_place_types"]

            if effective_pts:
                cat_mask = is_matching_category(C, effective_pts)
                # Nếu có >= 10 quán thuộc category trong C, giới hạn pool cơ sở theo category
                C_pool_base = C[cat_mask].copy() if cat_mask.sum() >= 10 else C.copy()
                log["intent_matched_count"] = int(cat_mask.sum())
                log["intent_target_types"] = effective_pts
            else:
                C_pool_base = C.copy()

            sem_filtered_v2 = sem[sem["restaurant_id"].isin(C_pool_base["restaurant_id"])]

            # A. Semantic pool: Top N khớp ngữ nghĩa BGE-M3
            n_sem = getattr(cfg, "V2_POOL_SEMANTIC_N", 35)
            top_sem_ids = sem_filtered_v2.head(n_sem)["restaurant_id"].tolist()

            # B. Geo pool: Thuận tiện cho cả hai, phạt max distance và khoảng cách lệch (imbalance)
            n_geo = getattr(cfg, "V2_POOL_GEO_N", 25)
            has_coords = C_pool_base["latitude"].notna() & C_pool_base["longitude"].notna()
            geo_df = C_pool_base[has_coords].copy()
            if not geo_df.empty and (a.location is not None or b.location is not None):
                if a.location is not None and b.location is not None:
                    d_a = haversine_km(a.location[0], a.location[1], geo_df["latitude"], geo_df["longitude"])
                    d_b = haversine_km(b.location[0], b.location[1], geo_df["latitude"], geo_df["longitude"])
                    d_imb = np.abs(d_a - d_b)
                    # Cân bằng: 50% max distance + 30% avg distance + 20% distance imbalance (ưu tiên vị trí ở giữa)
                    geo_df["geo_joint_cost"] = 0.50 * np.maximum(d_a, d_b) + 0.30 * ((d_a + d_b) / 2.0) + 0.20 * d_imb
                elif a.location is not None:
                    geo_df["geo_joint_cost"] = haversine_km(a.location[0], a.location[1], geo_df["latitude"], geo_df["longitude"])
                else:
                    geo_df["geo_joint_cost"] = haversine_km(b.location[0], b.location[1], geo_df["latitude"], geo_df["longitude"])
                top_geo_ids = geo_df.sort_values("geo_joint_cost", ascending=True).head(n_geo)["restaurant_id"].tolist()
            else:
                top_geo_ids = []

            # C. Budget pool: Quán vừa túi tiền nhất theo ngân sách chung trong nhóm mục tiêu
            n_budget = getattr(cfg, "V2_POOL_BUDGET_N", 15)
            b_df = C_pool_base.copy()
            b_df["p_fit"] = price_fit(b_df["price_min"], b_df["price_max"], budget)
            top_budget_ids = b_df.sort_values(["p_fit", "bayes_rating"], ascending=[False, False]).head(n_budget)["restaurant_id"].tolist()

            # D. Community rating pool: Quán có đánh giá cộng đồng cao và đáng tin cậy trong nhóm mục tiêu
            n_rating = getattr(cfg, "V2_POOL_RATING_N", 15)
            top_rating_ids = C_pool_base.sort_values("bayes_rating", ascending=False).head(n_rating)["restaurant_id"].tolist()

            # Hợp nhất và khử trùng lặp theo ID
            combined_ids = list(dict.fromkeys(top_sem_ids + top_geo_ids + top_budget_ids + top_rating_ids))
            sem_pool = sem[sem["restaurant_id"].isin(combined_ids)]
            C = C[C["restaurant_id"].isin(combined_ids)].merge(
                sem_pool[["restaurant_id", "semantic_match"]],
                on="restaurant_id",
                suffixes=("_x", "")
            )
            if "semantic_match_x" in C.columns:
                C = C.drop(columns="semantic_match_x")
            evidence = dict(zip(sem_pool["restaurant_id"], sem_pool["evidence"]))

            log["geo_aware"] = True
            log["n_pool_semantic"] = len(top_sem_ids)
            log["n_pool_geo"] = len(top_geo_ids)
            log["n_pool_budget"] = len(top_budget_ids)
            log["n_pool_rating"] = len(top_rating_ids)
            log["n_combined_candidates"] = len(combined_ids)

        elif geo_aware and (a.location is not None or b.location is not None):
            # Geo-aware pooling: Top 50 semantic + Top 30 geo-nearest to couple (deduplicated)
            top_sem_ids = sem_filtered.head(getattr(cfg, "GEO_AWARE_SEMANTIC_TOP_N", 50))["restaurant_id"].tolist()

            has_coords = C["latitude"].notna() & C["longitude"].notna()
            geo_df = C[has_coords].copy()
            if not geo_df.empty:
                if a.location is not None and b.location is not None:
                    d_a = haversine_km(a.location[0], a.location[1], geo_df["latitude"], geo_df["longitude"])
                    d_b = haversine_km(b.location[0], b.location[1], geo_df["latitude"], geo_df["longitude"])
                    geo_df["couple_dist"] = (d_a + d_b) / 2.0
                elif a.location is not None:
                    geo_df["couple_dist"] = haversine_km(a.location[0], a.location[1], geo_df["latitude"], geo_df["longitude"])
                else:
                    geo_df["couple_dist"] = haversine_km(b.location[0], b.location[1], geo_df["latitude"], geo_df["longitude"])

                geo_sorted = geo_df.sort_values("couple_dist", ascending=True)
                top_geo_ids = geo_sorted.head(getattr(cfg, "GEO_AWARE_GEO_TOP_N", 30))["restaurant_id"].tolist()
            else:
                top_geo_ids = []

            combined_ids = list(dict.fromkeys(top_sem_ids + top_geo_ids))
            sem_pool = sem[sem["restaurant_id"].isin(combined_ids)]
            C = C[C["restaurant_id"].isin(combined_ids)].merge(
                sem_pool[["restaurant_id", "semantic_match"]],
                on="restaurant_id",
                suffixes=("_x", "")
            )
            if "semantic_match_x" in C.columns:
                C = C.drop(columns="semantic_match_x")
            evidence = dict(zip(sem_pool["restaurant_id"], sem_pool["evidence"]))

            log["geo_aware"] = True
            log["n_semantic_candidates"] = len(top_sem_ids)
            log["n_geo_candidates"] = len(top_geo_ids)
            log["n_combined_candidates"] = len(combined_ids)
        else:
            sem_baseline = sem_filtered.head(cfg.SEMANTIC_PRESELECT)
            C = C.merge(sem_baseline[["restaurant_id", "semantic_match"]], on="restaurant_id", suffixes=("_x", ""))
            if "semantic_match_x" in C.columns:
                C = C.drop(columns="semantic_match_x")
            evidence = dict(zip(sem_baseline["restaurant_id"], sem_baseline["evidence"]))

            log["geo_aware"] = False
            log["n_semantic_candidates"] = len(sem_baseline)
            log["n_geo_candidates"] = 0
            log["n_combined_candidates"] = len(C)
    else:
        log["geo_aware"] = False
        log["n_semantic_candidates"] = len(C)
        log["n_geo_candidates"] = 0
        log["n_combined_candidates"] = len(C)
    log["n_after_semantic"] = len(C)

    # 3) Ngưỡng chất lượng
    if ranking_v2:
        # V2: Phân biệt truy vấn lãng mạn vs quán ăn cộng đồng / bình dân
        romantic_kw = r"\b(?:lang man|lãng mạn|hen ho|hẹn hò|rooftop|chill|view dep|view đẹp|am cung|ấm cúng|sang trong|sang trọng|bistro)\b"
        is_romantic = bool(re.search(romantic_kw, fold(query))) if query else False

        if is_romantic:
            C = apply_threshold(C, min_pass=cfg.RANK_MIN_PASS)
            log["thresholds"] = C.attrs["thresholds"]
            keep = C["couple_pass"].copy()
            top_sem = C.nlargest(cfg.SEMANTIC_ALWAYS_KEEP, "semantic_match").index
            extra = top_sem[~keep.loc[top_sem]]
            C.loc[extra, "tradeoff_label"] = "đúng yêu cầu, không gian hẹn hò chưa nổi bật"
            keep.loc[top_sem] = True
            C = C[keep].copy()
        else:
            # Quán ăn bình dân / café / đường phố: không bắt buộc không gian lãng mạn, chỉ kiểm tra sàn độ tin cậy
            min_r = getattr(cfg, "V2_QUALITY_GATE_RATING_MIN", 5.5)
            ok = C["bayes_rating"].isna() | (C["bayes_rating"] >= min_r)
            if ok.sum() >= cfg.RANK_MIN_PASS:
                C = C[ok].copy()
            C["tradeoff_label"] = "đúng yêu cầu ẩm thực cộng đồng"
        log["n_candidates"] = len(C)
    else:
        # Baseline / Geo-Aware: áp dụng apply_threshold gốc
        C = apply_threshold(C, min_pass=cfg.RANK_MIN_PASS)
        log["thresholds"] = C.attrs["thresholds"]
        keep = C["couple_pass"].copy()
        if query:  # luôn giữ vài quán khớp câu hỏi nhất dù chưa qua ngưỡng -> gắn nhãn đánh đổi
            top_sem = C.nlargest(cfg.SEMANTIC_ALWAYS_KEEP, "semantic_match").index
            extra = top_sem[~keep.loc[top_sem]]
            C.loc[extra, "tradeoff_label"] = "đúng yêu cầu, không gian hẹn hò chưa nổi bật"
            keep.loc[top_sem] = True
            log["n_kept_by_relevance"] = len(extra)
        C = C[keep].copy()
        log["n_candidates"] = len(C)

    # 4) TOPSIS cho từng người
    C["price_fit"] = price_fit(C["price_min"], C["price_max"], budget)
    used_w = {}

    if ranking_v2:
        # V2 Criteria: Price Fit 30%, Community Rating 25%, Distance 25%, Semantic 12%, Date Vibe 8%
        C["community_rating"] = (C["bayes_rating"] / 10.0).clip(0, 1)
        C["date_vibe"] = C["date_score"].fillna(0.5) if "date_score" in C.columns else 0.5
        criteria = cfg.TOPSIS_CRITERIA_V2
        base_w = cfg.DEFAULT_WEIGHTS_V2
    else:
        criteria = cfg.TOPSIS_CRITERIA
        base_w = cfg.DEFAULT_WEIGHTS

    for p in (a, b):
        X = C.reindex(columns=list(criteria))  # cột chưa có -> NaN, được điền dưới đây
        if p.location is not None:
            X["distance_km"] = haversine_km(p.location[0], p.location[1], C["latitude"], C["longitude"])
        else:
            X["distance_km"] = np.nan
        if "personality_fit" in criteria:
            X["personality_fit"] = (C["restaurant_id"].map(personality_fit[p.name])
                                    if personality_fit and p.name in personality_fit else np.nan)
        C[f"dist_{p.name}"] = X["distance_km"].to_numpy()
        if f"pfit_{p.name}" not in C.columns:
            C[f"pfit_{p.name}"] = X.get("personality_fit", np.nan)
        C[f"topsis_{p.name}"], used_w[p.name] = topsis(X, p.full_weights(base_weights=base_w), criteria)

    # 5) Gộp: trung bình + least-misery
    ta, tb = C[f"topsis_{a.name}"], C[f"topsis_{b.name}"]
    C["group_mean"] = (ta + tb) / 2
    C["group_min"] = np.minimum(ta, tb)
    C["group_score"] = mean_weight * C["group_mean"] + (1 - mean_weight) * C["group_min"]

    # Thống kê khoảng cách chi tiết (A, B, Avg, Max, Imbalance)
    da = C[f"dist_{a.name}"]
    db = C[f"dist_{b.name}"]
    C["dist_avg"] = (da + db) / 2.0
    C["dist_max"] = np.maximum(da, db)
    C["dist_imbalance"] = np.abs(da - db)

    C = C.sort_values(["group_score", "restaurant_id"], ascending=[False, True]).head(k).reset_index(drop=True)
    C["evidence"] = C["restaurant_id"].map(evidence)
    C.attrs.update(log=log, weights=used_w, budget=budget)
    return C
