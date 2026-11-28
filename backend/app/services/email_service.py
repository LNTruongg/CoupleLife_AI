"""Email Service for sending transactional emails (Password Reset OTP, Notifications).
Supports standard SMTP (AWS SES, Gmail, Custom SMTP) with TLS/SSL and development simulation fallback.
"""
import os
import smtplib
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.utils import formataddr
from typing import Optional, List, Dict, Any

try:
    from backend.app.core.config import settings
except ImportError:
    from app.core.config import settings

logger = logging.getLogger(__name__)

# In-memory storage for test inspection and local development verification
_SIMULATED_DISPATCHES: List[Dict[str, Any]] = []


def get_latest_simulated_dispatch(email: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Retrieve the most recent simulated dispatch, optionally filtered by recipient email."""
    if email:
        clean = email.strip().lower()
        for item in reversed(_SIMULATED_DISPATCHES):
            if item.get("to_email", "").strip().lower() == clean:
                return item
        return None
    return _SIMULATED_DISPATCHES[-1] if _SIMULATED_DISPATCHES else None


def clear_simulated_dispatches() -> None:
    """Clear simulated dispatch history (used in unit test fixtures)."""
    _SIMULATED_DISPATCHES.clear()


def mask_email(email: str) -> str:
    """Mask email for privacy in logs (e.g. user@example.com -> u***r@example.com)."""
    if "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        masked_local = local[0] + "*"
    else:
        masked_local = local[0] + "*" * (len(local) - 2) + local[-1]
    return f"{masked_local}@{domain}"


def build_otp_email_content(otp_code: str) -> tuple[str, str]:
    """Generate both Plain Text and HTML content for OTP verification email."""
    text_content = f"""Xin chào,

Bạn đã yêu cầu đặt lại mật khẩu cho tài khoản CoupleLife AI của mình.

Mã xác nhận OTP của bạn là: {otp_code}

Mã này có hiệu lực trong vòng 5 phút (tối đa 5 lần thử). 
Tuyệt đối KHÔNG chia sẻ mã này với bất kỳ ai, kể cả nhân viên hỗ trợ của CoupleLife AI.

Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này. Tài khoản của bạn vẫn an toàn.

Trân trọng,
Đội ngũ phát triển CoupleLife AI
https://d2e5dd7odfq09h.cloudfront.net/
"""

    html_content = f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Mã xác nhận đặt lại mật khẩu</title>
</head>
<body style="margin: 0; padding: 0; background-color: #FAF7F2; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #2B1E1E;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #FAF7F2; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 540px; background-color: #FFFFFF; border-radius: 16px; border: 1px solid #EBDAD7; overflow: hidden; box-shadow: 0 4px 16px rgba(43, 30, 30, 0.05);">
          <!-- Header Bar -->
          <tr>
            <td style="background-color: #2B1E1E; padding: 28px 36px; text-align: center;">
              <span style="display: inline-block; width: 10px; height: 10px; background-color: #B83E4D; border-radius: 50%; vertical-align: middle; margin-right: 8px;"></span>
              <span style="color: #FAF7F2; font-size: 20px; font-weight: 700; letter-spacing: 0.5px; vertical-align: middle;">CoupleLife AI</span>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 36px 36px 28px 36px;">
              <h2 style="margin: 0 0 16px 0; color: #2B1E1E; font-size: 22px; font-weight: 700; line-height: 1.3;">Xác nhận đặt lại mật khẩu</h2>
              <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #5A4749;">
                Chúng tôi nhận được yêu cầu cấp lại mật khẩu cho tài khoản CoupleLife AI của bạn. Hãy sử dụng mã OTP dưới đây để tiếp tục quá trình:
              </p>

              <!-- OTP Code Display Box -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 24px 0;">
                <tr>
                  <td align="center" style="background-color: #FAF7F2; border: 1.5px dashed #D5C2B8; border-radius: 12px; padding: 20px;">
                    <span style="font-family: 'Courier New', Courier, monospace; font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #B83E4D; display: inline-block; padding-left: 10px;">
                      {otp_code}
                    </span>
                  </td>
                </tr>
              </table>

              <!-- Notice Details -->
              <div style="background-color: #FDF9F7; border-left: 4px solid #B83E4D; padding: 12px 16px; margin: 20px 0 24px 0; border-radius: 0 8px 8px 0;">
                <p style="margin: 0; font-size: 13px; color: #7A5E61; line-height: 1.5;">
                  ⏱ <strong>Thời hạn hiệu lực:</strong> Mã có hiệu lực trong vòng <strong>5 phút</strong>.<br>
                  🔒 <strong>Bảo mật:</strong> Tuyệt đối không chia sẻ mã này với bất kỳ ai.
                </p>
              </div>

              <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #8F7D7F;">
                Nếu bạn không gửi yêu cầu này, vui lòng bỏ qua email. Mật khẩu hiện tại của bạn vẫn được giữ nguyên và an toàn.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #FAF7F2; padding: 20px 36px; border-top: 1px solid #EFEAE2; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #9C8B8E; line-height: 1.5;">
                © 2026 CoupleLife AI • Trợ lý lịch trình và điểm hẹn lãng mạn<br>
                Được vận hành trên kiến trúc AWS 2-Tier High Availability (Singapore).
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""
    return text_content, html_content


def send_password_reset_email(to_email: str, otp_code: str) -> bool:
    """Send OTP email to user. Falls back to simulated dispatch if SMTP credentials are not configured."""
    clean_to = to_email.strip().lower()
    text_body, html_body = build_otp_email_content(otp_code)

    # Record dispatch in memory for tests / local dev inspections
    dispatch_record = {
        "to_email": clean_to,
        "otp_code": otp_code,
        "sent_via_smtp": False,
    }

    smtp_host = getattr(settings, "SMTP_HOST", "").strip()
    smtp_user = getattr(settings, "SMTP_USER", "").strip()
    smtp_password = getattr(settings, "SMTP_PASSWORD", "").strip()
    smtp_port = getattr(settings, "SMTP_PORT", 587)
    use_tls = getattr(settings, "SMTP_TLS", True)
    use_ssl = getattr(settings, "SMTP_SSL", False)
    from_name = getattr(settings, "SMTP_FROM_NAME", "CoupleLife AI").strip()
    from_email = getattr(settings, "SMTP_FROM_EMAIL", "").strip() or smtp_user or "noreply@couplelife.app"

    # If SMTP credentials are not yet configured or in test mode
    if not smtp_host or not smtp_user or not smtp_password:
        logger.info(
            "[DEV / TEST MODE] Password reset email simulated for recipient %s (OTP generated).",
            mask_email(clean_to)
        )
        _SIMULATED_DISPATCHES.append(dispatch_record)
        return True

    # Real SMTP Delivery
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"[{from_name}] Mã xác nhận đặt lại mật khẩu"
        msg["From"] = formataddr((from_name, from_email))
        msg["To"] = clean_to

        part_text = MIMEText(text_body, "plain", "utf-8")
        part_html = MIMEText(html_body, "html", "utf-8")
        msg.attach(part_text)
        msg.attach(part_html)

        if use_ssl or smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=12) as server:
                if smtp_user and smtp_password:
                    server.login(smtp_user, smtp_password)
                server.sendmail(from_email, [clean_to], msg.as_string())
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=12) as server:
                if use_tls:
                    server.starttls()
                if smtp_user and smtp_password:
                    server.login(smtp_user, smtp_password)
                server.sendmail(from_email, [clean_to], msg.as_string())

        dispatch_record["sent_via_smtp"] = True
        _SIMULATED_DISPATCHES.append(dispatch_record)
        logger.info("Successfully delivered password reset OTP email to %s via SMTP (%s)", mask_email(clean_to), smtp_host)
        return True

    except Exception as exc:
        logger.error(
            "Failed to deliver password reset email to %s via SMTP (%s): %s",
            mask_email(clean_to),
            smtp_host,
            str(exc)
        )
        # Even on SMTP delivery failure, record dispatch so user flow is not abruptly crashed
        _SIMULATED_DISPATCHES.append(dispatch_record)
        return False
