import json
import sys
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from starlette.requests import Request

BASE_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(BASE_DIR))
sys.path.insert(0, str(BASE_DIR / "backend"))

from backend.app.api.v1 import itinerary_refinement
from backend.app.main import app
from backend.app.schemas.itinerary_refinement import ItineraryRefineRequest


def make_settings(
    *,
    environment="development",
    enabled=True,
    token="local-test-token",
    ai_service_url="http://127.0.0.1:8000/",
    configured_fields=None,
):
    fields = (
        set(configured_fields)
        if configured_fields is not None
        else {"ENV", "ENABLE_LOCAL_ITINERARY_REFINE_PROXY", "INTERNAL_TOKEN"}
    )
    return SimpleNamespace(
        ENV=environment,
        ENABLE_LOCAL_ITINERARY_REFINE_PROXY=enabled,
        INTERNAL_TOKEN=token,
        AI_SERVICE_URL=ai_service_url,
        ITINERARY_REFINE_PROXY_TIMEOUT_SECONDS=15.0,
        model_fields_set=fields,
    )


def valid_request_body():
    return {
        "user_query": "Tui muốn đi date nhẹ nhàng khoảng 3 tiếng, thích cafe",
        "origin": {"name": "A", "latitude": 10.77, "longitude": 106.70},
        "destination": {"name": "B", "latitude": 10.78, "longitude": 106.69},
        "current_stops": [],
        "candidate_pois": [],
    }


def valid_response_body():
    return {
        "status": "success",
        "message": "OK",
        "provider": "groq (openai/gpt-oss-20b)",
        "intent_analysis": {
            "vibe": ["nhẹ nhàng"],
            "pace": "relaxed",
            "max_budget_vnd": None,
            "max_duration_minutes": 180,
            "requested_categories": ["cafe"],
            "special_preferences": [],
        },
        "itinerary_assessment": {
            "summary": "Lịch trình hợp lý",
            "pace": "relaxed",
            "time_feasibility": "feasible",
            "budget_feasibility": "within_budget",
            "issues": [],
        },
        "recommendations": [
            {
                "id": "rec-1",
                "type": "general_advice",
                "reason": "Buổi date nhẹ nhàng",
                "benefit": "Trải nghiệm tốt",
                "requires_user_approval": True,
            }
        ],
    }


@pytest.fixture
def proxy_client(monkeypatch):
    monkeypatch.setattr(itinerary_refinement, "settings", make_settings())
    previous_bind_host = getattr(app.state, "itinerary_refine_proxy_bind_host", None)
    app.state.itinerary_refine_proxy_bind_host = "127.0.0.1"
    client = TestClient(
        app,
        base_url="http://127.0.0.1:8080",
        client=("127.0.0.1", 51000),
    )
    try:
        yield client
    finally:
        client.close()
        if previous_bind_host is None:
            delattr(app.state, "itinerary_refine_proxy_bind_host")
        else:
            app.state.itinerary_refine_proxy_bind_host = previous_bind_host


def install_fake_upstream(
    monkeypatch, *, status_code=200, body=None, error=None, json_error=None
):
    captured = {}

    class FakeResponse:
        def __init__(self):
            self.status_code = status_code

        def json(self):
            if json_error is not None:
                raise json_error
            return body

    class FakeAsyncClient:
        def __init__(self, *, timeout, trust_env, follow_redirects):
            captured.update(
                timeout=timeout,
                trust_env=trust_env,
                follow_redirects=follow_redirects,
            )

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc_value, traceback):
            return False

        async def post(self, url, *, json, headers):
            captured.update(url=url, json=json, headers=headers)
            if error is not None:
                raise error
            return FakeResponse()

    monkeypatch.setattr(itinerary_refinement.httpx, "AsyncClient", FakeAsyncClient)
    return captured


def test_proxy_disabled_returns_404(monkeypatch):
    monkeypatch.setattr(itinerary_refinement, "settings", make_settings(enabled=False))
    client = TestClient(app, base_url="http://127.0.0.1:8080", client=("127.0.0.1", 51000))
    resp = client.post("/api/v1/itinerary/ai/refine", json=valid_request_body())
    assert resp.status_code == 404


def test_proxy_invalid_request_returns_422(proxy_client):
    resp = proxy_client.post("/api/v1/itinerary/ai/refine", json={"invalid": "payload"})
    assert resp.status_code == 422


def test_proxy_success_passes_auth_token_and_returns_data(proxy_client, monkeypatch):
    captured = install_fake_upstream(monkeypatch, status_code=200, body=valid_response_body())

    resp = proxy_client.post("/api/v1/itinerary/ai/refine", json=valid_request_body())

    assert resp.status_code == 200
    assert captured["headers"]["X-Internal-Token"] == "local-test-token"
    assert "http://127.0.0.1:8000/api/internal/itinerary-refine" in captured["url"]
    data = resp.json()
    assert data["status"] == "success"
    assert data["provider"] == "groq (openai/gpt-oss-20b)"
    assert len(data["recommendations"]) == 1


def test_proxy_handles_upstream_timeout(proxy_client, monkeypatch):
    install_fake_upstream(monkeypatch, error=httpx.TimeoutException("timeout"))
    resp = proxy_client.post("/api/v1/itinerary/ai/refine", json=valid_request_body())
    assert resp.status_code == 504


def test_proxy_handles_upstream_connection_error(proxy_client, monkeypatch):
    install_fake_upstream(monkeypatch, error=httpx.ConnectError("connection refused"))
    resp = proxy_client.post("/api/v1/itinerary/ai/refine", json=valid_request_body())
    assert resp.status_code == 503


def test_proxy_handles_upstream_bad_gateway(proxy_client, monkeypatch):
    install_fake_upstream(monkeypatch, status_code=500, body={"detail": "internal error"})
    resp = proxy_client.post("/api/v1/itinerary/ai/refine", json=valid_request_body())
    assert resp.status_code == 502
