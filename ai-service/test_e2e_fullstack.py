"""Script kiểm thử và benchmark tích hợp thực tế End-to-End (E2E) giữa:
React / Client  --->  Spring Boot Gateway (:8080)  --->  FastAPI AI Service (:8000)

Thực hiện:
1. Khởi động FastAPI server (8000) và đợi warmup.
2. Khởi động Spring Boot backend (8080) và đợi health check.
3. Gửi các request kiểm thử thực tế (Valid, Empty Query, Invalid Budget, Invalid Coords).
4. Thực hiện benchmark độ trễ thực tế 10 lượt E2E từ Spring Boot tới FastAPI.
5. Dọn dẹp và tắt cả hai tiến trình an toàn.
"""
import copy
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


def run_e2e_integration():
    print("=================================================================")
    print("   KIỂM THỬ TÍCH HỢP & BENCHMARK THỰC TẾ: SPRING BOOT <-> FASTAPI ")
    print("=================================================================")

    env_fastapi = os.environ.copy()
    env_fastapi["PYTHONIOENCODING"] = "utf-8"

    # 1. Khởi động FastAPI
    print("\n[1/5] Khởi động Python FastAPI Service...")
    log_fastapi = open(os.path.join(ROOT_DIR, "ai-service", "fastapi.log"), "w", encoding="utf-8")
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

        log_spring = open(os.path.join(ROOT_DIR, "backend", "spring.log"), "w", encoding="utf-8")
        proc_spring = subprocess.Popen(
            [JAVA_EXE, "-jar", BACKEND_JAR],
            cwd=os.path.join(ROOT_DIR, "backend"),
            env=env_spring,
            stdout=log_spring,
            stderr=subprocess.STDOUT,
            text=True,
        )

        wait_for_url(f"{SPRING_BOOT_URL}/api/v1/recommendations/health", timeout_seconds=45, name="Spring Boot Backend")

        # 3. Chạy các bài kiểm thử End-to-End
        print("\n[3/5] Thực thi các bài kiểm thử End-to-End thực tế trên Spring Boot...")
        with httpx.Client(base_url=SPRING_BOOT_URL, timeout=30.0) as client:
            # Test A: Valid Request
            valid_payload = {
                "query": "ăn tối lãng mạn view đẹp ở Quận 1",
                "person_a": {
                    "name": "Bạn An",
                    "district": "Quận 1",
                    "latitude": 10.7769,
                    "longitude": 106.7009,
                    "budget_max": 450000,
                    "weights": {"couple_score": 0.4, "price_fit": 0.2, "distance_km": 0.2, "semantic_match": 0.2}
                },
                "person_b": {
                    "name": "Bạn Bình",
                    "district": "Bình Thạnh",
                    "latitude": 10.8494,
                    "longitude": 106.7537,
                    "budget_max": 350000,
                    "weights": {"couple_score": 0.3, "price_fit": 0.3, "distance_km": 0.2, "semantic_match": 0.2}
                },
                "limit": 5,
                "use_llm": False
            }

            resp_valid = client.post("/api/v1/recommendations", json=valid_payload)
            assert resp_valid.status_code == 200, f"Thất bại: {resp_valid.status_code} - {resp_valid.text}"
            data_valid = resp_valid.json()
            assert data_valid["status"] == "success"
            items = data_valid["data"]["items"]
            assert len(items) == 5, f"Số lượng items mong muốn 5, nhận được {len(items)}"
            first_item = items[0]
            print(f"  [OK] Test Valid E2E Request thành công!")
            print(f"       -> Quán top 1: '{first_item['name']}' ({first_item['district']})")
            print(f"       -> Điểm nhóm: {first_item['group_score']} | Food: {first_item['food_score']} | Date: {first_item['date_score']}")
            print(f"       -> Khía cạnh nổi bật: {first_item['highlight_aspects']}")
            print(f"       -> Lời giải thích: {first_item['explanation']}")
            print(f"       -> [Phase 1A Enriched Fields]:")
            print(f"          * GPS: lat={first_item.get('latitude')}, lng={first_item.get('longitude')}")
            print(f"          * Community Stars: {first_item.get('community_stars')}")
            print(f"          * Review Count: {first_item.get('review_count')}")
            print(f"          * Opening Hours: {first_item.get('opening_hours')}")
            print(f"          * Category: {first_item.get('category')}")

            # Kiểm tra tất cả 5 items đều có đầy đủ 6 keys của Phase 1A
            for idx, it in enumerate(items):
                for k in ["latitude", "longitude", "community_stars", "review_count", "opening_hours", "category"]:
                    assert k in it, f"Thiếu key '{k}' ở item {idx} ({it.get('name')})"

            import json
            print("\n[+] DỮ LIỆU MẪU ITEM 1 TỪ SPRING BOOT HTTP RESPONSE:")
            print(json.dumps(first_item, ensure_ascii=False, indent=2))

            # Test B: Validation Query Rỗng
            empty_payload = copy.deepcopy(valid_payload)
            empty_payload["query"] = "   "
            resp_empty = client.post("/api/v1/recommendations", json=empty_payload)
            assert resp_empty.status_code == 400
            assert resp_empty.json()["errorCode"] == "VALIDATION_FAILED"
            print("  [OK] Test Validation Empty Query chặn thành công (400 Bad Request)!")

            # Test C: Validation Ngân Sách Quá Nhỏ
            budget_payload = copy.deepcopy(valid_payload)
            budget_payload["person_a"]["budget_max"] = 500
            resp_budget = client.post("/api/v1/recommendations", json=budget_payload)
            assert resp_budget.status_code == 400
            assert resp_budget.json()["errorCode"] == "VALIDATION_FAILED"
            print("  [OK] Test Validation Invalid Budget chặn thành công (400 Bad Request)!")

            # Test D: Validation Tọa Độ Vượt Ngưỡng
            coords_payload = copy.deepcopy(valid_payload)
            coords_payload["person_a"]["latitude"] = 999.0
            resp_coords = client.post("/api/v1/recommendations", json=coords_payload)
            assert resp_coords.status_code == 400
            assert resp_coords.json()["errorCode"] == "VALIDATION_FAILED"
            print("  [OK] Test Validation Invalid Coordinates chặn thành công (400 Bad Request)!")

        # 4. Benchmark E2E Latency (Spring Boot -> FastAPI -> Engine -> Spring Boot)
        print("\n[4/5] Benchmark HTTP Latency thực tế End-to-End (10 lượt gọi qua Spring Boot)...")
        queries = [
            "ăn tối lãng mạn view đẹp ở Quận 1",
            "quán rooftop chill ngắm hoàng hôn Bình Thạnh",
            "cafe yên tĩnh để trò chuyện riêng tư Quận 3",
            "buffet nướng lẩu ấm cúng dưới 400k",
            "nhà hàng món Ý rượu vang hẹn hò Thảo Điền",
            "quán bar cocktail không gian ấm cúng nhạc nhẹ",
            "quán chay thanh tịnh sân vườn thoáng mát",
            "quán đồ nướng phong cách Hàn Quốc cho cặp đôi",
            "hẹn hò lãng mạn cuối tuần Quận 1 giá vừa túi",
            "quán tráng miệng bánh ngọt không gian xinh xắn",
        ]

        latencies = []
        with httpx.Client(base_url=SPRING_BOOT_URL, timeout=30.0) as client:
            for i, q in enumerate(queries):
                payload = copy.deepcopy(valid_payload)
                payload["query"] = q
                t0 = time.time()
                r = client.post("/api/v1/recommendations", json=payload)
                elapsed = (time.time() - t0) * 1000
                assert r.status_code == 200
                latencies.append(elapsed)
                print(f"  [Run {i+1:02d}] query='{q[:30]}...' -> {len(r.json()['data']['items'])} items in {elapsed:.2f} ms")

        p50 = np.percentile(latencies, 50)
        p90 = np.percentile(latencies, 90)
        p95 = np.percentile(latencies, 95)
        mean_l = np.mean(latencies)
        min_l = np.min(latencies)
        max_l = np.max(latencies)

        print("\n[+] KẾT QUẢ BENCHMARK END-TO-END (Client -> Spring Boot -> FastAPI):")
        print(f"    - Min: {min_l:.2f} ms | Max: {max_l:.2f} ms | Mean: {mean_l:.2f} ms")
        print(f"    - p50 (Median): {p50:.2f} ms")
        print(f"    - p90: {p90:.2f} ms")
        print(f"    - p95: {p95:.2f} ms")

        print("\n[5/5] Toàn bộ kiểm thử tích hợp thực tế hoàn thành XUẤT SẮC 100%!")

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
    run_e2e_integration()
