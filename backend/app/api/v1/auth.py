"""Authentication Router for CoupleLife AI Backend.
Supports register, login, token refresh rotation, me, single-device logout, and multi-device logout-all.
"""
import hmac
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request, Response, BackgroundTasks
from sqlalchemy.orm import Session

try:
    from backend.app.core.config import settings
    from backend.app.core.database import get_db
    from backend.app.core.security import (
        hash_password,
        verify_password,
        create_access_token,
        generate_refresh_token,
        hash_token,
    )
    from backend.app.models.user import User, UserSession, PasswordResetOTP
    from backend.app.schemas.auth import (
        RegisterRequest,
        LoginRequest,
        RefreshRequest,
        AuthResponse,
        AuthData,
        UserResponse,
        MessageResponse,
        ForgotPasswordRequest,
        VerifyOTPRequest,
        ResendOTPRequest,
        ResetPasswordRequest,
        VerifyOTPResponse,
        VerifyOTPData,
    )
    from backend.app.services.email_service import send_password_reset_email
    from backend.app.api.deps import get_current_user
except ImportError:
    from app.core.config import settings
    from app.core.database import get_db
    from app.core.security import (
        hash_password,
        verify_password,
        create_access_token,
        generate_refresh_token,
        hash_token,
    )
    from app.models.user import User, UserSession, PasswordResetOTP
    from app.schemas.auth import (
        RegisterRequest,
        LoginRequest,
        RefreshRequest,
        AuthResponse,
        AuthData,
        UserResponse,
        MessageResponse,
        ForgotPasswordRequest,
        VerifyOTPRequest,
        ResendOTPRequest,
        ResetPasswordRequest,
        VerifyOTPResponse,
        VerifyOTPData,
    )
    from app.services.email_service import send_password_reset_email
    from app.api.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE_NAME = "refreshToken"
AUTH_COOKIE_PATH = "/api/v1/auth"


def _set_refresh_cookie(response: Response, refresh_token: str) -> None:
    """Helper to set secure, HttpOnly refresh token cookie."""
    is_prod = getattr(settings, "ENV", "development").strip().casefold() in {"production", "prod"}
    days = getattr(settings, "REFRESH_TOKEN_EXPIRE_DAYS", 7)
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=days * 86400,
        expires=days * 86400,
        path=AUTH_COOKIE_PATH,
        httponly=True,
        samesite="lax",
        secure=is_prod,
    )


def _clear_refresh_cookie(response: Response) -> None:
    """Helper to clear refresh token cookie upon logout."""
    is_prod = getattr(settings, "ENV", "development").strip().casefold() in {"production", "prod"}
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=AUTH_COOKIE_PATH,
        httponly=True,
        samesite="lax",
        secure=is_prod,
    )


