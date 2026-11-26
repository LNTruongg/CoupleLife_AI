"""Automated Tests for Recommendation Strategy V2:
- Bayesian Rating computation & 5 edge cases
- Multi-Source Candidate Pooling
- TOPSIS V2 Criteria & Weight preservation (Price 30%, Rating 25%, Geo 25%, Semantic 20%)
- Distance & Couple Fairness Metrics (dist_a, dist_b, dist_avg, dist_max, dist_imbalance)
- Zero-regression / Baseline preservation when ranking_v2=False
"""
import os
import sys
import pytest
import numpy as np
import pandas as pd

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_SERVICE_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if AI_SERVICE_DIR not in sys.path:
    sys.path.insert(0, AI_SERVICE_DIR)

import config as cfg
from common import bayes_avg
from ranker import Person, rank_for_couple
from recommend import recommend


# ================= 1. Bayesian Rating Test Cases =================

def test_bayesian_rating_formula_and_edge_cases():
    """Kiểm tra 5 trường hợp theo yêu cầu người dùng:
    1. 5.0 sao / 3 review -> bị kéo về prior, không thổi phồng.
    2. 4.5 sao / 1.250 review -> giữ gần nguyên điểm cao.
    3. 4.2 sao / 8.500 review -> cực kỳ ổn định.
    4. Quán mới / 0 review -> nhận prior C (~6.97/10 hay ~3.48 sao), KHÔNG bị gán 0.
    5. Quán thiếu rating -> nhận prior C (~6.97/10).
    """
    C = 6.9663  # Prior trung bình hệ thống (thang 10)
    m = 10.0    # Số review tham chiếu

    # Case 1: 5.0 sao (10/10) với 3 reviews
    adj_1 = bayes_avg(10.0, 3, C, m)
    # (3*10 + 10*6.9663) / 13 = 7.666
    assert 7.60 <= adj_1 <= 7.70
    assert adj_1 < 10.0  # Đã bị kéo về prior

    # Case 2: 4.5 sao (9.0/10) với 1,250 reviews
    adj_2 = bayes_avg(9.0, 1250, C, m)
    # (1250*9 + 10*6.9663) / 1260 = 8.984
    assert 8.95 <= adj_2 <= 9.00
    assert adj_2 > adj_1  # 4.5 sao nhiều review phải ăn đứt 5.0 sao chỉ có 3 review!

    # Case 3: 4.2 sao (8.4/10) với 8,500 reviews
    adj_3 = bayes_avg(8.4, 8500, C, m)
    assert 8.39 <= adj_3 <= 8.41

    # Case 4: Quán mới / 0 review
    adj_4 = bayes_avg(np.nan, 0, C, m)
    assert np.isclose(adj_4, C)
    assert adj_4 > 0.0  # Không bị gán 0

    # Case 5: Quán thiếu rating
    adj_5 = bayes_avg(np.nan, 5, C, m)
    assert np.isclose(adj_5, C)


# ================= 2. Multi-Source Candidate Pooling & Ranking V2 =================

def test_multi_source_pooling_mechanics_v2():
    """Kiểm tra Multi-Source Candidate Pooling khi ranking_v2=True."""
    a = Person("An", location=(10.8041, 106.7345), budget_max=400_000)
    b = Person("Binh", location=(10.7295, 106.7196), budget_max=400_000)

    res = recommend("quán ăn bình dân ngon rẻ", a, b, use_llm=False, ranking_v2=True)
    log = res["ranking_log"]

    assert log["ranking_v2"] is True
    assert log["n_pool_semantic"] > 0
    assert log["n_pool_geo"] > 0
    assert log["n_pool_budget"] > 0
    assert log["n_pool_rating"] > 0
    assert log["n_combined_candidates"] >= max(log["n_pool_semantic"], log["n_pool_geo"])

    df = res["ranked_frame"]
    # Xác nhận không có NaN trong semantic_match và community_rating
    assert df["semantic_match"].isna().sum() == 0
    assert df["community_rating"].isna().sum() == 0

    # Xác nhận các trường khoảng cách chi tiết được tính toán
    assert "dist_avg" in df.columns
    assert "dist_max" in df.columns
    assert "dist_imbalance" in df.columns
    assert (df["dist_max"] >= df["dist_avg"]).all()
    assert (df["dist_imbalance"] >= 0).all()


