import urllib.request
import json
import sys

base_urls = [
    ("Local Docker", "http://localhost:3000"),
    ("AWS ALB", "http://CoupleLifeAI-ALB-645305641.ap-southeast-1.elb.amazonaws.com")
]

queries = [
    "Ngân sách dưới 500k cho 2 người",
    "Lịch trình hơi dày, giảm bớt điểm",
    "Ưu tiên lãng mạn, yên tĩnh",
    "Sắp xếp lại thứ tự tối ưu"
]

base_payload = {
    'origin': {'name': 'Điểm A (Chợ Bến Thành)', 'latitude': 10.7725, 'longitude': 106.6980},
    'destination': {'name': 'Điểm B (Landmark 81)', 'latitude': 10.7950, 'longitude': 106.7218},
    'current_stops': [
        {
            'stop_id': 'stop-1',
            'name': 'Viva Star Cafe',
            'category': 'cafe',
            'latitude': 10.7721,
            'longitude': 106.6656,
            'visit_duration_minutes': 60,
            'estimated_cost_vnd': 120000,
            'price_status': 'exact',
            'opening_hours_status': 'open',
            'order_index': 0
        },
        {
            'stop_id': 'stop-2',
            'name': 'Gogi House - Quán Nướng Hàn Quốc',
            'category': 'restaurant',
            'latitude': 10.8660,
            'longitude': 106.6405,
            'visit_duration_minutes': 90,
            'estimated_cost_vnd': 450000,
            'price_status': 'exact',
            'opening_hours_status': 'open',
            'order_index': 1
        },
        {
            'stop_id': 'stop-3',
            'name': 'Bánh Canh Cua Út Lệ',
            'category': 'restaurant',
            'latitude': 10.7740,
            'longitude': 106.6680,
            'visit_duration_minutes': 45,
            'estimated_cost_vnd': 100000,
            'price_status': 'exact',
            'opening_hours_status': 'open',
            'order_index': 2
        }
    ],
    'candidate_pois': [
        {
            'poi_id': 'cand-1',
            'name': 'Cheese Coffee - Không gian lãng mạn',
            'category': 'cafe',
            'latitude': 10.7750,
            'longitude': 106.6700,
            'rating': 4.7,
            'price_min': 45000,
            'price_max': 90000,
            'route_proximity_meters': 50.0,
            'route_progress': 0.2
        },
        {
            'poi_id': 'cand-2',
            'name': 'Nhà Hàng Bistrot De Saigon - Yên tĩnh & nến',
            'category': 'restaurant',
            'latitude': 10.7780,
            'longitude': 106.6720,
            'rating': 4.8,
            'price_min': 150000,
            'price_max': 300000,
            'route_proximity_meters': 80.0,
            'route_progress': 0.4
        }
    ]
}

print("="*60)
print("TESTING 4 ACCEPTANCE QUERIES ON LOCAL AND AWS ALB")
print("="*60)

for env_name, base_url in base_urls:
    print(f"\n>>> TARGET: {env_name} ({base_url})")
    endpoint = f"{base_url}/api/v1/itinerary/ai/refine"
    for q in queries:
        payload = dict(base_payload)
        payload['user_query'] = q
        data = json.dumps(payload).encode('utf-8')
        req = urllib.request.Request(
            endpoint,
            data=data,
            headers={'Content-Type': 'application/json', 'Accept': 'application/json'}
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                res = json.loads(resp.read().decode('utf-8'))
                status = res.get('status')
                provider = res.get('provider')
                summary = res.get('itinerary_assessment', {}).get('summary', '')[:80]
                recs = len(res.get('recommendations', []))
                print(f"  [PASS 200] Query: '{q}'")
                print(f"           Status: {status} | Provider: {provider} | Recs: {recs}")
                print(f"           Assessment: {summary}...")
        except Exception as e:
            print(f"  [FAIL] Query: '{q}' -> Error: {e}")
            sys.exit(1)

print("\nALL 4 ACCEPTANCE TESTS PASSED 100% ON BOTH LOCAL AND AWS!")
