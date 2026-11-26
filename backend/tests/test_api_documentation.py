from backend.app.main import _documentation_urls, app


def test_development_keeps_api_documentation_available():
    assert _documentation_urls("development") == ("/docs", "/redoc", "/openapi.json")
    assert app.docs_url == "/docs"
    assert app.redoc_url == "/redoc"
    assert app.openapi_url == "/openapi.json"


def test_production_disables_public_api_documentation():
    assert _documentation_urls("production") == (None, None, None)
    assert _documentation_urls("prod") == (None, None, None)
