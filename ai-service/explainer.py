"""Giai đoạn 6b: LLM viết lời giải thích cho top quán, CHỈ dựa trên dữ liệu đã truy xuất (RAG).

Chống bịa: kiểm tra đúng danh sách restaurant_id, mọi con số phải có trong dữ liệu của chính quán đó,
không nhắc tên quán khác. Vi phạm -> dùng lời giải thích theo mẫu (xác định).
Quyền riêng tư: chỉ nói "hợp với cả hai" ở mức chung, không nêu chi tiết tính cách của ai.
"""
import json
import re

import numpy as np
import pandas as pd

import config as cfg
from common import fold

ASPECT_VI = {"ambience": "không gian đẹp", "romantic": "lãng mạn", "quiet": "yên tĩnh", "view": "view đẹp",
             "privacy": "riêng tư", "food": "món ăn ngon", "service": "phục vụ tốt", "price": "giá hợp lý"}
_cache = {}


def _fmt_price(lo, hi):
    if pd.isna(lo):
        return "chưa có thông tin giá"
    return f"{int(lo) // 1000}k - {int(hi) // 1000}k" if hi != lo else f"{int(lo) // 1000}k"


def _review_evidence(rid, n=2):
    """Không có câu hỏi -> lấy review khen nhiều khía cạnh hẹn hò/món ăn nhất của quán."""
    if "aspects" not in _cache:
        A = pd.read_csv(cfg.ABSA_REVIEW_PRED, encoding="utf-8-sig")
        V = pd.read_csv(cfg.REVIEWS_CLEAN, encoding="utf-8-sig", usecols=["review_id", "review_text"])
        A["s"] = A[["ambience_pos", "romantic_pos", "quiet_pos", "view_pos", "food_pos"]].sum(axis=1)
        _cache["aspects"] = A.merge(V, on="review_id")
    A = _cache["aspects"]
    top = A[A["restaurant_id"] == rid].nlargest(n, "s")
    return [t[:220] for t in top["review_text"]]


def _strengths(rid, k=3):
    if "scores" not in _cache:
        _cache["scores"] = pd.read_csv(cfg.SCORES, encoding="utf-8-sig").set_index("restaurant_id")
    s = _cache["scores"].loc[rid]
    z = {a: s[f"{a}_z"] for a in cfg.DATE_WEIGHTS}
    z["food"] = (s["food_pct"] - 0.5) * 4  # đưa về thang gần với z để so sánh
    return [ASPECT_VI[a] for a, v in sorted(z.items(), key=lambda x: -x[1]) if v > 0.5][:k]


def build_context(ranked, both_fit=None):
    """Dữ liệu được phép dùng cho từng quán (dict theo restaurant_id)."""
    ctx = {}
    for _, r in ranked.iterrows():
        ev = r.get("evidence")
        snippets = [t[:220] for _, t in ev][:2] if isinstance(ev, list) and ev else _review_evidence(r["restaurant_id"])
        ctx[r["restaurant_id"]] = {
            "restaurant_id": r["restaurant_id"], "ten": r["name"], "quan": r["district"],
            "dia_chi": r["address_new"] if isinstance(r.get("address_new"), str) else r["address"],
            "gia_moi_nguoi": _fmt_price(r["price_min"], r["price_max"]),
            "gio_mo_cua": r["opening_hours"] if isinstance(r["opening_hours"], str) else "chưa có thông tin",
            "danh_gia": r["tradeoff_label"], "diem_noi_bat": _strengths(r["restaurant_id"]),
            "hop_ca_hai": bool(both_fit and both_fit.get(r["restaurant_id"], False)),
            "trich_review": snippets,
        }
    return ctx


SCHEMA = {"type": "object", "properties": {"items": {"type": "array", "items": {
    "type": "object", "properties": {"restaurant_id": {"type": "string"}, "explanation": {"type": "string"}},
    "required": ["restaurant_id", "explanation"]}}}, "required": ["items"]}

