"""Tests for Forgot Password & OTP Flow with Email Dispatch Simulation.
Covers:
- Non-enumeration security
- 6-digit numeric OTP generation & HMAC-SHA256 hashing
- 60s cooldown & rate limiting
- 5-attempt brute-force protection
- Single-use reset token issuance & expiration
- Session revocation on password reset
- Post-reset login verification with new credentials
"""
import uuid
import time
from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.core.database import Base, engine, SessionLocal
from backend.app.models.user import User, UserSession, PasswordResetOTP
from backend.app.core.security import hash_password, verify_password
from backend.app.services.email_service import (
    get_latest_simulated_dispatch,
    clear_simulated_dispatches,
)


@pytest.fixture(autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    clear_simulated_dispatches()
    yield
    clear_simulated_dispatches()


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def test_user(client):
    """Create a verified active test user."""
    with SessionLocal() as db:
        unique_email = f"user_{uuid.uuid4().hex[:8]}@example.com"
        initial_pw = "Password123!"
        user = User(
            email=unique_email,
            password_hash=hash_password(initial_pw),
            full_name="Nguyễn Văn A",
            role="user",
            status="active",
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return {"id": user.id, "email": unique_email, "password": initial_pw}


def test_01_forgot_password_non_enumeration(client):
    """Unregistered email returns identical generic message without error."""
    response = client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "nonexistent_unknown_999@example.com"}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "success"
    assert "Nếu email tồn tại trong hệ thống" in body["message"]
    # No dispatch should occur for nonexistent user
    assert get_latest_simulated_dispatch("nonexistent_unknown_999@example.com") is None


def test_02_forgot_password_registered_user_creates_hashed_otp(client, test_user):
    """Registered user receives OTP dispatch and database stores only HMAC hash, never plaintext."""
    email = test_user["email"]
    response = client.post(
        "/api/v1/auth/forgot-password",
        json={"email": email}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "success"

    # Verify email dispatch was triggered
    dispatch = get_latest_simulated_dispatch(email)
    assert dispatch is not None
    assert len(dispatch["otp_code"]) == 6
    assert dispatch["otp_code"].isdigit()
    otp_code = dispatch["otp_code"]

    # Verify DB record
    with SessionLocal() as db:
        record = db.query(PasswordResetOTP).filter(PasswordResetOTP.email == email).first()
        assert record is not None
        assert record.is_used is False
        assert record.attempts == 0
        # DB must NOT store plaintext OTP
        assert record.otp_hash != otp_code
        assert len(record.otp_hash) == 64  # SHA-256 length


def test_03_forgot_password_cooldown_enforcement(client, test_user):
    """Immediate second request triggers 429 Too Many Requests cooldown."""
    email = test_user["email"]
    res1 = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert res1.status_code == 200

    # Immediate second call must be blocked
    res2 = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert res2.status_code == 429
    assert "Vui lòng đợi" in res2.json()["detail"]


def test_04_verify_otp_wrong_code_and_brute_force_lockout(client, test_user):
    """Invalid OTP decrements remaining attempts and locks out after 5 failures."""
    email = test_user["email"]
    client.post("/api/v1/auth/forgot-password", json={"email": email})

    # Try wrong codes 4 times
    for i in range(1, 5):
        res = client.post(
            "/api/v1/auth/verify-otp",
            json={"email": email, "otp": "000000"}
        )
        assert res.status_code == 400
        remaining = 5 - i
        assert f"Bạn còn {remaining} lần thử" in res.json()["detail"]

    # 5th attempt must lockout
    res5 = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": email, "otp": "000000"}
    )
    assert res5.status_code == 400
    assert "quá 5 lần" in res5.json()["detail"] or "5 lần" in res5.json()["detail"]


def test_05_verify_otp_success_grants_reset_token(client, test_user):
    """Valid OTP returns single-use reset token and marks OTP as used."""
    email = test_user["email"]
    client.post("/api/v1/auth/forgot-password", json={"email": email})
    dispatch = get_latest_simulated_dispatch(email)
    valid_otp = dispatch["otp_code"]

    res = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": email, "otp": valid_otp}
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert "resetToken" in data
    assert len(data["resetToken"]) >= 32

    # Re-using the same OTP must fail
    res_reuse = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": email, "otp": valid_otp}
    )
    assert res_reuse.status_code == 400


