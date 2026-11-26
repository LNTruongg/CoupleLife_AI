import requests
import json
import time
import sys

TARGETS = [
    ("Native Local", "http://127.0.0.1:8080"),
    ("Docker Local", "http://localhost:8088"),
    ("AWS ALB", "http://CoupleLifeAI-ALB-645305641.ap-southeast-1.elb.amazonaws.com")
]

QUERIES = [
    ("Case 1 (Bánh canh)", "muốn thêm món bánh canh"),
    ("Case 2 (Sushi)", "muốn ăn sushi"),
    ("Case 3 (Cafe hoàng hôn)", "muốn thêm quán cafe ngắm hoàng hôn"),
    ("Case 4 (Ngân sách < 500k)", "Ngân sách dưới 500k cho 2 người"),
    ("Case 5 (Giảm bớt điểm)", "Lịch trình hơi dày, giảm bớt điểm"),
    ("Case 6 (Lãng mạn yên tĩnh)", "Ưu tiên không gian lãng mạn, yên tĩnh"),
    ("Case 7 (Không tìm thấy - Honest)", "muốn ăn món sao hỏa"),
    ("Case 8 (Fallback 429 - Clean)", "case test fallback an toàn khi 429")
]

def test_endpoint(base_url, query):
    payload = {
        "origin": {"name": "Điểm A (Chợ Bến Thành)", "latitude": 10.7725, "longitude": 106.6980},
        "destination": {"name": "Điểm B (Landmark 81)", "latitude": 10.7950, "longitude": 106.7218},
        "current_stops": [
            {
                "stop_id": "stop-1",
                "name": "Viva Star Cafe",
                "category": "cafe",
                "latitude": 10.7721,
                "longitude": 106.6656,
                "visit_duration_minutes": 60,
                "estimated_cost_vnd": 120000,
                "price_status": "exact",
                "opening_hours_status": "open",
                "order_index": 0
            },
            {
                "stop_id": "stop-2",
                "name": "Gogi House - Quán Nướng Hàn Quốc",
                "category": "restaurant",
                "latitude": 10.8660,
                "longitude": 106.6405,
                "visit_duration_minutes": 90,
                "estimated_cost_vnd": 450000,
                "price_status": "exact",
                "opening_hours_status": "open",
                "order_index": 1
            }
        ],
        "candidate_pois": [],
        "user_query": query,
        "timeline_summary": {
            "start_time": "18:00",
            "total_visit_minutes": 150,
            "total_duration_minutes": 180,
            "available_duration_minutes": 150,
            "time_constraint_status": "exceeded_time"
        },
        "budget_summary": {
            "total_estimated_cost_vnd": 570000,
            "configured_budget_vnd": 500000,
            "budget_status": "over_budget"
        }
    }
    url = f"{base_url}/api/v1/itinerary/ai/refine"
    try:
        resp = requests.post(url, json=payload, timeout=25)
        if resp.status_code == 200:
            data = resp.json()
            return True, data
        return False, f"HTTP {resp.status_code}: {resp.text[:120]}"
    except Exception as e:
        return False, str(e)[:120]

def test_regression(base_url):
    print(f"\n--- Testing Regression on {base_url} ---")
    # 1. Routes
    r_url = f"{base_url}/api/v1/routes"
    r_payload = {
        "origin": {"latitude": 10.7725, "longitude": 106.6980},
        "destination": {"latitude": 10.7950, "longitude": 106.7218}
    }
    route_geom = None
    try:
        res = requests.post(r_url, json=r_payload, timeout=10)
        route_ok = res.status_code == 200 and "geometry" in res.json()
        if route_ok:
            route_geom = res.json()["geometry"]
        print(f"  [REGRESSION] Routes: {'PASS' if route_ok else 'FAIL'} (HTTP {res.status_code})")
    except Exception as e:
        print(f"  [REGRESSION] Routes: FAIL ({e})")
        route_ok = False

    # 2. Route POIs
    if route_geom:
        p_url = f"{base_url}/api/v1/route-pois"
        p_payload = {
            "geometry": route_geom,
            "corridor_radius_meters": 1500.0
        }
        try:
            res = requests.post(p_url, json=p_payload, timeout=10)
            cands = res.json().get("candidates") or res.json().get("items") or []
            poi_ok = res.status_code == 200 and len(cands) > 0
            poi_count = len(cands)
            print(f"  [REGRESSION] Route POIs: {'PASS' if poi_ok else 'FAIL'} ({poi_count} POIs)")
        except Exception as e:
            print(f"  [REGRESSION] Route POIs: FAIL ({e})")
            poi_ok = False
    else:
        print("  [REGRESSION] Route POIs: SKIPPED (No route geom)")
        poi_ok = False

    # 3. System Health
    t_url = f"{base_url}/api/v1/health"
    try:
        res = requests.get(t_url, timeout=5)
        sys_ok = res.status_code == 200
        print(f"  [REGRESSION] System Health: {'PASS' if sys_ok else 'FAIL'} (HTTP {res.status_code})")
    except Exception as e:
        print(f"  [REGRESSION] System Health: FAIL ({e})")
        sys_ok = False

    return route_ok and poi_ok and sys_ok

if __name__ == "__main__":
    print("=" * 80)
    print("AI ITINERARY REFINEMENT QUALITY ACCEPTANCE VERIFICATION")
    print("=" * 80)

    summary_table = []

    for name, base_url in TARGETS:
        print(f"\n==================== TARGET: {name} ({base_url}) ====================")
        target_results = []
        for case_name, query in QUERIES:
            ok, data = test_endpoint(base_url, query)
            if ok:
                provider = data.get("provider", "unknown")
                recs = data.get("recommendations", [])
                rec_desc = []
                for r in recs[:2]:
                    item_name = r.get("replacement_poi_name") or r.get("target_stop_name") or "General Advice"
                    rec_desc.append(f"{r.get('type')}: {item_name}")
                rec_str = " | ".join(rec_desc) if rec_desc else "None"
                print(f"  [PASS] {case_name}: Provider={provider} | {rec_str}")
                target_results.append((case_name, "PASS", provider, rec_str))
            else:
                print(f"  [FAIL] {case_name}: {data}")
                target_results.append((case_name, "FAIL", "N/A", str(data)))
            time.sleep(1.0) # Avoid aggressive bursting

        reg_ok = test_regression(base_url)
        summary_table.append((name, target_results, reg_ok))

    print("\n" + "=" * 80)
    print("FINAL SUMMARY REPORT")
    print("=" * 80)
    all_passed = True
    for name, results, reg_ok in summary_table:
        pass_count = sum(1 for _, status, _, _ in results if status == "PASS")
        print(f"* {name}: {pass_count}/{len(results)} cases PASS | Regression: {'PASS' if reg_ok else 'FAIL'}")
        if pass_count < len(results) or not reg_ok:
            all_passed = False

    sys.exit(0 if all_passed else 1)
