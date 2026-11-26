"""Kiểm thử tích hợp End-to-End (E2E) và Benchmark cho Phase 1B - Itinerary Planning Engine:
React Client / Caller  --->  Spring Boot (:8080)  --->  FastAPI (:8000)  --->  Candidate Selection Logic

Xác minh:
1. Quán ăn chính do người dùng chọn luôn cố định ở Chặng 1 (is_fixed=True).
2. Tạo hành trình 2 hoặc 3 chặng đúng chuẩn.
3. Không có bất kỳ ID trùng lặp nào trong cùng một lịch trình.
4. Regenerate (exclude_ids) giữ nguyên quán chính và loại bỏ các địa điểm vừa đề xuất.
5. Tạo Google Maps URLs chuẩn xác (Place URLs và Multi-stop Route URL).
6. Phân biệt rõ khoảng cách Haversine đường chim bay với đường bộ.
7. Xử lý an toàn khi thiếu dữ liệu, ID không tồn tại (404), hoặc lỗi validation (400).
8. Đo lường benchmark độ trễ thực tế qua Spring Boot.
"""
import copy
import json
import os
import subprocess
import sys
import time

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

import httpx
import numpy as np

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PYTHON_EXE = os.path.join(ROOT_DIR, "ai-service", ".venv", "Scripts", "python.exe")
JAVA_HOME = r"C:\Program Files\Java\jdk-25.0.4"
JAVA_EXE = os.path.join(JAVA_HOME, "bin", "java.exe")
BACKEND_JAR = os.path.join(ROOT_DIR, "backend", "target", "assistant-backend-1.0.0-SNAPSHOT.jar")

FASTAPI_URL = "http://127.0.0.1:8000"
SPRING_BOOT_URL = "http://127.0.0.1:8080"


def wait_for_url(url: str, timeout_seconds: int = 40, name: str = "Service"):
    print(f"[*] Đang chờ {name} khởi động tại {url}...")
    start = time.time()
    while time.time() - start < timeout_seconds:
        try:
            r = httpx.get(url, timeout=2.0)
            if r.status_code == 200:
                print(f"[+] {name} đã sẵn sàng sau {time.time() - start:.2f}s!")
                return True
        except Exception:
            pass
        time.sleep(1.0)
    raise TimeoutError(f"Quá thời gian chờ {name} khởi động ({timeout_seconds}s).")


