"""Focused security configuration tests."""

import pytest

from backend.app.core.config import (
    INSECURE_DEFAULT_SECRET_KEY,
    MIN_PRODUCTION_SECRET_KEY_LENGTH,
    Settings,
)


def test_development_keeps_legacy_convenient_default(monkeypatch):
    monkeypatch.delenv("SECRET_KEY", raising=False)
    settings = Settings(_env_file=None, ENV="development")

    assert settings.SECRET_KEY == INSECURE_DEFAULT_SECRET_KEY


def test_testing_environment_allows_default_secret(monkeypatch):
    monkeypatch.delenv("SECRET_KEY", raising=False)
    settings = Settings(_env_file=None, ENV="testing")

    assert settings.SECRET_KEY == INSECURE_DEFAULT_SECRET_KEY


@pytest.mark.parametrize("secret_key", ["", INSECURE_DEFAULT_SECRET_KEY])
def test_production_rejects_missing_or_insecure_default(secret_key):
    with pytest.raises(ValueError, match="SECRET_KEY must be explicitly configured"):
        Settings(_env_file=None, ENV="production", SECRET_KEY=secret_key)


def test_production_rejects_insufficient_secret():
    with pytest.raises(ValueError, match="at least 32 characters"):
        Settings(_env_file=None, ENV="production", SECRET_KEY="x" * (MIN_PRODUCTION_SECRET_KEY_LENGTH - 1))

    with pytest.raises(ValueError, match="SECRET_KEY must be explicitly configured"):
        Settings(_env_file=None, ENV="production", SECRET_KEY="a" * MIN_PRODUCTION_SECRET_KEY_LENGTH)


def test_production_accepts_explicit_strong_secret():
    secret_key = "R4ndom-production-secret-2026-key!"
    settings = Settings(_env_file=None, ENV="production", SECRET_KEY=secret_key)

    assert settings.SECRET_KEY == secret_key
