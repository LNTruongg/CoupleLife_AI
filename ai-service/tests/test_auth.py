import pytest
from fastapi import HTTPException

from auth import get_internal_secret, verify_internal_token


def test_internal_auth_fails_closed_when_secret_is_missing(monkeypatch, caplog):
    monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)

    assert get_internal_secret() == ""
    with pytest.raises(HTTPException) as error:
        verify_internal_token("submitted-token")

    assert error.value.status_code == 503
    assert "submitted-token" not in str(error.value)
    assert "submitted-token" not in caplog.text


def test_internal_auth_rejects_wrong_token():
    with pytest.raises(HTTPException) as error:
        verify_internal_token("wrong-token")

    assert error.value.status_code == 403
    assert "wrong-token" not in str(error.value)


def test_internal_auth_accepts_configured_token():
    assert verify_internal_token(get_internal_secret()) == get_internal_secret()