def _build_user_response(user: User) -> UserResponse:
    """Format user entity into standard API response schema."""
    return UserResponse(
        id=user.id,
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        roles=[user.role] if user.role else ["user"],
        status=user.status,
        avatar_url=user.avatar_url,
        is_active=user.is_active,
        created_at=user.created_at.isoformat() if user.created_at else None,
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):
    """Register a new user account with secure password hashing and initial session."""
    # Check if email is already taken
    existing_user = db.query(User).filter(User.email == payload.email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email này đã được sử dụng. Vui lòng đăng nhập hoặc dùng email khác."
        )

    # Hash password with bcrypt
    hashed = hash_password(payload.password)

    # Create new User record
    new_user = User(
        email=payload.email,
        password_hash=hashed,
        full_name=payload.full_name or payload.email.split("@")[0],
        role="user",
        status="active",
        is_active=True,
    )
    db.add(new_user)
    db.flush()

    # Generate session & refresh token
    raw_refresh_token = generate_refresh_token()
    token_hashed = hash_token(raw_refresh_token)
    days = getattr(settings, "REFRESH_TOKEN_EXPIRE_DAYS", 7)
    expires_at = datetime.now(timezone.utc) + timedelta(days=days)

    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent", "")[:250]

    session = UserSession(
        user_id=new_user.id,
        token_hash=token_hashed,
        device_info=user_agent,
        ip_address=client_ip,
        expires_at=expires_at,
        is_revoked=False,
    )
    db.add(session)
    db.commit()
    db.refresh(new_user)

    # Create access token
    access_token, expires_in = create_access_token({
        "sub": new_user.id,
        "email": new_user.email,
        "role": new_user.role,
        "full_name": new_user.full_name,
        "session_id": session.id,
    })

    # Set HttpOnly cookie
    _set_refresh_cookie(response, raw_refresh_token)

    return AuthResponse(
        status="success",
        message="Đăng ký tài khoản thành công",
        data=AuthData(
            access_token=access_token,
            token_type="Bearer",
            expires_in=expires_in,
            user=_build_user_response(new_user),
        )
    )


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):
    """Authenticate with email and password, creating a new session for multi-device login."""
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email hoặc mật khẩu không chính xác."
        )

    if not user.is_active or user.status == "banned":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đã bị tạm khóa. Vui lòng liên hệ hỗ trợ."
        )

    # Multi-device login: create a dedicated session for this login
    raw_refresh_token = generate_refresh_token()
    token_hashed = hash_token(raw_refresh_token)
    days = getattr(settings, "REFRESH_TOKEN_EXPIRE_DAYS", 7)
    expires_at = datetime.now(timezone.utc) + timedelta(days=days)

    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent", "")[:250]

    session = UserSession(
        user_id=user.id,
        token_hash=token_hashed,
        device_info=user_agent,
        ip_address=client_ip,
        expires_at=expires_at,
        is_revoked=False,
    )
    db.add(session)
    db.commit()

    access_token, expires_in = create_access_token({
        "sub": user.id,
        "email": user.email,
        "role": user.role,
        "full_name": user.full_name,
        "session_id": session.id,
    })

    _set_refresh_cookie(response, raw_refresh_token)

    return AuthResponse(
        status="success",
        message="Đăng nhập thành công",
        data=AuthData(
            access_token=access_token,
            token_type="Bearer",
            expires_in=expires_in,
            user=_build_user_response(user),
        )
    )


@router.post("/refresh", response_model=AuthResponse)
def refresh_token(
    request: Request,
    response: Response,
    body: Optional[RefreshRequest] = None,
    db: Session = Depends(get_db)
):
    """Rotate Refresh Token and issue new short-lived Access Token.
    Accepts token via HttpOnly cookie or optional JSON body fallback.
    """
    token_str = request.cookies.get(REFRESH_COOKIE_NAME)
    if not token_str and body and body.refresh_token:
        token_str = body.refresh_token

    if not token_str:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Không tìm thấy refresh token. Vui lòng đăng nhập lại."
        )

    hashed = hash_token(token_str)
    session = db.query(UserSession).filter(UserSession.token_hash == hashed).first()

    if not session:
        _clear_refresh_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Phiên làm việc không tồn tại hoặc đã hết hạn."
        )

    if session.is_revoked:
        _clear_refresh_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Phiên làm việc đã bị thu hồi."
        )

    now = datetime.now(timezone.utc)
    # Handle timezone-aware vs naive comparison
    session_exp = session.expires_at
    if session_exp.tzinfo is None:
        session_exp = session_exp.replace(tzinfo=timezone.utc)

    if session_exp < now:
        session.is_revoked = True
        db.commit()
        _clear_refresh_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
        )

    user = db.query(User).filter(User.id == session.user_id).first()
    if not user or not user.is_active or user.status == "banned":
        session.is_revoked = True
        db.commit()
        _clear_refresh_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tài khoản không tồn tại hoặc đã bị khóa."
        )

    # Token Rotation: Revoke current session, create new session
    session.is_revoked = True

    new_raw_refresh = generate_refresh_token()
    new_hashed = hash_token(new_raw_refresh)
    days = getattr(settings, "REFRESH_TOKEN_EXPIRE_DAYS", 7)
    new_expires_at = now + timedelta(days=days)

    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent", "")[:250]

    new_session = UserSession(
        user_id=user.id,
        token_hash=new_hashed,
        device_info=user_agent or session.device_info,
        ip_address=client_ip or session.ip_address,
        expires_at=new_expires_at,
        is_revoked=False,
    )
    db.add(new_session)
    db.commit()

    new_access_token, expires_in = create_access_token({
        "sub": user.id,
        "email": user.email,
        "role": user.role,
        "full_name": user.full_name,
        "session_id": new_session.id,
    })

    _set_refresh_cookie(response, new_raw_refresh)

    return AuthResponse(
        status="success",
        message="Làm mới token thành công",
        data=AuthData(
            access_token=new_access_token,
            token_type="Bearer",
            expires_in=expires_in,
            user=_build_user_response(user),
        )
    )


