import json
import requests
import sys

BACKEND_URL = "http://127.0.0.1:8080/api/v1/itinerary/ai/refine"

# Mock current itinerary stops: 1 lẩu restaurant, 1 cafe, 1 scenic stop
CURRENT_STOPS = [
    {
        "stop_id": "stop_lau_1",
        "name": "Lẩu Thái Ship 3S",
        "category": "Lẩu",
        "latitude": 10.7712,
        "longitude": 106.6912,
        "visit_duration_minutes": 60,
        "estimated_cost_vnd": 350000,
        "price_status": "exact",
        "opening_hours_raw": "10:00 - 22:00",
        "opening_hours_status": "open",
        "order_index": 0
    },
    {
        "stop_id": "stop_cafe_2",
        "name": "The Coffee House - CMT8",
        "category": "Cafe / Cà phê",
        "latitude": 10.7745,
        "longitude": 106.6890,
        "visit_duration_minutes": 45,
        "estimated_cost_vnd": 120000,
        "price_status": "exact",
        "opening_hours_raw": "07:00 - 22:30",
        "opening_hours_status": "open",
        "order_index": 1
    },
    {
        "stop_id": "stop_scenic_3",
        "name": "Bến Bạch Đằng View Sông",
        "category": "Ngắm cảnh",
        "latitude": 10.7758,
        "longitude": 106.7061,
        "visit_duration_minutes": 45,
        "estimated_cost_vnd": 0,
        "price_status": "exact",
        "opening_hours_raw": "Mở cả ngày",
        "opening_hours_status": "open",
        "order_index": 2
    }
]

# Corridor POIs
CANDIDATE_POIS = [
    {
        "poi_id": "poi_bun_thit_nuong",
        "name": "Bún Thịt Nướng Kiều Bảo",
        "category": "Bún thịt nướng",
        "latitude": 10.7689,
        "longitude": 106.6925,
        "rating": 4.6,
        "review_count": 250,
        "price_min": 45000,
        "price_max": 75000,
        "route_proximity_meters": 120.0,
        "route_progress": 0.35,
        "opening_hours": "09:00 - 21:00"
    },
    {
        "poi_id": "poi_sushi_tokyo",
        "name": "Tokyo Deli Sushi",
        "category": "Sushi Nhật Bản",
        "latitude": 10.7725,
        "longitude": 106.6980,
        "rating": 4.5,
        "review_count": 180,
        "price_min": 150000,
        "price_max": 350000,
        "route_proximity_meters": 210.0,
        "route_progress": 0.55,
        "opening_hours": "11:00 - 22:00"
    },
    {
        "poi_id": "poi_quiet_cafe",
        "name": "Cà Phê Yên Lặng Rooftop",
        "category": "Cafe yên tĩnh",
        "latitude": 10.7738,
        "longitude": 106.6945,
        "rating": 4.7,
        "review_count": 140,
        "price_min": 50000,
        "price_max": 90000,
        "route_proximity_meters": 180.0,
        "route_progress": 0.65,
        "opening_hours": "08:00 - 22:00"
    }
]

TEST_QUERIES = [
    {
        "id": 1,
        "query": "Thêm 1 quán bún thịt nướng",
        "check_intent": lambda intent: "bún thịt nướng" in " ".join(intent.get("requested_categories", [])) or intent.get("action_type") == "add_stop",
        "check_recs": lambda recs: any(r.get("type") == "add_stop" and ("bún thịt nướng" in f"{r.get('replacement_poi_name')} {r.get('reason')}".lower()) for r in recs),
        "desc": "Thêm đúng quán bún thịt nướng dọc lộ trình"
    },
    {
        "id": 2,
        "query": "Không thích ăn lẩu, đổi món khác đi",
        "check_intent": lambda intent: "lẩu" in intent.get("excluded_foods", []),
        "check_recs": lambda recs: (
            not any("lẩu" in str(r.get("replacement_poi_name", "")).lower() for r in recs if r.get("type") in ["add_stop", "replace_stop"])
            and any(r.get("type") == "replace_stop" for r in recs)
        ),
        "desc": "Loại trừ món lẩu và đề xuất replace_stop bằng món khác"
    },
    {
        "id": 3,
        "query": "Không muốn uống cafe nữa",
        "check_intent": lambda intent: "cafe" in intent.get("excluded_categories", []),
        "check_recs": lambda recs: any(r.get("type") == "remove_stop" and "cafe" in f"{r.get('target_stop_name', '')} {r.get('reason', '')}".lower() for r in recs),
        "desc": "Loại bỏ chặng dừng cafe khỏi hành trình"
    },
    {
        "id": 4,
        "query": "Đổi quán hiện tại thành quán sushi",
        "check_intent": lambda intent: "sushi" in " ".join(intent.get("requested_categories", [])) or intent.get("action_type") == "replace_stop",
        "check_recs": lambda recs: any(r.get("type") == "replace_stop" and "sushi" in f"{r.get('replacement_poi_name', '')} {r.get('reason', '')}".lower() for r in recs),
        "desc": "Thay thế điểm dừng hiện tại bằng quán sushi"
    },
    {
        "id": 5,
        "query": "Bỏ bớt một địa điểm",
        "check_intent": lambda intent: intent.get("action_type") == "remove_stop" or intent.get("pace") == "relaxed",
        "check_recs": lambda recs: any(r.get("type") == "remove_stop" for r in recs),
        "desc": "Bỏ bớt một điểm dừng để giãn tiến độ"
    },
    {
        "id": 6,
        "query": "Giảm ngân sách xuống 500k",
        "check_intent": lambda intent: intent.get("max_budget_vnd") == 500000 or intent.get("action_type") == "adjust_budget",
        "check_recs": lambda recs: any(r.get("type") in ["replace_stop", "remove_stop", "adjust_duration"] for r in recs),
        "desc": "Điều chỉnh điểm dừng để đáp ứng ngân sách 500k"
    },
    {
        "id": 7,
        "query": "Thêm quán cafe nhưng không thích nơi đông người",
        "check_intent": lambda intent: "cafe" in intent.get("requested_categories", []) and "đông đúc" in intent.get("excluded_vibes", []),
        "check_recs": lambda recs: any(
            r.get("type") == "add_stop"
            and any(c in str(r.get("replacement_poi_name", "")).lower() for c in ["cafe", "cà phê", "coffee", "rooftop"])
            and "lẩu" not in str(r.get("replacement_poi_name", "")).lower()
            for r in recs
        ),
        "desc": "Thêm quán cafe yên tĩnh tránh nơi đông đúc"
    }
]

