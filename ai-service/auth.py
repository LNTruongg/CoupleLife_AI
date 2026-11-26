"""Cơ chế xác thực cho các endpoint nội bộ của FastAPI AI Service.

Sử dụng shared secret key truyền qua HTTP Header `X-Internal-Token`.
Chỉ cho phép các dịch vụ nội bộ được ủy quyền (như Spring Boot Gateway) truy xuất.
"""
import os
import secrets
from typing import Optional
from fastapi import Header, HTTPException, status


def get_internal_secret() -> str:
    """Lấy internal secret từ biến môi trường INTERNAL_API_SECRET."""
    return os.environ.get("INTERNAL_API_SECRET", "")


def verify_internal_token(x_internal_token: Optional[str] = Header(None, alias="X-Internal-Token")) -> str:
    """Dependency kiểm tra token bảo mật nội bộ."""
    expected_token = get_internal_secret()
    if not expected_token.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Internal authentication is not configured.",
        )

    if not x_internal_token:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Thiếu header xác thực nội bộ 'X-Internal-Token'."
        )

    # So sánh an toàn chống timing attacks
    if not secrets.compare_digest(x_internal_token, expected_token):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Token xác thực nội bộ 'X-Internal-Token' không hợp lệ."
        )
    return x_internal_token
