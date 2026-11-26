"""Benchmark HTTP API cho FastAPI AI Service.

Đo lường:
1. Độ trễ tuần tự (Sequential Latency): p50, p95, min, max trên 20 lượt truy vấn.
2. Kiểm thử tải đồng thời (Concurrency Test): 5 truy vấn song song cùng lúc qua asyncio/httpx.
3. Bộ nhớ RAM tiêu thụ (RSS) và thông lượng (throughput).
"""
import asyncio
import os
import sys
import time

# Đảm bảo in tiếng Việt trên console Windows không bị lỗi cp1252
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

import numpy as np
import psutil
import httpx

# Thêm thư mục ai-service vào path
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)

from auth import get_internal_secret
from server import app
from service import warmup_engine


TEST_QUERIES = [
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


def make_payload(query: str, limit: int = 10) -> dict:
    return {
        "query": query,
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
        "limit": limit,
        "use_llm": False
    }


async def run_concurrent_batch(client: httpx.AsyncClient, token: str, queries: list, batch_size: int = 5):
    tasks = []
    for q in queries[:batch_size]:
        tasks.append(client.post(
            "/api/internal/recommend",
            json=make_payload(q),
            headers={"X-Internal-Token": token},
            timeout=30.0,
        ))
    t0 = time.time()
    responses = await asyncio.gather(*tasks)
    total_batch_time = (time.time() - t0) * 1000
    for r in responses:
        assert r.status_code == 200, f"Lỗi response: {r.status_code} - {r.text}"
    return total_batch_time, [len(r.json()["data"]["items"]) for r in responses]


async def benchmark_api():
    print("================================================================")
    print("   BENCHMARK FASTAPI RECOMMENDATION SERVICE (PHASE 1 - BƯỚC 2)   ")
    print("================================================================")

    process = psutil.Process()
    ram_initial = process.memory_info().rss / 1024 / 1024
    print(f"[*] RAM trước khi warm-up: {ram_initial:.2f} MB")

    # 1. Warm-up
    t0 = time.time()
    warmup_engine()
    warmup_time = time.time() - t0
    ram_warmed = process.memory_info().rss / 1024 / 1024
    print(f"[*] Thời gian warm-up: {warmup_time:.2f}s | RAM sau warm-up: {ram_warmed:.2f} MB")

    transport = httpx.ASGITransport(app=app)
    token = get_internal_secret()

    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # Kiểm tra health
        health_res = await client.get("/health")
        assert health_res.status_code == 200
        print(f"[*] Health Check: {health_res.json()}")

        # 2. Sequential Benchmark (20 lượt)
        print("\n--- 1. Kiểm thử Tuần tự (Sequential Latency - 20 runs) ---")
        latencies = []
        for i in range(20):
            q = TEST_QUERIES[i % len(TEST_QUERIES)]
            t_req = time.time()
            resp = await client.post(
                "/api/internal/recommend",
                json=make_payload(q),
                headers={"X-Internal-Token": token},
                timeout=30.0,
            )
            elapsed = (time.time() - t_req) * 1000
            assert resp.status_code == 200
            latencies.append(elapsed)
            items_count = len(resp.json()["data"]["items"])
            print(f"  [Run {i+1:02d}] query='{q[:30]}...' -> {items_count} items in {elapsed:.2f} ms")

        p50 = np.percentile(latencies, 50)
        p90 = np.percentile(latencies, 90)
        p95 = np.percentile(latencies, 95)
        p99 = np.percentile(latencies, 99)
        mean_lat = np.mean(latencies)
        min_lat = np.min(latencies)
        max_lat = np.max(latencies)

        print("\n[+] KẾT QUẢ ĐỘ TRỄ TUẦN TỰ:")
        print(f"    - Min: {min_lat:.2f} ms | Max: {max_lat:.2f} ms | Mean: {mean_lat:.2f} ms")
        print(f"    - p50 (Median): {p50:.2f} ms")
        print(f"    - p90: {p90:.2f} ms")
        print(f"    - p95: {p95:.2f} ms")
        print(f"    - p99: {p99:.2f} ms")

        # 3. Concurrency Benchmark (5 requests song song)
        print("\n--- 2. Kiểm thử Tải Đồng Thời (Concurrency Test - 5 concurrent requests) ---")
        concurrency_runs = []
        for batch_i in range(3):
            batch_time, item_counts = await run_concurrent_batch(client, token, TEST_QUERIES, batch_size=5)
            concurrency_runs.append(batch_time)
            print(f"  [Batch {batch_i+1}] 5 requests hoàn thành trong: {batch_time:.2f} ms (trung bình {batch_time/5:.2f} ms/req)")

        mean_batch = np.mean(concurrency_runs)
        print(f"\n[+] KẾT QUẢ ĐỒNG THỜI (5 requests song song):")
        print(f"    - Tổng thời gian hoàn tất 5 requests: {mean_batch:.2f} ms")
        print(f"    - Throughput tương đương: {5 / (mean_batch / 1000):.2f} req/s")

        ram_final = process.memory_info().rss / 1024 / 1024
        print(f"\n[*] RAM đỉnh điểm (Peak RSS): {ram_final:.2f} MB (~{ram_final/1024:.2f} GB)")
        print("================================================================")


if __name__ == "__main__":
    asyncio.run(benchmark_api())