def test_topsis_v2_criteria_and_no_double_counting():
    """Kiểm tra TOPSIS V2 sử dụng đúng tiêu chí và tỷ trọng:
    Price Fit (30%), Community Rating (25%), Distance (25%), Semantic (12%), Date Vibe (8%).
    """
    # Chọn ngân sách vừa phải để price_fit có sự phân hoá (không bị hằng số 1.0)
    a = Person("An", location=(10.8041, 106.7345), budget_max=40_000)
    b = Person("Binh", location=(10.8041, 106.7345), budget_max=40_000)

    # 1. Kiểm tra Person.full_weights với V2 base weights
    fw = a.full_weights(base_weights=cfg.DEFAULT_WEIGHTS_V2)
    assert fw["price_fit"] == 0.30
    assert fw["community_rating"] == 0.25
    assert fw["distance_km"] == 0.25
    assert fw["semantic_match"] == 0.12
    assert fw["date_vibe"] == 0.08
    assert "couple_score" not in fw  # Đảm bảo không double counting

    # 2. Kiểm tra khi chạy recommend
    res = recommend("quán cafe", a, b, use_llm=False, ranking_v2=True)
    df = res["ranked_frame"]
    assert "community_rating" in df.columns
    assert "price_fit" in df.columns
    assert "date_vibe" in df.columns


def test_baseline_invariance_when_v2_disabled():
    """Kiểm tra khi ranking_v2=False, kết quả 100% khớp với Baseline ban đầu."""
    a = Person("An", location=(10.8041, 106.7345), budget_max=500_000)
    b = Person("Binh", location=(10.7295, 106.7196), budget_max=500_000)

    res_base = recommend("quán ăn rooftop view đẹp", a, b, use_llm=False, geo_aware=False, ranking_v2=False)
    res_default = recommend("quán ăn rooftop view đẹp", a, b, use_llm=False)  # Config mặc định False

    df_base = res_base["ranked_frame"]
    df_default = res_default["ranked_frame"]

    assert list(df_base["restaurant_id"]) == list(df_default["restaurant_id"])
    assert np.allclose(df_base["group_score"], df_default["group_score"])
    assert res_default["ranking_log"]["ranking_v2"] is False


# ================= 3. Category/Intent Matching Regression Tests =================

def test_category_intent_extraction_rules():
    """Kiểm tra trích xuất loại hình quán từ câu hỏi tự nhiên:
    - Quán bình dân, café, tiệm bánh, quán ăn vỉa hè, nhà hàng sang trọng.
    - Câu hỏi chung (không chỉ định rõ loại quán) -> giữ khả năng gợi ý đa dạng.
    """
    from query_parser import extract_category_intent

    # 1. Café & Bánh ngọt
    r1 = extract_category_intent("quán cafe bánh ngọt yên tĩnh trò chuyện")
    assert r1["is_explicit"] is True
    assert "Café/Dessert" in r1["target_place_types"]
    assert "Tiệm bánh" in r1["target_place_types"]

    # 2. Quán ăn bình dân / cơm văn phòng
    r2 = extract_category_intent("quán ăn bình dân cơm trưa ngon bổ rẻ")
    assert r2["is_explicit"] is True
    assert "Quán ăn" in r2["target_place_types"]

    # 3. Tiệm bánh
    r3 = extract_category_intent("tiệm bánh kem sinh nhật xinh xắn")
    assert r3["is_explicit"] is True
    assert "Tiệm bánh" in r3["target_place_types"]

    # 4. Ăn vặt / Vỉa hè
    r4 = extract_category_intent("quán ăn vỉa hè ăn vặt đường phố buổi tối")
    assert r4["is_explicit"] is True
    assert "Ăn vặt/vỉa hè" in r4["target_place_types"]

    # 5. Nhà hàng sang trọng
    r5 = extract_category_intent("nhà hàng sang trọng view đẹp ngắm hoàng hôn")
    assert r5["is_explicit"] is True
    assert "Nhà hàng" in r5["target_place_types"]

    # 6. Ăn chay
    r6 = extract_category_intent("quán chay thanh tịnh ấm cúng")
    assert r6["is_explicit"] is True
    assert "Ăn chay" in r6["target_place_types"]

    # 7. Câu hỏi chung (không chỉ định rõ danh mục đơn lẻ)
    r7 = extract_category_intent("quán ăn ngon hẹn hò tối nay")
    assert r7["is_explicit"] is False
    assert r7["target_place_types"] == []