def _build_user_profile_data(user: User) -> dict:
    """Format user entity into standard profile data."""
    return {
        "id": user.id,
        "userId": user.id,
        "email": user.email,
        "fullName": user.full_name,
        "displayName": user.full_name,
        "bio": "",
        "phoneNumber": None,
        "role": user.role,
        "roles": [user.role] if user.role else ["user"],
        "status": user.status,
        "avatarUrl": user.avatar_url,
        "isActive": user.is_active,
        "createdAt": user.created_at.isoformat() if user.created_at else None,
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    """Retrieve current authenticated user profile."""
    return {
        "status": "success",
        "data": _build_user_profile_data(current_user)
    }


users_router = APIRouter(prefix="/users", tags=["Users"])


@users_router.get("/profile")
def get_user_profile(current_user: User = Depends(get_current_user)):
    """User profile endpoint compatible with frontend profileApi."""
    return {
        "status": "success",
        "data": _build_user_profile_data(current_user)
    }


@users_router.put("/profile")
def update_user_profile(
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Update user profile information using the current transaction database session."""
    user = db.query(User).filter(User.id == current_user.id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tài khoản không tồn tại."
        )

    new_name = payload.get("displayName") or payload.get("fullName")
    if new_name and str(new_name).strip():
        user.full_name = str(new_name).strip()

    db.commit()
    db.refresh(user)
    return {
        "status": "success",
        "data": _build_user_profile_data(user)
    }


@router.post("/logout", response_model=MessageResponse)
def logout(
    request: Request,
    response: Response,
    body: Optional[RefreshRequest] = None,
    db: Session = Depends(get_db)
):
    """Revoke session on current device only and clear HttpOnly cookie."""
    token_str = request.cookies.get(REFRESH_COOKIE_NAME)
    if not token_str and body and body.refresh_token:
        token_str = body.refresh_token

    if token_str:
        hashed = hash_token(token_str)
        session = db.query(UserSession).filter(UserSession.token_hash == hashed).first()
        if session:
            session.is_revoked = True
            db.commit()

    _clear_refresh_cookie(response)
    return MessageResponse(
        status="success",
        message="Đăng xuất thiết bị hiện tại thành công."
    )


@router.post("/logout-all", response_model=MessageResponse)
def logout_all(
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Revoke all active sessions for current user across all devices."""
    db.query(UserSession).filter(
        UserSession.user_id == current_user.id,
        UserSession.is_revoked == False
    ).update({"is_revoked": True})
    db.commit()

    _clear_refresh_cookie(response)
    return MessageResponse(
        status="success",
        message="Đã đăng xuất khỏi tất cả thiết bị."
    )


def _hash_otp_or_token(raw_value: str) -> str:
    """Compute HMAC-SHA256 hash using application SECRET_KEY to prevent plaintext leaks."""
    secret = getattr(settings, "SECRET_KEY", "couplelife-otp-secret").encode("utf-8")
    return hmac.new(secret, raw_value.encode("utf-8"), hashlib.sha256).hexdigest()


def _generate_6digit_otp() -> str:
    """Generate cryptographically secure 6-digit numeric OTP."""
    code = secrets.randbelow(1_000_000)
    return f"{code:06d}"


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(
    payload: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    request: Request,
    db: Session = Depends(get_db)
):
    """Initiate password recovery by sending a 6-digit OTP to the registered email address.
    Protects against email enumeration by returning a generic success message even if email is not found.
    Rate limits OTP generation to prevent spam abuse.
    """
    clean_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == clean_email).first()

    # Generic success message for email enumeration protection
    success_msg = "Nếu email tồn tại trong hệ thống, mã xác nhận OTP đã được gửi đến hộp thư của bạn."

    if not user or not user.is_active or user.status == "banned":
        # Do not leak user existence; return generic message
        return MessageResponse(status="success", message=success_msg)

    now = datetime.now(timezone.utc)

    # Check 60-second cooldown on existing active OTP
    active_otp = db.query(PasswordResetOTP).filter(
        PasswordResetOTP.email == clean_email,
        PasswordResetOTP.is_used == False,
    ).order_by(PasswordResetOTP.created_at.desc()).first()

    if active_otp and active_otp.resend_available_at:
        resend_time = active_otp.resend_available_at
        if resend_time.tzinfo is None:
            resend_time = resend_time.replace(tzinfo=timezone.utc)
        if now < resend_time:
            remaining = max(1, int((resend_time - now).total_seconds()))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Vui lòng đợi {remaining} giây trước khi yêu cầu mã OTP mới."
            )

    # Rate limiting: max 5 requests per 15 minutes
    window_start = now - timedelta(minutes=15)
    recent_count = db.query(PasswordResetOTP).filter(
        PasswordResetOTP.email == clean_email,
        PasswordResetOTP.created_at >= window_start
    ).count()

    if recent_count >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Bạn đã yêu cầu gửi mã quá nhiều lần. Vui lòng thử lại sau 15 phút."
        )

    # Invalidate previous unused OTPs
    db.query(PasswordResetOTP).filter(
        PasswordResetOTP.email == clean_email,
        PasswordResetOTP.is_used == False
    ).update({"is_used": True})

    # Generate 6-digit OTP and HMAC hash
    otp_code = _generate_6digit_otp()
    otp_hash = _hash_otp_or_token(otp_code)

    otp_record = PasswordResetOTP(
        email=clean_email,
        otp_hash=otp_hash,
        attempts=0,
        is_used=False,
        expires_at=now + timedelta(minutes=5),
        resend_available_at=now + timedelta(seconds=60),
    )
    db.add(otp_record)
    db.commit()

    # Dispatch email in background task
    background_tasks.add_task(send_password_reset_email, clean_email, otp_code)

    return MessageResponse(
        status="success",
        message=success_msg
    )


