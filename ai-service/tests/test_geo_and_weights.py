"""Tests for weight inheritance and Geo-Aware Candidate Pooling in AI Service."""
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
from ranker import Person, rank_for_couple
from recommend import recommend


def test_weight_inheritance_custom_overrides_default():
    """Prove caller/user custom weights are preserved and reach the ranker."""
    custom_w_a = {"distance_km": 0.40, "couple_score": 0.30}
    custom_w_b = {"price_fit": 0.35, "semantic_match": 0.35}

    a = Person("An", location=(10.8041, 106.7345), budget_max=300_000, weights=custom_w_a)
    b = Person("Binh", location=(10.7295, 106.7196), budget_max=300_000, weights=custom_w_b)

    res = recommend("an toi lang man", a, b, use_llm=False, geo_aware=False)
    ranking_log = res["ranking_log"]
    used_weights = res["ranked_frame"].attrs["weights"]

    # In topsis, used_weights normalizes the active criteria
    # An's distance_km weight was set to 0.40 (much higher than default 0.15)
    assert "An" in used_weights
    assert "Binh" in used_weights
    assert used_weights["An"]["distance_km"] > used_weights["Binh"]["distance_km"]


def test_w_query_does_not_overwrite_user_explicit_weights():
    """Prove that query-derived weights do NOT overwrite user-specified weights."""
    custom_w_a = {"distance_km": 0.50}
    a = Person("An", location=(10.8041, 106.7345), budget_max=300_000, weights=custom_w_a)
    b = Person("Binh", location=(10.8041, 106.7345), budget_max=300_000)

    # recommend with query
    res = recommend("quan an gan day", a, b, use_llm=False)
    # An's explicit distance_km weight was 0.50
    # In topsis used weights, An's normalized distance weight must be higher than default
    used_weights = res["ranked_frame"].attrs["weights"]
    assert used_weights["An"]["distance_km"] > used_weights["Binh"]["distance_km"]


def test_geo_aware_flag_baseline_identity():
    """Prove that geo_aware=False produces 100% identical results to default baseline."""
    a = Person("An", location=(10.8041, 106.7345), budget_max=400_000)
    b = Person("Binh", location=(10.7295, 106.7196), budget_max=400_000)

    # Baseline call
    res_base = recommend("quan an rooftop view dep", a, b, use_llm=False, geo_aware=False)
    # Default call (with GEO_AWARE_ENABLED=False)
    res_default = recommend("quan an rooftop view dep", a, b, use_llm=False)

    df_base = res_base["ranked_frame"]
    df_default = res_default["ranked_frame"]

    assert list(df_base["restaurant_id"]) == list(df_default["restaurant_id"])
    assert np.allclose(df_base["group_score"], df_default["group_score"])
    assert res_base["ranking_log"]["geo_aware"] is False


def test_geo_aware_pooling_mechanics():
    """Prove that geo_aware=True combines top 50 semantic and top 30 geo candidates."""
    a = Person("An", location=(10.7295, 106.7196), budget_max=500_000)  # Phu My Hung
    b = Person("Binh", location=(10.7295, 106.7196), budget_max=500_000)

    res_geo = recommend("mon nhat sushi sashimi", a, b, use_llm=False, geo_aware=True)
    log = res_geo["ranking_log"]

    assert log["geo_aware"] is True
    assert log["n_semantic_candidates"] <= 50
    assert log["n_geo_candidates"] <= 30
    assert log["n_combined_candidates"] <= (log["n_semantic_candidates"] + log["n_geo_candidates"])
    assert log["n_combined_candidates"] >= log["n_semantic_candidates"]

    # Check that ranked dataframe has NO NaN in semantic_match
    df = res_geo["ranked_frame"]
    assert df["semantic_match"].isna().sum() == 0
    # Check that all returned restaurants have passed quality thresholds
    assert (df["couple_score"] >= 0.40).all()
