"""Integration tests for Sandbox Two-Tier Recommendation Engine."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
from sandbox_recommend import SandboxRecommendationEngine, Person

@pytest.fixture(scope="module")
def engine():
    return SandboxRecommendationEngine()

def test_tier_1_ranking_ready_structure(engine):
    p_a = Person("An", location=(10.7769, 106.7009), budget_max=250_000)
    p_b = Person("Bình", location=(10.7828, 106.6874), budget_max=250_000)
    res = engine.recommend("quán ăn tối lãng mạn", p_a, p_b, k_ranked=5, k_discovery=5)

    assert len(res["tier_1_ranked"]) > 0
    top = res["tier_1_ranked"][0]
    assert top["tier"] == "tier_1_ranked"
    assert top["data_status"] == "ranking_ready"
    assert top["price_min"] is not None and top["price_min"] > 0
    assert top["rating"] is not None and top["rating"] > 0
    assert top["review_count"] is not None and top["review_count"] >= 5
    assert "⭐" in top["badge"]

def test_tier_2_discovery_ready_structure(engine):
    p_a = Person("An", location=(10.7769, 106.7009), budget_max=150_000)
    p_b = Person("Bình", location=(10.7828, 106.6874), budget_max=150_000)
    res = engine.recommend("cà phê trò chuyện", p_a, p_b, k_ranked=5, k_discovery=5)

    assert len(res["tier_2_discovery"]) > 0
    top = res["tier_2_discovery"][0]
    assert top["tier"] == "tier_2_discovery"
    assert top["data_status"] == "discovery_ready"
    assert top["price_min"] is None
    assert top["price_max"] is None
    assert top["rating"] is None
    assert top["review_count"] is None
    assert "Chưa có đánh giá" in top["community_rating_status"]
    assert "Không bảo đảm vừa ngân sách" in top["price_status"]
    assert "📍" in top["badge"]

def test_strict_category_intent_filtering(engine):
    p_a = Person("An", location=(10.7769, 106.7009))
    p_b = Person("Bình", location=(10.7828, 106.6874))
    res = engine.recommend("tiệm bánh ngọt sinh nhật", p_a, p_b, k_ranked=5, k_discovery=5)

    all_v = res["tier_1_ranked"] + res["tier_2_discovery"]
    assert len(all_v) > 0
    for v in all_v:
        assert v["category"] == "bakery"

def test_outer_district_discovery_coverage(engine):
    p_a = Person("An", location=(11.0067, 106.4952)) # Củ Chi
    p_b = Person("Bình", location=(11.0067, 106.4952))
    res = engine.recommend("quán ăn gia đình", p_a, p_b, districts=["Huyện Củ Chi"], k_ranked=5, k_discovery=5)

    all_v = res["tier_1_ranked"] + res["tier_2_discovery"]
    assert len(all_v) > 0
    for v in all_v:
        assert v["district"] == "Huyện Củ Chi"