@router.post("/verify-otp", response_model=VerifyOTPResponse)
def verify_otp(
    payload: VerifyOTPRequest,
    db: Session = Depends(get_db)
):
    """Verify 6-digit OTP code and issue a short-lived single-use reset token.
    Enforces 5-attempt limit and 5-minute expiration window.
    """
    clean_email = payload.email.strip().lower()
    clean_otp = payload.otp.strip()

    now = datetime.now(timezone.utc)

    otp_record = db.query(PasswordResetOTP).filter(
        PasswordResetOTP.email == clean_email,
        PasswordResetOTP.is_used == False
    ).order_by(PasswordResetOTP.created_at.desc()).first()

    if not otp_record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã OTP không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu mã mới."
        )

    exp_time = otp_record.expires_at
    if exp_time.tzinfo is None:
        exp_time = exp_time.replace(tzinfo=timezone.utc)

    if now > exp_time:
        otp_record.is_used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã OTP đã hết hạn (quá 5 phút). Vui lòng yêu cầu mã mới."
        )

    if otp_record.attempts >= 5:
        otp_record.is_used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bạn đã nhập sai mã OTP quá 5 lần. Mã đã bị vô hiệu hóa, vui lòng yêu cầu mã mới."
        )

    # Check OTP hash constant-time
    provided_hash = _hash_otp_or_token(clean_otp)
    if not hmac.compare_digest(otp_record.otp_hash, provided_hash):
        otp_record.attempts += 1
        db.commit()
        remaining_attempts = max(0, 5 - otp_record.attempts)
        if remaining_attempts == 0:
            otp_record.is_used = True
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Bạn đã nhập sai mã OTP 5 lần. Vui lòng yêu cầu mã mới."
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Mã OTP không chính xác. Bạn còn {remaining_attempts} lần thử."
        )

    # OTP verified! Generate single-use reset token (10 min expiry)
    raw_reset_token = secrets.token_urlsafe(32)
    reset_token_hash = _hash_otp_or_token(raw_reset_token)

    otp_record.is_used = True
    otp_record.reset_token_hash = reset_token_hash
    otp_record.reset_token_expires_at = now + timedelta(minutes=10)
    db.commit()

    return VerifyOTPResponse(
        status="success",
        message="Xác thực mã OTP thành công. Vui lòng thiết lập mật khẩu mới.",
        data=VerifyOTPData(
            reset_token=raw_reset_token,
            expires_in=600
        )
    )


