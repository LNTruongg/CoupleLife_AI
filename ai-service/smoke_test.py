"""Kiểm tra nhanh toàn bộ hệ thống: mỗi phần báo ĐẠT / LỖI + thời gian.

Chạy:  python smoke_test.py            (đầy đủ, dùng LLM nếu Ollama đang chạy)
       python smoke_test.py --no-llm   (bỏ qua các bước cần Ollama)
       python smoke_test.py --quick    (bỏ qua kiểm thử ingest và đánh giá, ~1 phút)
"""
import json
import shutil
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.request
from pathlib import Path

import config as cfg

sys.stdout.reconfigure(encoding="utf-8")
ARGS = set(sys.argv[1:])
RESULTS = []


def ollama_up():
    try:
        urllib.request.urlopen(cfg.OLLAMA_URL.replace("/api/chat", "/api/tags"), timeout=3)
        return True
    except Exception:
        return False


USE_LLM = "--no-llm" not in ARGS and ollama_up()


def test(name, needs_llm=False, slow=False):
    def deco(fn):
        def run():
            if needs_llm and not USE_LLM:
                RESULTS.append((name, "BỎ QUA", 0, "cần Ollama"))
                return
            if slow and "--quick" in ARGS:
                RESULTS.append((name, "BỎ QUA", 0, "--quick"))
                return
            t = time.time()
            try:
                note = fn() or ""
                RESULTS.append((name, "ĐẠT", time.time() - t, note))
            except Exception as e:
                RESULTS.append((name, "LỖI", time.time() - t, f"{type(e).__name__}: {e}"))
                traceback.print_exc()
            print(f"[{RESULTS[-1][1]:6s}] {name} ({RESULTS[-1][2]:.1f}s) {RESULTS[-1][3]}", flush=True)
        TESTS.append(run)
        return fn
    return deco


TESTS = []


def check(cond, msg):
    if not cond:
        raise AssertionError(msg)


# ======================= Các bài kiểm tra =======================

@test("1. Nạp toàn bộ module")
def _():
    import importlib
    mods = ["common", "ratings", "scoring", "semantic", "vector_store", "absa", "llm", "query_parser",
            "explainer", "ranker", "personality", "feedback", "recommend", "ingest"]
    for m in mods:
        importlib.import_module(m)
    return f"{len(mods)} module"


@test("2. File dữ liệu cần thiết")
def _():
    need = [cfg.RAW_RESTAURANTS, cfg.RAW_REVIEWS, cfg.RESTAURANTS_CLEAN, cfg.REVIEWS_CLEAN, cfg.SCORES,
            cfg.RESTAURANT_TRAITS, cfg.BAYES_PARAMS, cfg.ABSA_REVIEW_PRED, cfg.ABSA_PROBE, cfg.SCORE_REFERENCE,
            cfg.INDEX_DIR / "CURRENT"]
    missing = [str(p.relative_to(cfg.BASE)) for p in need if not p.exists()]
    check(not missing, f"thiếu: {missing}")
    import pandas as pd
    R = pd.read_csv(cfg.RESTAURANTS_CLEAN, encoding="utf-8-sig")
    S = pd.read_csv(cfg.SCORES, encoding="utf-8-sig")
    check(R["restaurant_id"].is_unique, "restaurant_id trùng")
    check(set(R["restaurant_id"]) == set(S["restaurant_id"]), "bảng điểm lệch bảng quán")
    return f"{len(R)} quán, {len(S)} dòng điểm"


@test("3. Luật trích quận / ngân sách")
def _():
    from query_parser import parse_budget, parse_districts
    cases = [("chỗ ăn tối lãng mạn Quận 3 dưới 400k", ["Quận 3"], 200_000),
             ("cafe yên tĩnh ở Bình Thạnh tầm 100k/người", ["Quận Bình Thạnh"], 100_000),
             ("q1 hoặc q.10, khoảng 1tr cho 2 người", ["Quận 1", "Quận 10"], 500_000),
             ("ngân sách 300.000đ/người, gần Phú Nhuận", ["Quận Phú Nhuận"], 300_000),
             ("nhà hàng view đẹp", [], None)]
    bad = [t for t, d, b in cases if sorted(parse_districts(t)) != sorted(d) or parse_budget(t)[0] != b]
    check(not bad, f"sai: {bad}")
    return f"{len(cases)}/{len(cases)} ca đúng"