def run_tests():
    print("=" * 70)
    print("TEST SUITE: 7 CRITICAL ACCEPTANCE QUERIES VIA BACKEND PROXY")
    print(f"Target: {BACKEND_URL}")
    print("=" * 70)

    passed_count = 0

    for t in TEST_QUERIES:
        print(f"\n--- [TEST {t['id']}] '{t['query']}' ({t['desc']}) ---")
        payload = {
            "user_query": t["query"],
            "origin": {"name": "Chợ Bến Thành", "latitude": 10.7721, "longitude": 106.6983},
            "destination": {"name": "Landmark 81", "latitude": 10.7951, "longitude": 106.7218},
            "current_stops": CURRENT_STOPS,
            "candidate_pois": CANDIDATE_POIS,
            "route_summary": {
                "total_travel_minutes": 25,
                "total_distance_meters": 6500
            },
            "timeline_summary": {
                "start_time": "18:00",
                "total_visit_minutes": 150,
                "total_duration_minutes": 175,
                "available_duration_minutes": 180,
                "time_constraint_status": "within_time"
            },
            "budget_summary": {
                "total_estimated_cost_vnd": 470000,
                "configured_budget_vnd": 600000,
                "budget_status": "within_budget"
            },
            "trip_context": {
                "plan_date": "2026-11-26",
                "transportation_mode": "driving",
                "preferences": ["ẩm thực", "ngắm cảnh"],
                "notes": None
            }
        }

        try:
            resp = requests.post(BACKEND_URL, json=payload, timeout=25)
            if resp.status_code != 200:
                print(f"  ❌ FAILED: HTTP status {resp.status_code} -> {resp.text}")
                continue

            data = resp.json()
            intent = data.get("intent_analysis", {})
            recs = data.get("recommendations", [])
            provider = data.get("provider", "unknown")
            cand_pois = data.get("candidate_pois", [])

            print(f"  Provider: {provider}")
            print(f"  Intent Action: {intent.get('action_type')}")
            print(f"  Excluded Foods: {intent.get('excluded_foods')}")
            print(f"  Excluded Categories: {intent.get('excluded_categories')}")
            print(f"  Excluded Vibes: {intent.get('excluded_vibes')}")
            print(f"  Candidates Returned: {len(cand_pois)}")
            print(f"  Recommendations Count: {len(recs)}")

            for idx, r in enumerate(recs, 1):
                has_replacement_obj = r.get("replacement_poi") is not None
                print(f"    Rec #{idx}: [{r.get('type')}] Target={r.get('target_stop_name')} -> Repl={r.get('replacement_poi_name')} (Obj Attached: {has_replacement_obj})")
                print(f"      Reason: {r.get('reason')}")

            intent_pass = t["check_intent"](intent)
            recs_pass = t["check_recs"](recs)

            if intent_pass and recs_pass:
                print(f"  ✅ PASS: Intent & Recommendations perfectly grounded!")
                passed_count += 1
            else:
                print(f"  ❌ FAIL: intent_pass={intent_pass}, recs_pass={recs_pass}")

        except Exception as e:
            print(f"  ❌ EXCEPTION: {e}")

    print("\n" + "=" * 70)
    print(f"FINAL RESULT: {passed_count}/{len(TEST_QUERIES)} TESTS PASSED")
    print("=" * 70)

    if passed_count == len(TEST_QUERIES):
        sys.exit(0)
    else:
        sys.exit(1)

if __name__ == "__main__":
    run_tests()