SYSTEM = (
    "Bạn là trợ lý gợi ý quán hẹn hò ở TP.HCM. Với MỖI quán trong dữ liệu, viết 2-3 câu tiếng Việt tự nhiên, "
    "giải thích vì sao quán hợp với cặp đôi.\n"
    "QUY TẮC BẮT BUỘC: chỉ dùng thông tin trong dữ liệu được cung cấp; KHÔNG bịa món, giá, giờ, địa chỉ, "
    "không nhắc quán khác. Giá chỉ được ghi đúng như 'gia_moi_nguoi'. Nếu 'hop_ca_hai' = true thì có thể nói "
    "quán hợp gu cả hai người, nhưng không nói chi tiết tính cách của ai. Có thể dẫn ý từ 'trich_review'.\n"
    "Trả về JSON {\"items\": [{\"restaurant_id\": ..., \"explanation\": ...}]} theo đúng thứ tự."
)


def _numbers(s):
    return set(re.findall(r"\d+", s))


def validate_explanations(items, ctx):
    """Trả về (dict id -> explanation hợp lệ, danh sách lỗi)."""
    out, errors = {}, []
    names = {rid: fold(c["ten"]) for rid, c in ctx.items()}
    for it in items if isinstance(items, list) else []:
        rid, text = str(it.get("restaurant_id", "")), str(it.get("explanation", "")).strip()
        if rid not in ctx:
            errors.append(f"id lạ: {rid}")
            continue
        if not 20 <= len(text) <= 700:
            errors.append(f"{rid}: độ dài {len(text)}")
            continue
        allowed = _numbers(json.dumps(ctx[rid], ensure_ascii=False))
        bad = _numbers(text) - allowed
        if bad:
            errors.append(f"{rid}: số không có trong dữ liệu {sorted(bad)}")
            continue
        others = [n for o, n in names.items() if o != rid and len(n) > 6 and n in fold(text)]
        if others:
            errors.append(f"{rid}: nhắc quán khác")
            continue
        out[rid] = text
    missing = set(ctx) - set(out)
    if missing:
        errors.append(f"thiếu/không hợp lệ: {len(missing)} quán")
    return out, errors


def template_explanation(c):
    parts = [f"{c['ten']} ({c['quan']}, {c['gia_moi_nguoi']}/người): {c['danh_gia']}."]
    if c["diem_noi_bat"]:
        parts.append("Điểm nổi bật theo review: " + ", ".join(c["diem_noi_bat"]) + ".")
    if c["hop_ca_hai"]:
        parts.append("Quán hợp với hồ sơ của cả hai bạn.")
    if c["trich_review"]:
        parts.append(f"Một review viết: “{c['trich_review'][0][:120]}…”")
    return " ".join(parts)


def explain(ranked, both_fit=None, use_llm=True):
    """Trả về (list dict {restaurant_id, explanation, source}, danh sách lỗi kiểm tra)."""
    ctx = build_context(ranked.head(cfg.EXPLAIN_TOP_K), both_fit)
    good, errors = {}, []
    if use_llm:
        try:
            from llm import ollama_json
            payload = json.dumps(list(ctx.values()), ensure_ascii=False)
            obj = ollama_json([{"role": "system", "content": SYSTEM}, {"role": "user", "content": payload}],
                              SCHEMA, timeout=300, temperature=0.3, num_ctx=8192)
            good, errors = validate_explanations(obj.get("items"), ctx)
        except Exception as e:
            errors.append(f"LLM lỗi: {type(e).__name__}: {e}")
        # Quán bị sót / không hợp lệ: gọi lại riêng từng quán (ngữ cảnh ngắn -> LLM ít sai hơn)
        for rid in [r for r in ctx if r not in good]:
            try:
                obj = ollama_json([{"role": "system", "content": SYSTEM},
                                   {"role": "user", "content": json.dumps([ctx[rid]], ensure_ascii=False)}],
                                  SCHEMA, timeout=120, temperature=0.3)
                g, _ = validate_explanations(obj.get("items"), {rid: ctx[rid]})
                if rid in g:
                    good[rid] = g[rid]
                    errors.append(f"{rid}: sửa được khi gọi lại riêng")
            except Exception as e:
                errors.append(f"{rid}: gọi lại lỗi {type(e).__name__}")
    return [{"restaurant_id": rid, "explanation": good.get(rid) or template_explanation(c),
             "source": "llm" if rid in good else "template"} for rid, c in ctx.items()], errors