@test("4. Tìm kiếm ngữ nghĩa")
def _():
    from semantic import search
    res = search("pizza mì Ý kiểu Tây", k=10)
    hit = res["name"].str.contains("pizza|pasta|mì ý", case=False).sum()
    check(hit >= 5, f"chỉ {hit}/10 quán liên quan pizza")
    return f"{hit}/10 quán có pizza/mì Ý | #1 {res['name'].iloc[0][:30]}"


@test("5. Xếp hạng hai người (TOPSIS) + tính xác định")
def _():
    from ranker import Person, rank_for_couple
    a = Person("A", (10.7769, 106.7009), 400_000)
    b = Person("B", (10.8494, 106.7537), 250_000)
    r1 = rank_for_couple(a, b, query="ăn tối lãng mạn yên tĩnh", k=10)
    r2 = rank_for_couple(a, b, query="ăn tối lãng mạn yên tĩnh", k=10)
    check(len(r1) == 10, f"chỉ trả {len(r1)} quán")
    check(r1["restaurant_id"].tolist() == r2["restaurant_id"].tolist(), "hai lần chạy khác kết quả")
    check((r1["price_min"].isna() | (r1["price_min"] <= 250_000)).all(), "có quán vượt ngân sách chung")
    return f"#1 {r1['name'].iloc[0][:30]} | điểm {r1['group_score'].iloc[0]:.3f}"


@test("6. Tính cách: hồ sơ, xin phép, chia sẻ, xóa")
def _():
    import pandas as pd
    from personality import ProfileStore, build_profile, personality_fit
    ans = {"b1": 5, "b6": 2, "p1": 1, "p4": 5}
    p = build_profile(ans)
    check(all(0 <= v <= 1 for v in p["p"].values()), "p ngoài [0,1]")
    fit = personality_fit(p, pd.read_csv(cfg.RESTAURANT_TRAITS, encoding="utf-8-sig"))
    check(fit.between(0, 1).all(), "fit ngoài [0,1]")
    tmp = Path(tempfile.mkdtemp())
    try:
        st = ProfileStore(tmp)
        try:
            st.save("u1", ans, consent=False)
            raise AssertionError("lưu được dù không đồng ý")
        except PermissionError:
            pass
        st.save("u1", ans, consent=True, share_with_partner=False)
        check("p" not in st.partner_view("u1"), "lộ hồ sơ cho người kia")
        check(st.delete("u1") and st.load("u1") is None, "xóa không được")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return "đồng ý / không chia sẻ / xóa đều đúng"


@test("7. Chống bịa trong lời giải thích")
def _():
    from explainer import build_context, validate_explanations
    from ranker import Person, rank_for_couple
    r = rank_for_couple(Person("A"), Person("B"), query="cafe yên tĩnh", k=2)
    ctx = build_context(r)
    i0, i1 = list(ctx)
    fake = [{"restaurant_id": i0, "explanation": "Giá chỉ 999k, mở cửa 24/7, rất lãng mạn và yên tĩnh."},
            {"restaurant_id": i1, "explanation": f"Đẹp như {ctx[i0]['ten']}, rất hợp hẹn hò buổi tối."}]
    good, errs = validate_explanations(fake, ctx)
    check(not good, f"lọt lời bịa: {good}")
    return f"chặn {len(errs) - 1}/2 lời bịa"


@test("8. Gợi ý đầy đủ không cần LLM (recommend --no-llm)")
def _():
    from ranker import Person
    from recommend import recommend
    res = recommend("cafe yên tĩnh Quận 1 tầm 100k/người", Person("A"), Person("B"), k=3, use_llm=False)
    p = res["parsed"]
    check(p["districts"] == ["Quận 1"] and p["budget_per_person"] == 100_000, f"hiểu sai: {p}")
    check(all(it["district"] in (None, "Quận 1") for it in res["items"]), "có quán ngoài Quận 1")
    check(all(it["explanation"] for it in res["items"]), "thiếu lời giải thích")
    return f"{len(res['items'])} quán | #1 {res['items'][0]['name'][:30]}"


