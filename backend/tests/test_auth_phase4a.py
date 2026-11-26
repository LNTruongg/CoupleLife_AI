"""Comprehensive Test Suite for Phase 4A: Database & Authentication Foundation.
Validates all 9 mandatory requirements:
1. Registration success
2. Duplicate email rejection
3. Correct vs incorrect password login
4. Access token validity and expiration handling
5. Refresh token rotation and replay revocation
6. Multi-device independent login sessions
7. Single-device logout isolation (does not affect other devices)
8. Unauthenticated access rejection
9. Existing database preservation (places table intact)
"""
import pytest
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.app.main import app
from backend.app.core.config import settings
from backend.app.core.database import Base, get_db
from backend.app.core.security import create_access_token
from backend.app.models.place import Place
from backend.app.models.user import User, UserSession

client = TestClient(app)


def test_01_register_success():
    """Requirement 1: Đăng ký thành công."""
    email = f"test_reg_{datetime.now().timestamp()}@example.com"
    payload = {
        "email": email,
        "password": "SecurePassword123!",
        "fullName": "Nguyễn Văn Đăng Ký"
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201, response.text
    data = response.json()
    assert data["status"] == "success"
    assert "data" in data
    auth_data = data["data"]
    assert "accessToken" in auth_data
    assert auth_data["tokenType"] == "Bearer"
    assert auth_data["expiresIn"] <= 900  # 15 minutes max
    assert auth_data["user"]["email"] == email
    assert auth_data["user"]["fullName"] == "Nguyễn Văn Đăng Ký"

    # Verify HttpOnly cookie
    assert "refreshToken" in response.cookies
    cookie = response.cookies["refreshToken"]
    assert len(cookie) > 20


def test_02_register_duplicate_email():
    """Requirement 2: Email trùng."""
    email = f"dup_{datetime.now().timestamp()}@example.com"
    payload = {
        "email": email,
        "password": "Password123456",
        "fullName": "User One"
    }
    res1 = client.post("/api/v1/auth/register", json=payload)
    assert res1.status_code == 201

    # Second registration with identical email
    res2 = client.post("/api/v1/auth/register", json=payload)
    assert res2.status_code == 409
    assert "đã được sử dụng" in res2.json().get("detail", "")


def test_03_login_correct_and_wrong_password():
    """Requirement 3: Đăng nhập đúng/sai mật khẩu."""
    email = f"login_test_{datetime.now().timestamp()}@example.com"
    password = "CorrectPassword123"

    # Register first
    client.post("/api/v1/auth/register", json={
        "email": email,
        "password": password,
        "fullName": "Login Tester"
    })

    # Case A: Wrong password
    wrong_res = client.post("/api/v1/auth/login", json={
        "email": email,
        "password": "WrongPassword999"
    })
    assert wrong_res.status_code == 401
    assert "không chính xác" in wrong_res.json().get("detail", "")

    # Case B: Correct password
    correct_res = client.post("/api/v1/auth/login", json={
        "email": email,
        "password": password
    })
    assert correct_res.status_code == 200
    body = correct_res.json()
    assert body["status"] == "success"
    assert "accessToken" in body["data"]
    assert "refreshToken" in correct_res.cookies


def test_04_access_token_valid_and_expired():
    """Requirement 4: Access Token hợp lệ/hết hạn."""
    email = f"token_test_{datetime.now().timestamp()}@example.com"
    reg = client.post("/api/v1/auth/register", json={
        "email": email,
        "password": "ValidPassword123",
        "fullName": "Token User"
    })
    valid_token = reg.json()["data"]["accessToken"]
    user_id = reg.json()["data"]["user"]["id"]

    # Case A: Valid token -> Success
    res_valid = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {valid_token}"})
    assert res_valid.status_code == 200
    user_info = res_valid.json()["data"]
    assert user_info["email"] == email
    assert user_info["id"] == user_id

    # Case B: Expired token -> 401
    expired_token, _ = create_access_token(
        {"sub": user_id, "email": email, "role": "user"},
        expires_delta=timedelta(seconds=-10)  # Expired in past
    )
    res_expired = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert res_expired.status_code == 401
    assert "hết hạn" in res_expired.json().get("detail", "")

    # Case C: Malformed token -> 401
    res_malformed = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer not_a_valid_jwt"})
    assert res_malformed.status_code == 401


def test_05_refresh_token_rotation_and_revocation():
    """Requirement 5: Refresh Token rotation và thu hồi."""
    email = f"rotate_{datetime.now().timestamp()}@example.com"
    login_res = client.post("/api/v1/auth/register", json={
        "email": email,
        "password": "RotatePassword123",
        "fullName": "Rotation User"
    })
    refresh_token_v1 = login_res.cookies.get("refreshToken")
    assert refresh_token_v1 is not None

    # Step 1: Perform first refresh with v1
    refresh_res1 = client.post("/api/v1/auth/refresh", cookies={"refreshToken": refresh_token_v1})
    assert refresh_res1.status_code == 200
    refresh_token_v2 = refresh_res1.cookies.get("refreshToken")
    assert refresh_token_v2 is not None
    assert refresh_token_v2 != refresh_token_v1  # Rotated!

    # Step 2: Replay defense - Try to use old refresh_token_v1 again
    replay_res = client.post("/api/v1/auth/refresh", cookies={"refreshToken": refresh_token_v1})
    assert replay_res.status_code == 401
    assert "thu hồi" in replay_res.json().get("detail", "") or "hết hạn" in replay_res.json().get("detail", "")

    # Step 3: New token v2 works
    refresh_res2 = client.post("/api/v1/auth/refresh", cookies={"refreshToken": refresh_token_v2})
    assert refresh_res2.status_code == 200


def test_06_multi_device_login():
    """Requirement 6: Đăng nhập nhiều thiết bị (Multi-device Login)."""
    email = f"multidevice_{datetime.now().timestamp()}@example.com"
    pwd = "MultiDevicePassword123"

    client.post("/api/v1/auth/register", json={
        "email": email,
        "password": pwd,
        "fullName": "Multi Device User"
    })

    # Device 1 Login (Desktop Chrome)
    dev1_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": pwd},
        headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0"}
    )
    assert dev1_res.status_code == 200
    dev1_refresh = dev1_res.cookies.get("refreshToken")

    # Device 2 Login (iPhone Safari)
    dev2_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": pwd},
        headers={"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1"}
    )
    assert dev2_res.status_code == 200
    dev2_refresh = dev2_res.cookies.get("refreshToken")

    # Tokens must be different distinct sessions
    assert dev1_refresh != dev2_refresh

    # Both devices can refresh independently
    res1 = client.post("/api/v1/auth/refresh", cookies={"refreshToken": dev1_refresh})
    assert res1.status_code == 200

    res2 = client.post("/api/v1/auth/refresh", cookies={"refreshToken": dev2_refresh})
    assert res2.status_code == 200


