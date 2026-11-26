"""Groq OpenAI-compatible provider for grounded itinerary refinement."""

from __future__ import annotations

import hashlib
import json
import os
import time
from typing import Any, Dict, Optional, Tuple

import config as cfg
from schemas import ItineraryRefineResponse

# Simple in-memory LRU cache to prevent re-querying Groq for identical requests (TTL: 300s, max: 50)
_RESPONSE_CACHE: Dict[str, Tuple[float, ItineraryRefineResponse]] = {}
_CACHE_TTL_SECONDS = 300.0
_MAX_CACHE_SIZE = 50


def _strict_schema(value: Any) -> Any:
    """Adapt the existing Pydantic schema to Groq strict JSON Schema requirements."""
    if isinstance(value, list):
        return [_strict_schema(item) for item in value]
    if not isinstance(value, dict):
        return value

    result = {key: _strict_schema(item) for key, item in value.items()}
    if result.get("type") == "object" or "properties" in result:
        properties = result.get("properties", {})
        result["additionalProperties"] = False
        result["required"] = list(properties.keys())
    return result


class GroqItineraryProvider:
    """Provider-only adapter; grounding and itinerary mutations remain in the service."""

    BASE_URL = "https://api.groq.com/openai/v1"

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        timeout_seconds: Optional[float] = None,
        max_retries: Optional[int] = None,
        client=None,
    ):
        self.api_key = (api_key if api_key is not None else os.getenv("GROQ_API_KEY", getattr(cfg, "GROQ_API_KEY", ""))).strip()
        self.model = (model if model is not None else os.getenv("GROQ_MODEL", getattr(cfg, "GROQ_MODEL", "openai/gpt-oss-20b"))).strip()
        self.timeout_seconds = timeout_seconds or getattr(cfg, "GROQ_TIMEOUT_SECONDS", 30.0)
        self.max_retries = max(0, int(max_retries if max_retries is not None else getattr(cfg, "GROQ_MAX_RETRIES", 2)))
        self.client = client
        self.last_error_code: Optional[str] = None
        self.last_error_message: Optional[str] = None

    def is_available(self) -> bool:
        return bool(self.api_key)

    @property
    def primary_model(self) -> str:
        return self.model

    def _get_client(self):
        if self.client is not None:
            return self.client
        if not self.is_available():
            self.last_error_code = "KEY_MISSING"
            self.last_error_message = "GROQ_API_KEY chưa được cấu hình."
            return None
        try:
            from openai import OpenAI
            self.client = OpenAI(
                api_key=self.api_key,
                base_url=self.BASE_URL,
                timeout=self.timeout_seconds,
                max_retries=0,
            )
            return self.client
        except ImportError:
            self.last_error_code = "SDK_MISSING"
            self.last_error_message = "OpenAI-compatible Python SDK chưa được cài đặt."
            return None
        except Exception:
            self.last_error_code = "CLIENT_INIT_FAILED"
            self.last_error_message = "Không thể khởi tạo Groq client."
            return None

    @staticmethod
    def _is_retryable(error) -> bool:
        status_code = getattr(error, "status_code", None)
        return status_code == 429 or (isinstance(status_code, int) and status_code >= 500)

    def generate(self, developer_prompt: str, user_prompt: str) -> Optional[ItineraryRefineResponse]:
        client = self._get_client()
        if client is None:
            return None

        self.last_error_code = None
        self.last_error_message = None

        # Check in-memory cache first to save Groq rate limits (only for production client, not test mocks)
        cache_key = hashlib.sha256((developer_prompt + "|||" + user_prompt).encode("utf-8")).hexdigest()
        now = time.time()
        if self.client is None and cache_key in _RESPONSE_CACHE:
            ts, cached_resp = _RESPONSE_CACHE[cache_key]
            if now - ts < _CACHE_TTL_SECONDS:
                return cached_resp

        schema = _strict_schema(ItineraryRefineResponse.model_json_schema())
        request = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": developer_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": "itinerary_refinement",
                    "strict": True,
                    "schema": schema,
                },
            },
        }

        for attempt in range(self.max_retries + 1):
            try:
                response = client.chat.completions.create(**request)
                choices = getattr(response, "choices", None) or []
                if not choices:
                    self.last_error_code = "EMPTY_RESPONSE"
                    self.last_error_message = "Groq returned an empty response."
                    return None
                message = getattr(choices[0], "message", None)
                if getattr(message, "refusal", None):
                    self.last_error_code = "REFUSAL"
                    self.last_error_message = "Groq refused the itinerary refinement request."
                    return None
                if getattr(choices[0], "finish_reason", None) == "length":
                    self.last_error_code = "INCOMPLETE_RESPONSE"
                    self.last_error_message = "Groq returned an incomplete refinement response."
                    return None
                content = getattr(message, "content", None)
                if not isinstance(content, str) or not content.strip():
                    self.last_error_code = "EMPTY_RESPONSE"
                    self.last_error_message = "Groq returned no structured content."
                    return None
                try:
                    result = ItineraryRefineResponse.model_validate(json.loads(content))
                    # Store in cache
                    if len(_RESPONSE_CACHE) >= _MAX_CACHE_SIZE:
                        _RESPONSE_CACHE.pop(next(iter(_RESPONSE_CACHE)), None)
                    _RESPONSE_CACHE[cache_key] = (now, result)
                    return result
                except (json.JSONDecodeError, TypeError, ValueError):
                    self.last_error_code = "INVALID_RESPONSE"
                    self.last_error_message = "Groq returned malformed or schema-invalid JSON."
                    return None
            except Exception as error:
                status_code = getattr(error, "status_code", None)
                if status_code in (401, 403):
                    self.last_error_code = "AUTHENTICATION_FAILED"
                    self.last_error_message = "Xác thực Groq API thất bại."
                    return None
                if self._is_retryable(error) and attempt < self.max_retries:
                    # Respect Retry-After if present from headers, otherwise exponential backoff
                    retry_after = None
                    resp_obj = getattr(error, "response", None)
                    if resp_obj and hasattr(resp_obj, "headers"):
                        try:
                            retry_after = float(resp_obj.headers.get("retry-after", ""))
                        except (ValueError, TypeError):
                            retry_after = None
                    sleep_time = min(3.0, retry_after) if retry_after else min(3.0, 1.0 * (2 ** attempt))
                    time.sleep(sleep_time)
                    continue
                error_name = type(error).__name__
                if "Timeout" in error_name:
                    self.last_error_code = "REQUEST_TIMEOUT"
                    self.last_error_message = "Groq API request timed out."
                elif "Connection" in error_name:
                    self.last_error_code = "NETWORK_ERROR"
                    self.last_error_message = "Không thể kết nối Groq API."
                elif status_code == 429:
                    self.last_error_code = "RATE_LIMIT_EXCEEDED"
                    self.last_error_message = "Groq API rate limit exceeded."
                elif isinstance(status_code, int) and status_code >= 500:
                    self.last_error_code = "SERVICE_UNAVAILABLE"
                    self.last_error_message = "Groq API temporarily unavailable."
                else:
                    self.last_error_code = "PROVIDER_ERROR"
                    self.last_error_message = f"Groq refinement error: {error}"
                return None
        return None

    def call_generate_content(self, developer_prompt: str, user_prompt: str) -> Optional[str]:
        parsed = self.generate(developer_prompt, user_prompt)
        return parsed.model_dump_json() if parsed is not None else None
