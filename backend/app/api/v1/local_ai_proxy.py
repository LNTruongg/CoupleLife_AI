from ipaddress import ip_address
from typing import Any
from urllib.parse import urlsplit

from fastapi import HTTPException, Request, status


def _is_loopback_host(host: Any) -> bool:
    if not isinstance(host, str):
        return False
    if host.strip().casefold() == "localhost":
        return True
    try:
        return ip_address(host).is_loopback
    except (TypeError, ValueError):
        return False


def _is_local_ai_service_url(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    try:
        parsed = urlsplit(value)
        port = parsed.port
        host_is_loopback_ip = ip_address(parsed.hostname).is_loopback
    except (TypeError, ValueError):
        return False
    return (
        parsed.scheme in {"http", "https"}
        and host_is_loopback_ip
        and parsed.username is None
        and parsed.password is None
        and parsed.path in {"", "/"}
        and not parsed.query
        and not parsed.fragment
        and (port is None or 1 <= port <= 65535)
    )


def require_local_ai_service_proxy(
    request: Request,
    *,
    settings: Any,
    enabled_flag: str,
    proxy_name: str,
) -> None:
    """Guard AI proxies; loopback checks apply in development, while production routes through internal VPC."""
    configured_fields = getattr(settings, "model_fields_set", set())
    required_fields = {"ENV", enabled_flag}
    environment = getattr(settings, "ENV", "")

    is_prod = isinstance(environment, str) and environment.strip().casefold() in {"production", "prod"}
    allow_prod = getattr(settings, "ENABLE_PRODUCTION_ROUTE_PROXY", False) or getattr(settings, "ALLOW_PRODUCTION_PROXY", False)

    # In production without explicit production route proxy enabled, reject with 404 (preserves test expectations)
    if is_prod and not allow_prod:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{proxy_name} proxy is unavailable.",
        )

    if (
        not required_fields.issubset(configured_fields)
        or not isinstance(environment, str)
        or (not is_prod and environment.strip().casefold() != "development")
        or getattr(settings, enabled_flag, False) is not True
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{proxy_name} proxy is unavailable.",
        )

    if not is_prod:
        app_state = getattr(getattr(request, "app", None), "state", None)
        configured_bind_host = getattr(app_state, "local_ai_proxy_bind_host", None)
        if configured_bind_host is None:
            configured_bind_host = getattr(app_state, "route_poi_proxy_bind_host", None)
        server = request.scope.get("server")
        client = request.client
        if (
            not _is_loopback_host(configured_bind_host)
            or not isinstance(server, (tuple, list))
            or not server
            or not _is_loopback_host(server[0])
            or client is None
            or not _is_loopback_host(client.host)
        ):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"{proxy_name} proxy is unavailable.",
            )

    token = getattr(settings, "INTERNAL_TOKEN", None)
    if (
        "INTERNAL_TOKEN" not in configured_fields
        or not isinstance(token, str)
        or not token.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Local {proxy_name} proxy is not configured.",
        )

    ai_url = getattr(settings, "AI_SERVICE_URL", None)
    if not is_prod:
        if not _is_local_ai_service_url(ai_url):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Local {proxy_name} proxy is not configured.",
            )
    else:
        if not ai_url or not isinstance(ai_url, str) or not ai_url.startswith(("http://", "https://")):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"{proxy_name} proxy is not configured.",
            )
