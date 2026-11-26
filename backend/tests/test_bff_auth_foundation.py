from __future__ import annotations

import base64
import hashlib

import pytest
from cryptography.fernet import Fernet
from fastapi import HTTPException, Request, Response

from backend.app.core.bff_auth import (
    InMemoryAuthSessionStore,
    OAuthTransactionStore,
    build_local_session_store,
    generate_pkce_verifier,
    issue_session_cookie,
    new_csrf_token,
    pkce_challenge,
    validate_csrf,
)
from backend.app.core.config import Settings


def _request(headers: dict[str, str], cookies: dict[str, str]) -> Request:
    if cookies:
        headers = {**headers, "cookie": "; ".join(f"{key}={value}" for key, value in cookies.items())}
    raw_headers = [(key.lower().encode(), value.encode()) for key, value in headers.items()]
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/v1/auth/logout",
        "headers": raw_headers,
        "query_string": b"",
        "server": ("testserver", 80),
        "client": ("testclient", 1234),
        "scheme": "http",
    }
    return Request(scope)


def test_pkce_uses_s256_and_high_entropy_verifier():
    verifier = generate_pkce_verifier()
    expected = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    assert len(verifier) >= 43
    assert pkce_challenge(verifier) == expected


def test_oauth_transaction_is_bound_to_browser_redirect_and_single_use():
    store = OAuthTransactionStore(lifetime_seconds=60)
    transaction = store.create("browser-session", "https://app.example.test/callback")

    consumed = store.consume(transaction.state, "browser-session", "https://app.example.test/callback")
    assert consumed.consumed is True

    with pytest.raises(ValueError, match="replayed"):
        store.consume(transaction.state, "browser-session", "https://app.example.test/callback")


def test_oauth_transaction_rejects_expiration_and_mismatches():
    store = OAuthTransactionStore(lifetime_seconds=1)
    transaction = store.create("browser-session", "https://app.example.test/callback")

    with pytest.raises(ValueError, match="browser binding"):
        store.consume(transaction.state, "other-browser", transaction.redirect_uri)

    with pytest.raises(ValueError, match="redirect URI"):
        store.consume(transaction.state, "browser-session", "https://evil.example.test/callback")

    expired = store.create("browser-session", transaction.redirect_uri)
    with pytest.raises(ValueError, match="Expired"):
        store.consume(expired.state, "browser-session", expired.redirect_uri, now=expired.expires_at + 1)


def test_session_store_uses_opaque_id_and_encrypted_token_material():
    store = InMemoryAuthSessionStore(Fernet.generate_key(), lifetime_seconds=60)
    session = store.create("cognito-sub", "https://issuer.example.test", "client-id", "fake-refresh-token")

    assert session.session_id != "cognito-sub"
    assert session.encrypted_token_material != b"fake-refresh-token"
    assert store.get(session.session_id).cognito_sub == "cognito-sub"
    assert store.get_token_material(session.session_id) == "fake-refresh-token"

    store.revoke(session.session_id)
    with pytest.raises(ValueError, match="expired session"):
        store.get(session.session_id)


def test_session_expiration_is_enforced():
    store = InMemoryAuthSessionStore(Fernet.generate_key(), lifetime_seconds=1)
    session = store.create("sub", "issuer", "client", "token")
    with pytest.raises(ValueError, match="expired session"):
        store.get(session.session_id, now=session.expires_at + 1)


def test_local_store_is_rejected_in_production():
    settings = Settings(
        _env_file=None,
        ENV="production",
        SECRET_KEY="production-test-secret-with-enough-entropy-123456",
    )
    with pytest.raises(RuntimeError, match="persistent production"):
        build_local_session_store(settings)


def test_enabled_production_bff_requires_server_configuration():
    with pytest.raises(ValueError, match="BFF authentication requires explicit production configuration"):
        Settings(
            _env_file=None,
            ENV="production",
            SECRET_KEY="production-test-secret-with-enough-entropy-123456",
            BFF_AUTH_ENABLED=True,
        )


def test_session_cookie_is_opaque_http_only_and_configured():
    settings = Settings(
        _env_file=None,
        AUTH_SESSION_COOKIE_SECURE=True,
        AUTH_SESSION_COOKIE_HTTP_ONLY=True,
        AUTH_SESSION_COOKIE_SAMESITE="strict",
        AUTH_SESSION_COOKIE_PATH="/api/v1/auth",
        AUTH_SESSION_LIFETIME_SECONDS=120,
    )
    response = Response()
    issue_session_cookie(response, "opaque-session-id", settings)
    cookie = response.headers["set-cookie"]
    assert "opaque-session-id" in cookie
    assert "HttpOnly" in cookie
    assert "Secure" in cookie
    assert "SameSite=strict" in cookie
    assert "Path=/api/v1/auth" in cookie
    assert "Max-Age=120" in cookie


def test_csrf_requires_matching_cookie_and_header():
    token = new_csrf_token()
    validate_csrf(_request({"X-CSRF-Token": token}, {"couplelife_csrf": token}))

    with pytest.raises(HTTPException):
        validate_csrf(_request({"X-CSRF-Token": "wrong"}, {"couplelife_csrf": token}))


def test_oauth_values_are_not_logged(caplog):
    secret_values = ["fake-code", "fake-verifier", "fake-state", "fake-refresh-token"]
    store = OAuthTransactionStore()
    transaction = store.create("fake-browser", "https://app.example.test/callback")
    assert transaction.state not in caplog.text
    assert all(value not in caplog.text for value in secret_values)
