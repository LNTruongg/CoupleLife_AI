"""Pydantic Request and Response Schemas for Authentication."""
import re
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, field_validator, ConfigDict


EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: str
    password: str = Field(..., min_length=8, description="Mật khẩu tối thiểu 8 ký tự")
    full_name: str = Field(default="", alias="fullName")

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, v: str) -> str:
        clean = v.strip().lower()
        if not EMAIL_REGEX.match(clean):
            raise ValueError("Định dạng email không hợp lệ")
        return clean

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, v: str) -> str:
        return v.strip()


class LoginRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: str
    password: str

    @field_validator("email")
    @classmethod
    def clean_email(cls, v: str) -> str:
        return v.strip().lower()


class RefreshRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    refresh_token: Optional[str] = Field(default=None, alias="refreshToken")


class UserResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    user_id: str = Field(..., alias="userId")
    email: str
    full_name: str = Field(..., alias="fullName")
    role: str = "user"
    roles: List[str] = Field(default_factory=lambda: ["user"])
    status: str = "active"
    avatar_url: Optional[str] = Field(default=None, alias="avatarUrl")
    is_active: bool = Field(default=True, alias="isActive")
    created_at: Optional[str] = Field(default=None, alias="createdAt")


class AuthData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    access_token: str = Field(..., alias="accessToken")
    token_type: str = Field(default="Bearer", alias="tokenType")
    expires_in: int = Field(..., alias="expiresIn")
    user: UserResponse


class AuthResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str = "success"
    message: Optional[str] = None
    data: AuthData


class MessageResponse(BaseModel):
    status: str = "success"
    message: str


class ForgotPasswordRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: str

    @field_validator("email")
    @classmethod
    def clean_email(cls, v: str) -> str:
        clean = v.strip().lower()
        if not EMAIL_REGEX.match(clean):
            raise ValueError("Định dạng email không hợp lệ")
        return clean


class VerifyOTPRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: str
    otp: str = Field(..., min_length=6, max_length=6, description="Mã OTP gồm 6 chữ số")

    @field_validator("email")
    @classmethod
    def clean_email(cls, v: str) -> str:
        clean = v.strip().lower()
        if not EMAIL_REGEX.match(clean):
            raise ValueError("Định dạng email không hợp lệ")
        return clean

    @field_validator("otp")
    @classmethod
    def validate_otp(cls, v: str) -> str:
        clean = v.strip()
        if not clean.isdigit() or len(clean) != 6:
            raise ValueError("Mã OTP phải gồm đúng 6 chữ số")
        return clean


class ResendOTPRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: str

    @field_validator("email")
    @classmethod
    def clean_email(cls, v: str) -> str:
        clean = v.strip().lower()
        if not EMAIL_REGEX.match(clean):
            raise ValueError("Định dạng email không hợp lệ")
        return clean


class ResetPasswordRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: str
    reset_token: str = Field(..., alias="resetToken", min_length=16, description="Token đặt lại mật khẩu")
    new_password: str = Field(..., alias="newPassword", min_length=8, description="Mật khẩu mới tối thiểu 8 ký tự")
    confirm_password: Optional[str] = Field(default=None, alias="confirmPassword")

    @field_validator("email")
    @classmethod
    def clean_email(cls, v: str) -> str:
        clean = v.strip().lower()
        if not EMAIL_REGEX.match(clean):
            raise ValueError("Định dạng email không hợp lệ")
        return clean

    @field_validator("confirm_password")
    @classmethod
    def validate_matching(cls, v: Optional[str], info) -> Optional[str]:
        if v is not None and "new_password" in info.data and v != info.data["new_password"]:
            raise ValueError("Mật khẩu xác nhận không trùng khớp")
        return v


class VerifyOTPData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    reset_token: str = Field(..., alias="resetToken")
    expires_in: int = Field(default=600, alias="expiresIn")


class VerifyOTPResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str = "success"
    message: str
    data: VerifyOTPData

