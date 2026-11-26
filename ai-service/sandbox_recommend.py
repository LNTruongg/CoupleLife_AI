"""Sandbox Two-Tier Recommendation Engine for Couple Assistant Dataset V1 (3,072 venues).

Kiến trúc Hai Tầng (Two-Tier Architecture):
- Tier 1 (Ranked Recommendations): 510 quán ranking_ready có đầy đủ giá thật, GPS, Bayesian rating (m=10).
- Tier 2 (Discovery Recommendations): 2.450 quán discovery_ready (OSM + Prod thiếu review)
  dựa trên Khoảng cách giữa 2 người, Category Intent, và độ khớp ngữ nghĩa.
  Tuyệt đối không gán giá/rating giả, minh bạch cảnh báo dữ liệu thiếu.
- Tier Pending (112 quán): Cách ly khỏi gợi ý chủ động cho đến khi được định vị/xác thực thực địa.
"""
import os
import json
import math
import numpy as np
import pandas as pd
from dataclasses import dataclass, field
from pathlib import Path

# Paths
SANDBOX_DATASET_PATH = Path(__file__).parent / "data" / "sandbox" / "restaurants_v1_sandbox.csv"
SANDBOX_INDEX_DIR = Path(__file__).parent / "data" / "index" / "sandbox_v1"

@dataclass
class Person:
    name: str
    location: tuple | None = None      # (latitude, longitude)
    budget_max: float | None = None    # VNĐ/người
    weights: dict = field(default_factory=dict)