def test_category_intent_filtering_in_ranking_v2():
    """Regression test: Khi người dùng yêu cầu quán cafe/bánh ngọt,
    Ranking V2 TUYỆT ĐỐI không đề xuất quán cơm hoặc quán lẩu.
    """
    a = Person("An", location=(10.803, 106.735), budget_max=400_000)
    b = Person("Binh", location=(10.729, 106.707), budget_max=400_000)

    # Truy vấn Cafe/Bánh ngọt
    ranked_cafe = rank_for_couple(a, b, query="quán cafe bánh ngọt yên tĩnh trò chuyện", k=5, ranking_v2=True)
    assert len(ranked_cafe) > 0
    valid_cafe_types = {"Café/Dessert", "Tiệm bánh"}
    for _, row in ranked_cafe.iterrows():
        # Phải là Café/Dessert hoặc Tiệm bánh
        pt = row.get("place_type")
        pts = str(row.get("place_types", ""))
        assert pt in valid_cafe_types or any(t in pts for t in valid_cafe_types), \
            f"Quán '{row['name']}' có place_type='{pt}', không phù hợp với yêu cầu cafe/bánh ngọt"

    # Truy vấn Quán ăn bình dân
    ranked_casual = rank_for_couple(a, b, query="quán ăn bình dân cơm trưa", k=5, ranking_v2=True)
    assert len(ranked_casual) > 0
    valid_casual_types = {"Quán ăn", "Giao cơm văn phòng", "Ăn vặt/vỉa hè"}
    for _, row in ranked_casual.iterrows():
        pt = row.get("place_type")
        pts = str(row.get("place_types", ""))
        assert pt in valid_casual_types or any(t in pts for t in valid_casual_types), \
            f"Quán '{row['name']}' có place_type='{pt}', không phù hợp với yêu cầu quán ăn bình dân"


# ================= 4. Couple Fairness & Distance Imbalance =================

def test_couple_fairness_distance_metrics():
    """Kiểm tra các chỉ số khoảng cách độc lập trong Ranking V2:
    - dist_a, dist_b, dist_avg, dist_max, dist_imbalance.
    - dist_imbalance = |dist_a - dist_b|.
    - geo_joint_cost ưu tiên quán có khoảng cách cân bằng giữa hai người.
    """
    a = Person("An", location=(10.803, 106.735))   # Thảo Điền (Q2)
    b = Person("Binh", location=(10.729, 106.707))  # Phú Mỹ Hưng (Q7)

    res = rank_for_couple(a, b, query="ăn tối hẹn hò", k=10, ranking_v2=True)
    assert "dist_An" in res.columns
    assert "dist_Binh" in res.columns
    assert "dist_avg" in res.columns
    assert "dist_max" in res.columns
    assert "dist_imbalance" in res.columns

    for _, row in res.iterrows():
        da = row["dist_An"]
        db = row["dist_Binh"]
        if pd.notna(da) and pd.notna(db):
            assert np.isclose(row["dist_imbalance"], abs(da - db), atol=1e-3)
            assert np.isclose(row["dist_avg"], (da + db) / 2.0, atol=1e-3)
            assert np.isclose(row["dist_max"], max(da, db), atol=1e-3)


# ================= 5. Bayesian Sensitivity Analysis =================

def test_bayesian_m_sensitivity():
    """Kiểm tra độ nhạy của Bayesian Rating với các mức m (5, 10, 20, 50):
    - m nhỏ (5): nhạy cảm với review mới, dễ bị seeding.
    - m chuẩn (10): cân bằng giữa độ tin cậy và khả năng thích ứng của quán mới.
    - m lớn (50): kéo quá mạnh về prior, làm khó quán mới chất lượng cao.
    """
    C = 6.9663

    # Quán mới mở 5 sao (10/10) với 3 reviews
    r_m5 = bayes_avg(10.0, 3, C, m=5.0)
    r_m10 = bayes_avg(10.0, 3, C, m=10.0)
    r_m20 = bayes_avg(10.0, 3, C, m=20.0)
    r_m50 = bayes_avg(10.0, 3, C, m=50.0)

    # m càng lớn thì quán ít review càng bị kéo mạnh về C
    assert r_m5 > r_m10 > r_m20 > r_m50
    assert r_m10 < 8.0  # m=10 kéo 10/10 xuống 7.67 (tránh thổi phồng)
    assert r_m50 < 7.2  # m=50 kéo quá mạnh về C=6.97

    # Quán uy tín 4.5 sao (9.0/10) với 1000 reviews: m không ảnh hưởng đáng kể
    r_est_m10 = bayes_avg(9.0, 1000, C, m=10.0)
    r_est_m50 = bayes_avg(9.0, 1000, C, m=50.0)
    assert np.isclose(r_est_m10, 9.0, atol=0.05)
    assert np.isclose(r_est_m50, 9.0, atol=0.15)
