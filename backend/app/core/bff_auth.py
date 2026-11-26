"""Small security primitives for the future Cognito BFF integration.

This module deliberately does not perform OAuth token exchange or expose a
login endpoint.  It provides transaction, session, cookie, and CSRF contracts
that can be used by the later authentication implementation.
"""

from __future__ import annotations

import hashlib
import base64
import secrets
from dataclasses import dataclass
from datetime import datetime, timezone
from threading import Lock, RLock
from typing import Dict, Optional, Protocol

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException, Request, Response, status

from backend.app.core.config import Settings


def _utc_timestamp() -> float:
    return datetime.now(timezone.utc).timestamp()


def generate_pkce_verifier() -> str:
    """Generate an RFC 7636-compatible high-entropy verifier."""
    return secrets.token_urlsafe(64)


def pkce_challenge(verifier: str) -> str:
    """Return the S256 PKCE challenge for a verifier."""
    if not verifier or len(verifier) < 43:
        raise ValueError("PKCE verifier is too short")
    return base64.urlsafe_b64encode(
        hashlib.sha256(verifier.encode("ascii")).digest()
    ).rstrip(b"=").decode("ascii")


@dataclass(frozen=True)
class OAuthTransaction:
    state: str
    code_verifier: str
    nonce: str
    browser_session_id: str
    redirect_uri: str
    expires_at: float
    consumed: bool = False


class OAuthTransactionStore:
    """Process-local transaction store; suitable only for one-process dev/tests."""

    def __init__(self, lifetime_seconds: int = 300) -> None:
        self.lifetime_seconds = lifetime_seconds
        self._transactions: Dict[str, OAuthTransaction] = {}
        self._lock = Lock()

    def create(self, browser_session_id: str, redirect_uri: str) -> OAuthTransaction:
        if not browser_session_id or not redirect_uri:
            raise ValueError("OAuth transaction binding values are required")
        transaction = OAuthTransaction(
            state=secrets.token_urlsafe(32),
            code_verifier=generate_pkce_verifier(),
            nonce=secrets.token_urlsafe(32),
            browser_session_id=browser_session_id,
            redirect_uri=redirect_uri,
            expires_at=_utc_timestamp() + self.lifetime_seconds,
        )
        with self._lock:
            self._transactions[transaction.state] = transaction
        return transaction

    def consume(
        self,
        state: str,
        browser_session_id: str,
        redirect_uri: str,
        now: Optional[float] = None,
    ) -> OAuthTransaction:
        now = _utc_timestamp() if now is None else now
        with self._lock:
            transaction = self._transactions.get(state)
            if transaction is None or transaction.consumed:
                raise ValueError("Invalid or replayed OAuth transaction")
            if transaction.expires_at <= now:
                del self._transactions[state]
                raise ValueError("Expired OAuth transaction")
            if not secrets.compare_digest(transaction.browser_session_id, browser_session_id):
                raise ValueError("OAuth transaction browser binding mismatch")
            if not secrets.compare_digest(transaction.redirect_uri, redirect_uri):
                raise ValueError("OAuth redirect URI mismatch")
            consumed = OAuthTransaction(**{**transaction.__dict__, "consumed": True})
            self._transactions[state] = consumed
            return consumed


@dataclass(frozen=True)
class AuthSession:
    session_id: str
    cognito_sub: str
    issuer: str
    app_client_id: str
    created_at: float
    expires_at: float
    encrypted_token_material: bytes
    revoked: bool = False
    metadata: Optional[dict] = None


class AuthSessionStore(Protocol):
    def create(self, cognito_sub: str, issuer: str, app_client_id: str, token_material: str, metadata: Optional[dict] = None) -> AuthSession: ...
    def get(self, session_id: str, now: Optional[float] = None) -> AuthSession: ...
    def update(self, session_id: str, **changes: object) -> AuthSession: ...
    def revoke(self, session_id: str) -> None: ...
    def get_token_material(self, session_id: str, now: Optional[float] = None) -> str: ...