def haversine_km(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = map(np.radians, (lat1, lon1, lat2, lon2))
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 6371.0 * 2 * np.arcsin(np.sqrt(a))

def price_fit(price_min, price_max, budget):
    """Tính mức độ phù hợp ngân sách (0.0 đến 1.0)."""
    if budget is None or budget <= 0:
        return pd.Series(1.0, index=price_min.index)

    mid = np.where(price_max.notna() & price_min.notna(),
                   (price_min + price_max) / 2.0,
                   price_min.fillna(price_max).fillna(budget))

    ratio = mid / budget
    # Hoàn hảo nếu chi phí chiếm 60%-95% ngân sách
    score = np.where(ratio <= 1.0,
                     np.clip(ratio / 0.85, 0.4, 1.0),
                     np.clip(1.0 - (ratio - 1.0) * 1.5, 0.0, 0.9))
    return pd.Series(score, index=price_min.index)

def extract_category_intent(query: str) -> list[str]:
    """Trích xuất loại hình quán ẩm thực từ câu hỏi tự nhiên."""
    q = query.lower()
    cats = []
    if any(w in q for w in ['cafe', 'cà phê', 'coffee', 'trà sữa', 'tra sua']):
        cats.append('cafe')
    if any(w in q for w in ['bánh', 'tiệm bánh', 'bakery', 'pastry', 'cake']):
        cats.append('bakery')
    if any(w in q for w in ['kem', 'ice cream', 'gelato']):
        cats.append('ice_cream')
    if any(w in q for w in ['food court', 'khu ẩm thực', 'tttm']):
        cats.append('food_court')
    if any(w in q for w in ['fast food', 'gà rán', 'burger', 'pizza', 'bánh mì kẹp']):
        cats.append('fast_food')
    if any(w in q for w in ['quán ăn', 'nhà hàng', 'cơm', 'phở', 'bún', 'lẩu', 'nướng', 'hải sản', 'bình dân', 'ăn tối', 'ăn trưa']):
        cats.append('restaurant')
    return cats

class SandboxRecommendationEngine:
    def __init__(self, dataset_path=None, index_dir=None):
        self.dataset_path = Path(dataset_path or SANDBOX_DATASET_PATH)
        self.index_dir = Path(index_dir or SANDBOX_INDEX_DIR)
        self.df = None
        self.index_emb = None
        self.index_meta = None
        self.encoder_model = None
        self._load_data()

    def _load_data(self):
        if self.dataset_path.exists():
            self.df = pd.read_csv(self.dataset_path, encoding='utf-8')
        else:
            raise FileNotFoundError(f"Sandbox dataset not found at {self.dataset_path}")

        if (self.index_dir / "emb.npy").exists() and (self.index_dir / "meta.csv").exists():
            try:
                self.index_emb = np.load(self.index_dir / "emb.npy")
                self.index_meta = pd.read_csv(self.index_dir / "meta.csv", encoding='utf-8-sig')
            except Exception as e:
                self.index_emb = None
                self.index_meta = None

    def recommend(self, query: str, person_a: Person, person_b: Person,
                  districts: list[str] | None = None,
                  k_ranked: int = 5, k_discovery: int = 5,
                  user_budget: float | None = None) -> dict:
        """Thực thi gợi ý Hai Tầng (Two-Tier) minh bạch."""
        target_cats = extract_category_intent(query)
        shared_budget = user_budget or min(
            [b for b in (person_a.budget_max, person_b.budget_max) if b is not None],
            default=None
        )

        # 1. TIER 1: RANKED RECOMMENDATIONS (510 quán ranking_ready)
        ranked_pool = self.df[self.df['tier'] == 'tier_1_ranked'].copy()

        # Lọc cứng: quận
        if districts:
            ranked_pool = ranked_pool[ranked_pool['district'].isin(districts)]
        # Lọc intent category nếu có (Tuyệt đối không force-fill sai loại quán khi người dùng chỉ định rõ)
        if target_cats:
            ranked_pool = ranked_pool[ranked_pool['category'].isin(target_cats)]
        # Lọc ngân sách (nếu có giá thật)
        if shared_budget:
            ranked_pool = ranked_pool[ranked_pool['price_min'] <= shared_budget]

        tier_1_results = []
        if not ranked_pool.empty:
            tier_1_results = self._rank_tier_1(ranked_pool, person_a, person_b, query, shared_budget, k=k_ranked)

        # 2. TIER 2: DISCOVERY RECOMMENDATIONS (2.450 quán discovery_ready)
        discovery_pool = self.df[self.df['tier'] == 'tier_2_discovery'].copy()

        # Lọc quận
        if districts:
            discovery_pool = discovery_pool[discovery_pool['district'].isin(districts)]
        # Lọc category intent nghiêm ngặt (Không trả sai loại quán khi người dùng chỉ định rõ)
        if target_cats:
            discovery_pool = discovery_pool[discovery_pool['category'].isin(target_cats)]

        tier_2_results = []
        if not discovery_pool.empty:
            tier_2_results = self._rank_tier_2(discovery_pool, person_a, person_b, query, shared_budget, k=k_discovery)

        return {
            "query": query,
            "category_intent": target_cats,
            "districts_filtered": districts,
            "shared_budget": shared_budget,
            "tier_1_ranked": tier_1_results,
            "tier_2_discovery": tier_2_results,
            "meta": {
                "total_venues_in_sandbox": len(self.df),
                "ranked_pool_size": len(self.df[self.df['tier'] == 'tier_1_ranked']),
                "discovery_pool_size": len(self.df[self.df['tier'] == 'tier_2_discovery']),
                "n_ranked_returned": len(tier_1_results),
                "n_discovery_returned": len(tier_2_results),
                "missing_data_policy": "Strict transparent nulls, no fake stars, no fake price guarantee"
            }
        }

    def _rank_tier_1(self, pool: pd.DataFrame, a: Person, b: Person, query: str, budget: float | None, k: int):
        df = pool.copy()

        # 1. Price fit (30%)
        df['p_fit'] = price_fit(df['price_min'], df['price_max'], budget)

        # 2. Bayesian Community Rating (25%) - m=10, C=6.966 (thang 10 chuẩn Foody = 3.483/5 sao)
        m = 10.0
        C_10 = 6.966
        C_norm = C_10 / 10.0  # 0.6966 (chuẩn hóa thang [0.0, 1.0])
        n = df['review_count'].fillna(0).clip(lower=0)
        r_raw = df['rating'].fillna(C_10)
        # Chuẩn hóa về [0.0, 1.0]: nếu r > 5.0 (thang 10 Foody) chia 10, ngược lại chia 5
        r_norm = np.where(r_raw > 5.0, r_raw / 10.0, r_raw / 5.0)
        df['bayes_score'] = (n / (n + m)) * r_norm + (m / (n + m)) * C_norm

        # 3. Geo-Convenience (25%)
        if a.location and b.location:
            d_a = haversine_km(a.location[0], a.location[1], df['latitude'], df['longitude'])
            d_b = haversine_km(b.location[0], b.location[1], df['latitude'], df['longitude'])
            d_imb = np.abs(d_a - d_b)
            # 50% max distance + 30% avg distance + 20% imbalance
            joint_cost_km = 0.50 * np.maximum(d_a, d_b) + 0.30 * ((d_a + d_b) / 2.0) + 0.20 * d_imb
            df['geo_score'] = np.clip(1.0 - (joint_cost_km / 15.0), 0.0, 1.0)
            df['dist_a_km'] = np.round(d_a, 1)
            df['dist_b_km'] = np.round(d_b, 1)
        else:
            df['geo_score'] = 0.5
            df['dist_a_km'] = None
            df['dist_b_km'] = None

        # 4. Semantic score (12%)
        df['sem_score'] = 0.5
        if self.index_emb is not None and query:
            df['sem_score'] = self._calc_semantic_sim(df['sandbox_id'].tolist(), query)

        # 5. Date vibe (8%) - Neutral baseline 0.5 (không tự suy diễn khi không có bằng chứng review/aspect)
        df['vibe_score'] = 0.5

        # TOPSIS-like Weighted Sum
        w = {"p_fit": 0.30, "bayes": 0.25, "geo": 0.25, "sem": 0.12, "vibe": 0.08}
        df['final_score'] = (
            w["p_fit"] * df['p_fit'] +
            w["bayes"] * df['bayes_score'] +
            w["geo"] * df['geo_score'] +
            w["sem"] * df['sem_score'] +
            w["vibe"] * df['vibe_score']
        )

        top = df.sort_values('final_score', ascending=False).head(k)

        results = []
        for _, row in top.iterrows():
            da = row['dist_a_km']
            db = row['dist_b_km']
            max_d = round(float(max(da, db)), 1) if (da is not None and db is not None) else None
            imb_d = round(float(abs(da - db)), 1) if (da is not None and db is not None) else None

            results.append({
                "sandbox_id": row['sandbox_id'],
                "name": row['name'],
                "category": row['category'],
                "district": row['district'],
                "address": row['address'],
                "latitude": float(row['latitude']) if pd.notna(row['latitude']) else None,
                "longitude": float(row['longitude']) if pd.notna(row['longitude']) else None,
                "price_min": int(row['price_min']),
                "price_max": int(row['price_max']),
                "rating": round(float(row['rating']), 1),
                "community_stars": round(float(row['rating']) / 2.0, 1) if (pd.notna(row['rating']) and int(row.get('review_count', 0)) > 0) else None,
                "review_count": int(row['review_count']),
                "tier": "tier_1_ranked",
                "bayes_score": round(float(row['bayes_score']), 4),
                "rank_score": round(float(row['final_score']), 3),
                "geo_dist_km": {
                    "a": da,
                    "b": db,
                    "distance_a_km": da,
                    "distance_b_km": db,
                    "max_distance_km": max_d,
                    "distance_imbalance_km": imb_d
                },
                "data_status": "ranking_ready",
                "badge": "⭐ Địa điểm đã xác minh đánh giá & giá",
                "source_license": row.get('source_license', 'Proprietary')
            })
        return results

    def _rank_tier_2(self, pool: pd.DataFrame, a: Person, b: Person, query: str, budget: float | None, k: int):
        df = pool.copy()

        # 1. Geo proximity to couple (60% weight in Discovery)
        if a.location and b.location:
            mid_lat = (a.location[0] + b.location[0]) / 2.0
            mid_lon = (a.location[1] + b.location[1]) / 2.0
            d_mid = haversine_km(mid_lat, mid_lon, df['latitude'], df['longitude'])
            d_a = haversine_km(a.location[0], a.location[1], df['latitude'], df['longitude'])
            d_b = haversine_km(b.location[0], b.location[1], df['latitude'], df['longitude'])
            df['geo_score'] = np.clip(1.0 - (d_mid / 20.0), 0.0, 1.0)
            df['dist_a_km'] = np.round(d_a, 1)
            df['dist_b_km'] = np.round(d_b, 1)
        elif a.location:
            d_a = haversine_km(a.location[0], a.location[1], df['latitude'], df['longitude'])
            df['geo_score'] = np.clip(1.0 - (d_a / 20.0), 0.0, 1.0)
            df['dist_a_km'] = np.round(d_a, 1)
            df['dist_b_km'] = None
        else:
            df['geo_score'] = 0.5
            df['dist_a_km'] = None
            df['dist_b_km'] = None

        # 2. Semantic relevance on truthful metadata (40% weight)
        df['sem_score'] = 0.5
        if self.index_emb is not None and query:
            df['sem_score'] = self._calc_semantic_sim(df['sandbox_id'].tolist(), query)

        df['discovery_score'] = 0.60 * df['geo_score'] + 0.40 * df['sem_score']

        top = df.sort_values('discovery_score', ascending=False).head(k)

        results = []
        for _, row in top.iterrows():
            budget_note = "Chưa rõ giá — Không bảo đảm vừa ngân sách" if budget else "Chưa rõ khoảng giá"
            da = row['dist_a_km']
            db = row['dist_b_km']
            max_d = round(float(max(da, db)), 1) if (da is not None and db is not None) else None
            imb_d = round(float(abs(da - db)), 1) if (da is not None and db is not None) else None

            results.append({
                "sandbox_id": row['sandbox_id'],
                "name": row['name'],
                "category": row['category'],
                "district": row['district'],
                "address": row['address'],
                "latitude": float(row['latitude']) if pd.notna(row['latitude']) else None,
                "longitude": float(row['longitude']) if pd.notna(row['longitude']) else None,
                "price_min": None,
                "price_max": None,
                "price_status": budget_note,
                "rating": None,
                "review_count": None,
                "community_rating_status": "Chưa có đánh giá cộng đồng",
                "tier": "tier_2_discovery",
                "discovery_score": round(float(row['discovery_score']), 3),
                "geo_dist_km": {
                    "a": da,
                    "b": db,
                    "distance_a_km": da,
                    "distance_b_km": db,
                    "max_distance_km": max_d,
                    "distance_imbalance_km": imb_d
                },
                "data_status": "discovery_ready",
                "badge": "📍 Địa điểm mới được định vị quanh bạn • Chưa có đánh giá cộng đồng",
                "source_license": row.get('source_license', 'ODbL-1.0'),
                "source_attribution": "Thông tin địa điểm từ OpenStreetMap (ODbL 1.0)" if row.get('source_license') == 'ODbL-1.0' else "Thông tin địa điểm đối chiếu"
            })
        return results

    def _calc_semantic_sim(self, sandbox_ids: list[str], query: str) -> np.ndarray:
        """Tính cosine similarity ngữ nghĩa từ sandbox BGE-M3 index."""
        if not sandbox_ids:
            return np.array([], dtype=float)

        if self.index_emb is None or self.index_meta is None:
            return np.full(len(sandbox_ids), 0.5, dtype=float)

        try:
            if self.encoder_model is None:
                from sentence_transformers import SentenceTransformer
                self.encoder_model = SentenceTransformer('BAAI/bge-m3', device='cpu')
            q_emb = self.encoder_model.encode([query], normalize_embeddings=True)[0]

            # Map sandbox_ids to indices in meta
            meta_id_to_idx = {sid: idx for idx, sid in enumerate(self.index_meta['sandbox_id'])}
            sims = []
            for sid in sandbox_ids:
                if sid in meta_id_to_idx:
                    idx = meta_id_to_idx[sid]
                    sim = float(np.dot(q_emb, self.index_emb[idx]))
                    sims.append(np.clip((sim + 1.0) / 2.0, 0.0, 1.0))
                else:
                    sims.append(0.5)
            return np.array(sims, dtype=float)
        except Exception:
            return np.full(len(sandbox_ids), 0.5, dtype=float)
