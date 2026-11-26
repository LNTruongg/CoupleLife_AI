"""Lớp điều phối (sẽ là lõi của API web): câu hỏi -> tiêu chí -> xếp hạng xác định -> giải thích.

LLM chỉ dùng ở 2 chỗ: hiểu câu hỏi (query_parser) và viết giải thích (explainer).
Thứ hạng hoàn toàn do công thức (ranker) quyết định.
"""
import pandas as pd

import config as cfg
from explainer import explain
from personality import adjust_weights, personality_fit
from query_parser import parse_query
from ranker import Person, rank_for_couple

_traits = None


def _get_traits():
    global _traits
    if _traits is None:
        _traits = pd.read_csv(cfg.RESTAURANT_TRAITS, encoding="utf-8-sig")
    return _traits


def recommend(query, a, b, profiles=None, k=cfg.EXPLAIN_TOP_K, use_llm=True, geo_aware=None, ranking_v2=None):
    """a, b: Person (tên, vị trí, ngân sách, weights). profiles: {tên: hồ sơ} — chỉ của người ĐÃ đồng ý."""
    if ranking_v2 is None:
        ranking_v2 = getattr(cfg, "RANKING_V2_ENABLED", False)
    if geo_aware is None:
        geo_aware = getattr(cfg, "GEO_AWARE_ENABLED", False)

    profiles = profiles or {}
    parsed = parse_query(query, use_llm=use_llm)

    # Trọng số theo thứ tự ưu tiên:
    # 1. Mặc định (hoặc hồ sơ tính cách nếu có)
    # 2. Trọng số tùy biến do người dùng/caller truyền vào (p.weights)
    # 3. Trọng số trích xuất từ câu hỏi LLM (chỉ bổ sung cho các tiêu chí người dùng CHƯA set)
    people, pfit = [], {}
    base_default_weights = dict(cfg.DEFAULT_WEIGHTS_V2 if ranking_v2 else cfg.DEFAULT_WEIGHTS)
    for p, w_query in ((a, parsed["weights_a"]), (b, parsed["weights_b"])):
        w = adjust_weights(profiles[p.name]) if p.name in profiles else dict(base_default_weights)
        if p.weights:
            w.update(p.weights)
        if w_query:
            for k_w, v_w in w_query.items():
                if not p.weights or k_w not in p.weights:
                    w[k_w] = v_w
        budget = parsed["budget_per_person"] if parsed["budget_per_person"] else p.budget_max
        people.append(Person(p.name, p.location, budget, weights=w))
        if p.name in profiles:
            pfit[p.name] = personality_fit(profiles[p.name], _get_traits())

    target_pts = parsed.get("target_place_types") or None
    ranked = rank_for_couple(people[0], people[1], query=parsed["semantic_query"], k=k,
                             districts=parsed["districts"] or None, place_types=target_pts,
                             personality_fit=pfit or None, geo_aware=geo_aware, ranking_v2=ranking_v2)
    both_fit = None
    if len(pfit) == 2:
        both_fit = dict(zip(ranked["restaurant_id"],
                            (ranked[f"pfit_{a.name}"] >= 0.6) & (ranked[f"pfit_{b.name}"] >= 0.6)))
    expl, errors = explain(ranked, both_fit, use_llm=use_llm)
    ex = {e["restaurant_id"]: e for e in expl}

    items = []
    for i, r in ranked.iterrows():
        e = ex.get(r["restaurant_id"], {})
        items.append({"rank": i + 1, "restaurant_id": r["restaurant_id"], "name": r["name"],
                      "district": r["district"], "address": r["address"],
                      "price_min": None if pd.isna(r["price_min"]) else int(r["price_min"]),
                      "price_max": None if pd.isna(r["price_max"]) else int(r["price_max"]),
                      "group_score": round(float(r["group_score"]), 4), "tradeoff_label": r["tradeoff_label"],
                      "explanation": e.get("explanation"), "explanation_source": e.get("source")})
    return {"parsed": parsed, "items": items, "ranking_log": ranked.attrs["log"],
            "explain_errors": errors, "ranked_frame": ranked}