@router.post("/resend-otp", response_model=MessageResponse)
def resend_otp(
    payload: ResendOTPRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """Resend a fresh OTP code with strict 60-second cooldown enforcement."""
    clean_email = payload.email.strip().lower()
    now = datetime.now(timezone.utc)

    # Check cooldown on latest OTP
    latest_otp = db.query(PasswordResetOTP).filter(
        PasswordResetOTP.email == clean_email
    ).order_by(PasswordResetOTP.created_at.desc()).first()

    if latest_otp and latest_otp.resend_available_at:
        resend_time = latest_otp.resend_available_at
        if resend_time.tzinfo is None:
            resend_time = resend_time.replace(tzinfo=timezone.utc)
        if now < resend_time:
            remaining = max(1, int((resend_time - now).total_seconds()))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Vui lòng đợi {remaining} giây trước khi yêu cầu gửi lại mã."
            )

    # Generic response message
    success_msg = "Mã xác nhận OTP mới đã được gửi đến hộp thư của bạn."

    user = db.query(User).filter(User.email == clean_email).first()
    if not user or not user.is_active or user.status == "banned":
        return MessageResponse(status="success", message=success_msg)

    # Invalidate previous unused OTPs
    db.query(PasswordResetOTP).filter(
        PasswordResetOTP.email == clean_email,
        PasswordResetOTP.is_used == False
    ).update({"is_used": True})

    otp_code = _generate_6digit_otp()
    otp_hash = _hash_otp_or_token(otp_code)

    otp_record = PasswordResetOTP(
        email=clean_email,
        otp_hash=otp_hash,
        attempts=0,
        is_used=False,
        expires_at=now + timedelta(minutes=5),
        resend_available_at=now + timedelta(seconds=60),
    )
    db.add(otp_record)
    db.commit()

    background_tasks.add_task(send_password_reset_email, clean_email, otp_code)

    return MessageResponse(
        status="success",
        message=success_msg
    )


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(
    payload: ResetPasswordRequest,
    response: Response,
    db: Session = Depends(get_db)
):
    """Complete password reset using verified reset token.
    Hashes new password with bcrypt, revokes ALL existing user sessions across devices,
    and invalidates the reset token immediately.
    """
    clean_email = payload.email.strip().lower()
    raw_token = payload.reset_token.strip()
    new_password = payload.new_password

    if len(new_password) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu mới phải có tối thiểu 8 ký tự."
        )

    if payload.confirm_password and payload.confirm_password != new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu xác nhận không trùng khớp."
        )

    now = datetime.now(timezone.utc)
    token_hash = _hash_otp_or_token(raw_token)

    otp_record = db.query(PasswordResetOTP).filter(
        PasswordResetOTP.email == clean_email,
        PasswordResetOTP.reset_token_hash == token_hash
    ).first()

    if not otp_record or not otp_record.reset_token_expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Phiên đặt lại mật khẩu không hợp lệ hoặc đã được sử dụng. Vui lòng thử lại từ đầu."
        )

    token_exp = otp_record.reset_token_expires_at
    if token_exp.tzinfo is None:
        token_exp = token_exp.replace(tzinfo=timezone.utc)

    if now > token_exp:
        otp_record.reset_token_hash = None
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Phiên đặt lại mật khẩu đã hết hạn. Vui lòng thử lại từ đầu."
        )

    user = db.query(User).filter(User.email == clean_email).first()
    if not user or not user.is_active or user.status == "banned":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tài khoản không tồn tại hoặc đã bị khóa."
        )

    # Invalidate reset token immediately (single-use)
    otp_record.reset_token_hash = None
    otp_record.reset_token_expires_at = now

    # Hash new password with bcrypt
    user.password_hash = hash_password(new_password)

    # Revoke ALL existing active user sessions across all devices
    db.query(UserSession).filter(
        UserSession.user_id == user.id,
        UserSession.is_revoked == False
    ).update({"is_revoked": True})

    db.commit()

    # Clear current cookie if caller had one
    _clear_refresh_cookie(response)

    return MessageResponse(
        status="success",
        message="Đặt lại mật khẩu thành công! Tất cả phiên làm việc cũ đã được thu hồi. Vui lòng đăng nhập bằng mật khẩu mới."
    )

