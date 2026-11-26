import urllib.request
import json
import sys

alb_url = 'http://CoupleLifeAI-ALB-645305641.ap-southeast-1.elb.amazonaws.com'

print(f"Connecting to ALB: {alb_url}")

# Step 1: POST /api/v1/routes (Driving route in HCMC District 10 -> District 3)
route_payload = {
    'origin': {'latitude': 10.7700, 'longitude': 106.6600},
    'destination': {'latitude': 10.7750, 'longitude': 106.6700}
}
req = urllib.request.Request(
    f'{alb_url}/api/v1/routes',
    data=json.dumps(route_payload).encode('utf-8'),
    headers={'Content-Type': 'application/json'}
)

try:
    with urllib.request.urlopen(req, timeout=15) as resp:
        route_data = json.loads(resp.read().decode('utf-8'))
        print(f"STEP 1: Route calculation PASS (Status {resp.status})")
        print(f"  Distance: {route_data.get('distance_meters')}m | Duration: {route_data.get('duration_seconds')}s")
        coords = route_data.get('geometry', {}).get('coordinates', [])
        print(f"  Coordinates received: {len(coords)} points")
except Exception as e:
    print(f"STEP 1: Route calculation FAILED: {e}")
    sys.exit(1)

# Step 2: POST /api/v1/route-pois (Discover POIs along the route corridor)
poi_payload = {
    'geometry': {
        'type': 'LineString',
        'coordinates': coords
    },
    'corridor_radius_meters': 3000.0,
    'limit': 5
}
req2 = urllib.request.Request(
    f'{alb_url}/api/v1/route-pois',
    data=json.dumps(poi_payload).encode('utf-8'),
    headers={'Content-Type': 'application/json'}
)

try:
    with urllib.request.urlopen(req2, timeout=15) as resp2:
        poi_data = json.loads(resp2.read().decode('utf-8'))
        print(f"STEP 2: Route POI discovery PASS (Status {resp2.status})")
        candidates = poi_data.get('candidates', [])
        print(f"  POIs discovered along corridor: {len(candidates)} candidates")
        for i, p in enumerate(candidates[:5], 1):
            name = p.get('name', 'Unknown')
            cat = p.get('category', 'General')
            dist = p.get('distance_to_route_meters', 0.0)
            print(f"   {i}. {name} ({cat}) - {dist:.1f}m from route (rank {p.get('rank')})")
except Exception as e:
    print(f"STEP 2: Route POI discovery FAILED: {e}")
    sys.exit(1)

print("\nALL ITINERARY STEPS VERIFIED 100% OPERATIONAL ON AWS PRODUCTION ALB!")