@test("9. Gợi ý đầy đủ CÓ LLM (hiểu câu hỏi + giải thích)", needs_llm=True)
def _():
    from ranker import Person
    from recommend import recommend
    res = recommend("Tối nay muốn ăn tối lãng mạn ở Quận 1, dưới 800k cho 2 người, mình thích yên tĩnh",
                    Person("A"), Person("B"), k=3, use_llm=True)
    check(res["parsed"]["llm_ok"], f"LLM không trích được: {res['parsed']['assumptions']}")
    n_llm = sum(it["explanation_source"] == "llm" for it in res["items"])
    check(n_llm >= 1, "không có lời giải thích nào từ LLM qua được kiểm tra")
    return f"câu tìm: \"{res['parsed']['semantic_query']}\" | {n_llm}/3 giải thích từ LLM"


@test("10. Vòng phản hồi (cập nhật hồ sơ)")
def _():
    import pandas as pd
    from feedback import update_profile
    from personality import build_profile
    rec = build_profile({"p1": 1, "p4": 5})
    T = pd.read_csv(cfg.RESTAURANT_TRAITS, encoding="utf-8-sig").set_index("restaurant_id")
    loud = T["lively"].idxmax()
    p0 = rec["p"]["lively"]
    for _ in range(5):
        rec = update_profile(rec, T.loc[loud], liked=True)
    check(rec["p"]["lively"] > p0, "thích quán sôi động nhưng p['lively'] không tăng")
    return f"lively {p0:.2f} -> {rec['p']['lively']:.2f} sau 5 lượt thích quán sôi động"


def _run_script(args, timeout):
    r = subprocess.run([sys.executable, *args], cwd=cfg.BASE, capture_output=True, text=True,
                       encoding="utf-8", errors="replace", timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(f"thoát mã {r.returncode}: {r.stderr.strip().splitlines()[-1] if r.stderr.strip() else ''}")
    return r.stdout


@test("11. Nhập quán mới trên bản sao dữ liệu (ingest)", slow=True)
def _():
    out = _run_script(["stage7_test_ingest.py"], timeout=900)
    check("trạng thái: aborted" in out, "đợt nhiều lỗi không bị hủy")
    check("trạng thái: ok" in out and "trạng thái: no_change" in out, "nhập / chạy lại không đúng")
    line = next(l for l in out.splitlines() if "thay đổi tối đa" in l)
    diff = float(line.split("tối đa:")[1].split()[0])
    check(diff < 0.001, f"điểm quán cũ bị xê dịch {diff}")
    shutil.rmtree(cfg.BASE / ".cache" / "sandbox", ignore_errors=True)
    return f"hủy đợt lỗi / upsert / không nhân đôi / quán cũ xê dịch {diff:.5f}"


@test("12. Đánh giá Recall@10 / NDCG@10 (nhãn đã cache)", slow=True)
def _():
    out = _run_script(["evaluate.py", "--no-judge"], timeout=900)
    lines = out.splitlines()
    i = next(k for k, l in enumerate(lines) if "TRUNG BÌNH" in l)
    rows = [l.split() for l in lines[i + 1:i + 8] if l.startswith("V")][:4]
    vals = {r[0]: (float(r[1]), float(r[2])) for r in rows}
    check(vals["V3_absa"][1] > vals["V1_rating"][1], "hệ thống đầy đủ không tốt hơn chỉ rating")
    return " | ".join(f"{k.split('_')[0]} NDCG {v[1]:.3f}" for k, v in vals.items())


if __name__ == "__main__":
    print(f"Thư mục: {cfg.BASE}\nOllama: {'có' if USE_LLM else 'không dùng'}\n")
    t0 = time.time()
    for run in TESTS:
        run()
    n_fail = sum(r[1] == "LỖI" for r in RESULTS)
    print("\n" + "=" * 80)
    for name, st, dt, note in RESULTS:
        print(f"{st:7s} {name:58s} {dt:6.1f}s")
    print("=" * 80)
    print(f"{sum(r[1] == 'ĐẠT' for r in RESULTS)} đạt, {n_fail} lỗi, "
          f"{sum(r[1] == 'BỎ QUA' for r in RESULTS)} bỏ qua — tổng {time.time() - t0:.0f}s")
    sys.exit(1 if n_fail else 0)