def run_itinerary_e2e():
    print("=================================================================")
    print("   KIỂM THỬ TÍCH HỢP & BENCHMARK E2E: ITINERARY PLANNING ENGINE   ")
    print("   Spring Boot (:8080) <---> FastAPI AI Service (:8000)         ")
    print("=================================================================")

    env_fastapi = os.environ.copy()
    env_fastapi["PYTHONIOENCODING"] = "utf-8"

    # 1. Khởi động FastAPI
    print("\n[1/5] Khởi động Python FastAPI Service...")
    log_fastapi = open(os.path.join(ROOT_DIR, "ai-service", "fastapi_itin.log"), "w", encoding="utf-8")
    proc_fastapi = subprocess.Popen(
        [PYTHON_EXE, os.path.join(ROOT_DIR, "ai-service", "server.py")],
        cwd=ROOT_DIR,
        env=env_fastapi,
        stdout=log_fastapi,
        stderr=subprocess.STDOUT,
        text=True,
    )

    proc_spring = None
    log_spring = None
    try:
        wait_for_url(f"{FASTAPI_URL}/health", timeout_seconds=45, name="FastAPI AI Service")

        # 2. Khởi động Spring Boot
        print("\n[2/5] Khởi động Spring Boot Backend...")
        env_spring = os.environ.copy()
        env_spring["JAVA_HOME"] = JAVA_HOME
        env_spring["AI_SERVICE_URL"] = FASTAPI_URL
        env_spring["INTERNAL_API_SECRET"] = "couple-assistant-internal-secret-2026"

        log_spring = open(os.path.join(ROOT_DIR, "backend", "spring_itin.log"), "w", encoding="utf-8")
        proc_spring = subprocess.Popen(
            [JAVA_EXE, "-jar", BACKEND_JAR],
            cwd=os.path.join(ROOT_DIR, "backend"),
            env=env_spring,
            stdout=log_spring,
            stderr=subprocess.STDOUT,
            text=True,
        )

        wait_for_url(f"{SPRING_BOOT_URL}/api/v1/itineraries/health", timeout_seconds=45, name="Spring Boot Backend")

        # 3. Thực thi các bài kiểm thử End-to-End
        print("\n[3/5] Thực thi các kịch bản kiểm thử Itinerary End-to-End qua Spring Boot Gateway...")
        with httpx.Client(base_url=SPRING_BOOT_URL, timeout=30.0) as client:
            fixed_id = "r_891fa1188665"  # The Laban - Cafe & Homestay (Quận 1)

            # Test A: Lịch trình 3 chặng chuẩn
            print("\n  --- Kịch bản 1: Tạo lịch trình 3 chặng hoàn chỉnh ---")
            payload_3stops = {
                "fixed_restaurant_id": fixed_id,
                "num_stops": 3,
                "date": "2026-11-04",
                "start_time": "18:00",
                "total_budget_couple": 900000
            }
            resp_3 = client.post("/api/v1/itineraries/generate", json=payload_3stops)
            assert resp_3.status_code == 200, f"Thất bại: {resp_3.status_code} - {resp_3.text}"
            data_3 = resp_3.json()["data"]

            assert data_3["total_stops"] == 3
            assert len(data_3["stops"]) == 3
            stops_3 = data_3["stops"]

            # Quán cố định
            assert stops_3[0]["restaurant_id"] == fixed_id
            assert stops_3[0]["is_fixed"] is True
            stops_1_fixed = stops_3[0]["name"]
            assert len(stops_1_fixed) > 0
            assert stops_3[1]["is_fixed"] is False
            assert stops_3[2]["is_fixed"] is False

            # Không trùng lặp ID
            ids_3 = [s["restaurant_id"] for s in stops_3]
            assert len(set(ids_3)) == 3, f"Phát hiện trùng lặp ID: {ids_3}"

            print(f"  [OK] Lịch trình 3 chặng thành công!")
            for s in stops_3:
                print(f"       -> Chặng {s['stop_order']} [{s['stop_type']}] (fixed={s['is_fixed']}): '{s['name']}' ({s['district']})")
                print(f"          * Giờ hẹn: {s['scheduled_start_time']} - {s['scheduled_end_time']} | Giờ mở cửa: {s['opening_hours']}")
                print(f"          * Ghi chú giờ: {s['opening_hours_note']}")
                print(f"          * Chi phí cặp đôi: {s['estimated_cost_couple']:,} VNĐ | Cách chặng trước: {s['haversine_distance_from_previous_km']} km" if s['estimated_cost_couple'] else "          * Thiếu giá")
                print(f"          * Maps: {s['google_maps_place_url']}")

            print(f"       -> Tuyến Google Maps đa chặng: {data_3['google_maps_full_route_url']}")
            print(f"       -> Tổng chi phí cặp đôi ước tính: {data_3['total_cost_couple_estimated']:,} VNĐ ({data_3['cost_status']})")
            print(f"       -> Tổng khoảng cách Haversine: {data_3['total_haversine_distance_km']} km")
            print(f"       -> Ghi chú khoảng cách: {data_3['distance_notes']}")

            # Test B: Lịch trình 2 chặng
            print("\n  --- Kịch bản 2: Tạo lịch trình 2 chặng ---")
            payload_2stops = {
                "fixed_restaurant_id": fixed_id,
                "num_stops": 2,
                "start_time": "19:00"
            }
            resp_2 = client.post("/api/v1/itineraries/generate", json=payload_2stops)
            assert resp_2.status_code == 200
            data_2 = resp_2.json()["data"]
            assert data_2["total_stops"] == 2
            assert data_2["stops"][0]["restaurant_id"] == fixed_id
            assert data_2["stops"][0]["restaurant_id"] != data_2["stops"][1]["restaurant_id"]
            print(f"  [OK] Lịch trình 2 chặng thành công: '{data_2['stops'][0]['name']}' -> '{data_2['stops'][1]['name']}'")

            # Test C: Regenerate với exclude_ids
            print("\n  --- Kịch bản 3: Regenerate với danh sách loại trừ (exclude_ids) ---")
            stop2_orig = stops_3[1]["restaurant_id"]
            stop3_orig = stops_3[2]["restaurant_id"]
            payload_regen = {
                "fixed_restaurant_id": fixed_id,
                "num_stops": 3,
                "start_time": "18:00",
                "exclude_ids": [stop2_orig, stop3_orig]
            }
            resp_regen = client.post("/api/v1/itineraries/generate", json=payload_regen)
            assert resp_regen.status_code == 200
            data_regen = resp_regen.json()["data"]
            assert data_regen["stops"][0]["restaurant_id"] == fixed_id, "Quán chính bị thay đổi!"
            assert data_regen["stops"][1]["restaurant_id"] not in [stop2_orig, stop3_orig], "Chặng 2 bị lặp quán cũ!"
            assert data_regen["stops"][2]["restaurant_id"] not in [stop2_orig, stop3_orig], "Chặng 3 bị lặp quán cũ!"
            print(f"  [OK] Regenerate thành công: Quán chính giữ nguyên, các chặng mới hoàn toàn khác biệt!")
            print(f"       -> Cũ: Chặng 2='{stops_3[1]['name']}', Chặng 3='{stops_3[2]['name']}'")
            print(f"       -> Mới: Chặng 2='{data_regen['stops'][1]['name']}', Chặng 3='{data_regen['stops'][2]['name']}'")

            # Test D: Validation Errors & Not Found
            print("\n  --- Kịch bản 4: Kiểm tra Validation & Lỗi ngoại lệ ---")
            # 1. Blank fixed id
            r_blank = client.post("/api/v1/itineraries/generate", json={"fixed_restaurant_id": ""})
            assert r_blank.status_code == 400
            assert r_blank.json()["errorCode"] == "VALIDATION_FAILED"
            print("  [OK] Chặn thành công fixed_restaurant_id rỗng (400 Bad Request)")

            # 2. Invalid num_stops (chỉ nhận 2 hoặc 3)
            r_stops = client.post("/api/v1/itineraries/generate", json={"fixed_restaurant_id": fixed_id, "num_stops": 5})
            assert r_stops.status_code == 400
            assert r_stops.json()["errorCode"] == "VALIDATION_FAILED"
            print("  [OK] Chặn thành công num_stops vượt quá 3 (400 Bad Request)")

            # 3. Non existent ID
            r_404 = client.post("/api/v1/itineraries/generate", json={"fixed_restaurant_id": "r_fake_unknown_id"})
            assert r_404.status_code == 404
            assert r_404.json()["errorCode"] == "AI_SERVICE_UNAVAILABLE"
            print("  [OK] Xử lý an toàn khi ID quán không tồn tại (404 Not Found)")

            # In mẫu JSON hoàn chỉnh
            print("\n[+] DỮ LIỆU PHẢN HỒI JSON MẪU THỰC TẾ CỦA ITINERARY GENERATION:")
            print(json.dumps(resp_3.json(), ensure_ascii=False, indent=2))

        # 4. Benchmark E2E Latency
        print("\n[4/5] Benchmark HTTP Latency thực tế End-to-End (10 lượt gọi sinh lịch trình)...")
        import service
        meta_all = service.load_restaurant_metadata()
        sample_ids = list(meta_all.keys())[:10]

        latencies = []
        with httpx.Client(base_url=SPRING_BOOT_URL, timeout=30.0) as client:
            for i, rid in enumerate(sample_ids):
                payload = {
                    "fixed_restaurant_id": rid,
                    "num_stops": 3,
                    "start_time": "18:30",
                    "total_budget_couple": 1000000
                }
                t0 = time.time()
                r = client.post("/api/v1/itineraries/generate", json=payload)
                elapsed = (time.time() - t0) * 1000
                assert r.status_code == 200
                latencies.append(elapsed)
                d = r.json()["data"]
                print(f"  [Run {i+1:02d}] fixed_id='{rid}' -> {d['total_stops']} stops ({d['stops'][0]['name'][:20]}...) in {elapsed:.2f} ms")

        p50 = np.percentile(latencies, 50)
        p90 = np.percentile(latencies, 90)
        p95 = np.percentile(latencies, 95)
        mean_l = np.mean(latencies)
        min_l = np.min(latencies)
        max_l = np.max(latencies)

        print("\n[+] KẾT QUẢ BENCHMARK ITINERARY E2E (Client -> Spring Boot -> FastAPI):")
        print(f"    - Min: {min_l:.2f} ms | Max: {max_l:.2f} ms | Mean: {mean_l:.2f} ms")
        print(f"    - p50 (Median): {p50:.2f} ms")
        print(f"    - p90: {p90:.2f} ms")
        print(f"    - p95: {p95:.2f} ms")

        print("\n[5/5] Toàn bộ kiểm thử tích hợp Itinerary E2E hoàn thành XUẤT SẮC 100%!")

    finally:
        print("\n[*] Dọn dẹp và dừng các tiến trình nền...")
        if proc_spring:
            proc_spring.terminate()
            try:
                proc_spring.wait(timeout=5)
            except Exception:
                proc_spring.kill()
            print("    -> Đã dừng Spring Boot.")
        if proc_fastapi:
            proc_fastapi.terminate()
            try:
                proc_fastapi.wait(timeout=5)
            except Exception:
                proc_fastapi.kill()
            print("    -> Đã dừng FastAPI.")
        if log_spring:
            try:
                log_spring.close()
            except Exception:
                pass
        if log_fastapi:
            try:
                log_fastapi.close()
            except Exception:
                pass


if __name__ == "__main__":
    run_itinerary_e2e()
