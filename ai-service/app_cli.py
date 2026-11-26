"""Hỏi gợi ý quán hẹn hò ngay trên terminal.

Ví dụ:
    python app_cli.py "chỗ ăn tối lãng mạn Quận 3 dưới 800k cho 2 người"
    python app_cli.py "cafe yên tĩnh để trò chuyện" --no-llm --k 5
    python app_cli.py "lẩu ấm cúng" --loc-a 10.7769,106.7009 --loc-b 10.8494,106.7537
    python app_cli.py                      (chế độ hỏi liên tục, gõ 'q' để thoát)

--no-llm : không cần Ollama (trích tiêu chí bằng luật, giải thích theo mẫu)
--loc-a / --loc-b : vị trí (vĩ độ,kinh độ) của hai người -> tính khoảng cách
--budget : ngân sách mỗi người (VNĐ) nếu câu hỏi không nói
"""
import argparse
import sys

import config as cfg  # noqa: F401  (đặt biến môi trường trước khi nạp model)
from ranker import Person
from recommend import recommend


def _loc(s):
    if not s:
        return None
    lat, lon = (float(x) for x in s.split(","))
    return lat, lon


def show(res):
    p = res["parsed"]
    print(f"\nHiểu câu hỏi: quận={p['districts'] or 'bất kỳ'} | ngân sách/người="
          f"{f'{p['budget_per_person']:,.0f}đ' if p['budget_per_person'] else 'không giới hạn'} | "
          f"tìm: \"{p['semantic_query']}\"" + ("" if p["llm_ok"] else "  (không dùng LLM)"))
    for a in p["assumptions"]:
        print("  giả định:", a)
    if not res["items"]:
        print("Không tìm thấy quán phù hợp. Thử nới quận/ngân sách.")
    for it in res["items"]:
        price = (f"{it['price_min'] // 1000}k-{it['price_max'] // 1000}k" if it["price_min"] else "chưa rõ giá")
        print(f"\n#{it['rank']} {it['name']}  [{it['district']}, {price}]  điểm {it['group_score']:.2f}")
        print(f"   {it['address']}")
        print(f"   -> {it['tradeoff_label']}")
        print(f"   {it['explanation']}")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Gợi ý quán hẹn hò cho cặp đôi ở TP.HCM")
    ap.add_argument("query", nargs="?", help="câu hỏi tự nhiên")
    ap.add_argument("--no-llm", action="store_true")
    ap.add_argument("--k", type=int, default=5)
    ap.add_argument("--loc-a")
    ap.add_argument("--loc-b")
    ap.add_argument("--budget", type=float)
    args = ap.parse_args()
    a = Person("A", _loc(args.loc_a), args.budget)
    b = Person("B", _loc(args.loc_b), args.budget)

    def ask(q):
        show(recommend(q, a, b, k=args.k, use_llm=not args.no_llm))

    if args.query:
        ask(args.query)
        return
    print("Nhập câu hỏi (vd: 'cafe yên tĩnh Quận 1 tầm 100k/người'), 'q' để thoát.")
    while True:
        try:
            q = input("\n> ").strip()
        except (EOFError, KeyboardInterrupt):
            break
        if q.lower() in {"q", "quit", "exit"}:
            break
        if q:
            ask(q)


if __name__ == "__main__":
    main()
