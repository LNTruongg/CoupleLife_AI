import asyncio
import logging

from starlette.requests import Request

import server


def _request() -> Request:
    return Request({
        "type": "http",
        "method": "GET",
        "path": "/internal/test",
        "headers": [],
        "query_string": b"",
        "server": ("127.0.0.1", 8000),
        "client": ("127.0.0.1", 50000),
        "scheme": "http",
    })


def test_generic_exception_logging_does_not_emit_sensitive_exception_text(caplog):
    fake_secret = "fake-api-key-and-internal-token"
    caplog.set_level(logging.ERROR, logger="ai_service")

    asyncio.run(server.generic_exception_handler(_request(), RuntimeError(fake_secret)))

    assert fake_secret not in caplog.text
    assert "RuntimeError" in caplog.text