class InMemoryAuthSessionStore:
    """Non-production store for local development and deterministic tests."""

    is_production_ready = False

    def __init__(self, encryption_key: bytes | str, lifetime_seconds: int = 28800) -> None:
        self._cipher = Fernet(encryption_key)
        self.lifetime_seconds = lifetime_seconds
        self._sessions: Dict[str, AuthSession] = {}
        self._lock = RLock()

    def create(self, cognito_sub: str, issuer: str, app_client_id: str, token_material: str, metadata: Optional[dict] = None) -> AuthSession:
        if not cognito_sub or not issuer or not app_client_id:
            raise ValueError("Verified session identity is required")
        now = _utc_timestamp()
        session = AuthSession(
            session_id=secrets.token_urlsafe(32),
            cognito_sub=cognito_sub,
            issuer=issuer,
            app_client_id=app_client_id,
            created_at=now,
            expires_at=now + self.lifetime_seconds,
            encrypted_token_material=self._cipher.encrypt(token_material.encode("utf-8")),
            metadata=metadata,
        )
        with self._lock:
            self._sessions[session.session_id] = session
        return session

    def get(self, session_id: str, now: Optional[float] = None) -> AuthSession:
        now = _utc_timestamp() if now is None else now
        with self._lock:
            session = self._sessions.get(session_id)
            if session is None or session.revoked or session.expires_at <= now:
                raise ValueError("Invalid or expired session")
            return session

    def update(self, session_id: str, **changes: object) -> AuthSession:
        with self._lock:
            current = self.get(session_id)
            updated = AuthSession(**{**current.__dict__, **changes})
            self._sessions[session_id] = updated
            return updated

    def revoke(self, session_id: str) -> None:
        with self._lock:
            current = self._sessions.get(session_id)
            if current:
                self._sessions[session_id] = AuthSession(**{**current.__dict__, "revoked": True})

    def get_token_material(self, session_id: str, now: Optional[float] = None) -> str:
        session = self.get(session_id, now)
        try:
            return self._cipher.decrypt(session.encrypted_token_material).decode("utf-8")
        except InvalidToken as exc:
            raise ValueError("Invalid session token material") from exc


def build_local_session_store(settings: Settings) -> InMemoryAuthSessionStore:
    """Build the explicitly non-production store; production must use G.2.4."""
    if settings.ENV.strip().casefold() in {"production", "prod"}:
        raise RuntimeError("A persistent production AuthSessionStore is required")
    key = settings.BFF_SESSION_ENCRYPTION_KEY.encode("ascii") if settings.BFF_SESSION_ENCRYPTION_KEY else Fernet.generate_key()
    return InMemoryAuthSessionStore(key, settings.AUTH_SESSION_LIFETIME_SECONDS)


def issue_session_cookie(response: Response, session_id: str, settings: Settings) -> None:
    if not session_id:
        raise ValueError("Session ID is required")
    response.set_cookie(
        key=settings.AUTH_SESSION_COOKIE_NAME,
        value=session_id,
        max_age=settings.AUTH_SESSION_LIFETIME_SECONDS,
        httponly=settings.AUTH_SESSION_COOKIE_HTTP_ONLY,
        secure=settings.AUTH_SESSION_COOKIE_SECURE,
        samesite=settings.AUTH_SESSION_COOKIE_SAMESITE.lower(),
        path=settings.AUTH_SESSION_COOKIE_PATH,
        domain=settings.AUTH_SESSION_COOKIE_DOMAIN or None,
    )


def new_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def validate_csrf(request: Request, csrf_cookie_name: str = "couplelife_csrf") -> None:
    cookie_token = request.cookies.get(csrf_cookie_name)
    header_token = request.headers.get("X-CSRF-Token")
    if not cookie_token or not header_token or not secrets.compare_digest(cookie_token, header_token):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF validation failed")


@dataclass(frozen=True)
class AuthenticatedPrincipal:
    cognito_sub: str
    issuer: str
    app_client_id: str
    authenticated_at: float
    scopes: tuple[str, ...] = ()