def test_07_logout_single_device_preserves_other_devices():
    """Requirement 7: Logout một thiết bị không ảnh hưởng thiết bị khác."""
    email = f"logout_iso_{datetime.now().timestamp()}@example.com"
    pwd = "LogoutIsoPassword123"

    client.post("/api/v1/auth/register", json={
        "email": email,
        "password": pwd,
        "fullName": "Logout Isolation User"
    })

    # Login Device A
    res_a = client.post("/api/v1/auth/login", json={"email": email, "password": pwd})
    token_a = res_a.cookies.get("refreshToken")
    access_a = res_a.json()["data"]["accessToken"]

    # Login Device B
    res_b = client.post("/api/v1/auth/login", json={"email": email, "password": pwd})
    token_b = res_b.cookies.get("refreshToken")
    access_b = res_b.json()["data"]["accessToken"]

    # Logout Device A only
    logout_a = client.post(
        "/api/v1/auth/logout",
        cookies={"refreshToken": token_a},
        headers={"Authorization": f"Bearer {access_a}"}
    )
    assert logout_a.status_code == 200

    # Device A cannot refresh anymore
    refresh_a_fail = client.post("/api/v1/auth/refresh", cookies={"refreshToken": token_a})
    assert refresh_a_fail.status_code == 401

    # Device B is STILL LOGGED IN and can refresh successfully
    refresh_b_ok = client.post("/api/v1/auth/refresh", cookies={"refreshToken": token_b})
    assert refresh_b_ok.status_code == 200

    # Test Logout All with Device B
    access_b_new = refresh_b_ok.json()["data"]["accessToken"]
    logout_all_res = client.post("/api/v1/auth/logout-all", headers={"Authorization": f"Bearer {access_b_new}"})
    assert logout_all_res.status_code == 200

    # Now Device B is also revoked
    new_token_b = refresh_b_ok.cookies.get("refreshToken")
    assert client.post("/api/v1/auth/refresh", cookies={"refreshToken": new_token_b}).status_code == 401


def test_08_unauthenticated_api_access():
    """Requirement 8: Truy cập API khi chưa xác thực."""
    # Direct access without token
    res = client.get("/api/v1/auth/me")
    assert res.status_code == 401
    assert "Yêu cầu xác thực" in res.json().get("detail", "")

    # Access with empty bearer
    res_empty = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer "})
    assert res_empty.status_code == 401


def test_09_database_and_places_preservation():
    """Requirement 9: Migration không làm mất dữ liệu hiện có (3072 places)."""
    db = next(get_db())
    try:
        # Check test session places count
        places_count = db.query(Place).count()
        assert places_count > 0, f"Expected places in active session, got {places_count}"

        # Check users table queryable
        users_count = db.query(User).count()
        assert users_count >= 1, "Users table should have records from preceding tests"

        # Check user_sessions table queryable
        sessions_count = db.query(UserSession).count()
        assert sessions_count >= 1, "User sessions table should have records"
    finally:
        db.close()

    # Also directly verify the physical SQLite file at couple-assistant-main/data/couplelife.db
    import sqlite3
    from pathlib import Path
    real_db_path = Path(__file__).resolve().parents[2] / "data" / "couplelife.db"
    if real_db_path.exists():
        conn = sqlite3.connect(str(real_db_path))
        cur = conn.cursor()
        real_count = cur.execute("SELECT COUNT(*) FROM places").fetchone()[0]
        conn.close()
        assert real_count == 3072, f"Expected 3072 places in real couplelife.db, got {real_count}"