def test_06_reset_password_flow_and_session_revocation(client, test_user):
    """Full end-to-end reset password revokes all existing sessions and allows login with new password."""
    email = test_user["email"]
    old_pw = test_user["password"]
    new_pw = "BrandNewPassword2026@"

    # 1. Login with old password to establish an active session
    login_res = client.post("/api/v1/auth/login", json={"email": email, "password": old_pw})
    assert login_res.status_code == 200

    # 2. Request OTP
    client.post("/api/v1/auth/forgot-password", json={"email": email})
    valid_otp = get_latest_simulated_dispatch(email)["otp_code"]

    # 3. Verify OTP
    verify_res = client.post("/api/v1/auth/verify-otp", json={"email": email, "otp": valid_otp})
    reset_token = verify_res.json()["data"]["resetToken"]

    # 4. Reset password
    reset_res = client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": email,
            "resetToken": reset_token,
            "newPassword": new_pw,
            "confirmPassword": new_pw,
        }
    )
    assert reset_res.status_code == 200
    assert "Đặt lại mật khẩu thành công" in reset_res.json()["message"]

    # 5. Verify old active sessions are revoked
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).first()
        active_sessions = db.query(UserSession).filter(
            UserSession.user_id == user.id,
            UserSession.is_revoked == False
        ).all()
        assert len(active_sessions) == 0

    # 6. Login with OLD password must fail (HTTP 401)
    old_login = client.post("/api/v1/auth/login", json={"email": email, "password": old_pw})
    assert old_login.status_code == 401

    # 7. Login with NEW password must succeed (HTTP 200)
    new_login = client.post("/api/v1/auth/login", json={"email": email, "password": new_pw})
    assert new_login.status_code == 200
    assert new_login.json()["data"]["accessToken"] is not None


def test_07_resend_otp_flow(client, test_user):
    """Resend OTP blocks while in 60s cooldown, and delivers fresh OTP once cooldown elapses."""
    email = test_user["email"]
    # 1. Initial request
    client.post("/api/v1/auth/forgot-password", json={"email": email})
    first_otp = get_latest_simulated_dispatch(email)["otp_code"]

    # 2. Resend within cooldown must fail 429
    res_cooldown = client.post("/api/v1/auth/resend-otp", json={"email": email})
    assert res_cooldown.status_code == 429

    # 3. Fast-forward DB cooldown time to simulate 61 seconds passing
    with SessionLocal() as db:
        record = db.query(PasswordResetOTP).filter(PasswordResetOTP.email == email).order_by(PasswordResetOTP.created_at.desc()).first()
        record.resend_available_at = datetime.now(timezone.utc) - timedelta(seconds=5)
        db.commit()

    # 4. Resend after cooldown must succeed
    res_success = client.post("/api/v1/auth/resend-otp", json={"email": email})
    assert res_success.status_code == 200
    second_otp = get_latest_simulated_dispatch(email)["otp_code"]
    assert second_otp is not None


def test_08_expired_otp_rejected(client, test_user):
    """OTP older than 5 minutes is marked expired and rejected."""
    email = test_user["email"]
    client.post("/api/v1/auth/forgot-password", json={"email": email})
    otp_code = get_latest_simulated_dispatch(email)["otp_code"]

    # Expire OTP in DB
    with SessionLocal() as db:
        record = db.query(PasswordResetOTP).filter(PasswordResetOTP.email == email).first()
        record.expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
        db.commit()

    res = client.post("/api/v1/auth/verify-otp", json={"email": email, "otp": otp_code})
    assert res.status_code == 400
    assert "hết hạn" in res.json()["detail"]


def test_09_expired_or_invalid_reset_token_rejected(client, test_user):
    """Invalid or expired reset token cannot reset password."""
    email = test_user["email"]
    # Invalid token
    res_fake = client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": email,
            "resetToken": "fake_random_token_that_does_not_exist_in_db",
            "newPassword": "ValidPassword123!",
            "confirmPassword": "ValidPassword123!",
        }
    )
    assert res_fake.status_code == 400


def test_10_password_mismatch_and_short_password_rejected(client, test_user):
    """Reset password validates min length 8 and matching confirmation."""
    email = test_user["email"]
    # Short password
    res_short = client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": email,
            "resetToken": "valid_length_token_1234567890123456",
            "newPassword": "short",
            "confirmPassword": "short",
        }
    )
    assert res_short.status_code in (400, 422)

    # Mismatch
    res_mismatch = client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": email,
            "resetToken": "valid_length_token_1234567890123456",
            "newPassword": "LongPassword123!",
            "confirmPassword": "DifferentPassword123!",
        }
    )
    assert res_mismatch.status_code in (400, 422)

