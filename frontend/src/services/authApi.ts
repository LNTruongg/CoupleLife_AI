import { fetchWithAuth, setAccessToken, clearAccessToken, ApiResponse } from './apiClient';

export interface UserSummary {
  userId: number;
  email: string;
  fullName: string;
  roles: string[];
}

export interface AuthData {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: {
    id: number;
    email: string;
    fullName: string;
    role: string;
    status: string;
    createdAt?: string;
  };
}

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

/**
 * Đăng ký tài khoản mới.
 * Backend tự động thiết lập HttpOnly cookie refreshToken và trả về accessToken trong body.
 */
export async function register(payload: RegisterPayload): Promise<AuthData> {
  const res = await fetch('/api/v1/auth/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    credentials: 'include',
    body: JSON.stringify(payload)
  });

  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.message || 'Đăng ký tài khoản không thành công');
  }

  const authData: AuthData = body.data || body;
  const token = authData?.accessToken || (body.data?.access_token) || (body?.access_token);
  const exp = authData?.expiresIn || (body.data?.expires_in) || (body?.expires_in);
  if (token) {
    setAccessToken(token, exp);
  }

  return authData;
}

/**
 * Đăng nhập vào hệ thống.
 * Backend tự động thiết lập HttpOnly cookie refreshToken và trả về accessToken trong body.
 */
export async function login(payload: LoginPayload): Promise<AuthData> {
  const res = await fetch('/api/v1/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    credentials: 'include',
    body: JSON.stringify(payload)
  });

  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.message || 'Đăng nhập không thành công');
  }

  const authData: AuthData = body.data || body;
  const token = authData?.accessToken || (body.data?.access_token) || (body?.access_token);
  const exp = authData?.expiresIn || (body.data?.expires_in) || (body?.expires_in);
  if (token) {
    setAccessToken(token, exp);
  }

  return authData;
}

/**
 * Lấy thông tin tài khoản hiện tại từ Token.
 */
export async function getCurrentUser(): Promise<UserSummary> {
  const res: any = await fetchWithAuth('/api/v1/auth/me');
  return res?.data || res;
}

/**
 * Đăng xuất phiên hiện tại (chỉ thu hồi Refresh Token trên thiết bị này).
 */
export async function logout(): Promise<void> {
  try {
    await fetchWithAuth('/api/v1/auth/logout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({})
    });
  } finally {
    clearAccessToken();
  }
}

/**
 * Đăng xuất tất cả thiết bị (thu hồi toàn bộ Refresh Token của User).
 */
export async function logoutAll(): Promise<void> {
  try {
    await fetchWithAuth('/api/v1/auth/logout-all', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({})
    });
  } finally {
    clearAccessToken();
  }
}

/**
 * Yêu cầu mã OTP khôi phục mật khẩu gửi qua email thực tế.
 */
export async function forgotPassword(email: string): Promise<{ status: string; message: string }> {
  const res = await fetch('/api/v1/auth/forgot-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({ email: email.trim().toLowerCase() })
  });

  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.detail || body?.message || 'Không thể gửi yêu cầu đặt lại mật khẩu.');
  }
  return body;
}

/**
 * Xác thực mã OTP 6 chữ số và nhận reset token sử dụng 1 lần.
 */
export async function verifyOtp(email: string, otp: string): Promise<{ resetToken: string; expiresIn: number }> {
  const res = await fetch('/api/v1/auth/verify-otp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({ email: email.trim().toLowerCase(), otp: otp.trim() })
  });

  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.detail || body?.message || 'Mã xác thực không hợp lệ hoặc đã hết hạn.');
  }
  return body.data || body;
}

/**
 * Yêu cầu gửi lại mã OTP (áp dụng cooldown 60 giây).
 */
export async function resendOtp(email: string): Promise<{ status: string; message: string }> {
  const res = await fetch('/api/v1/auth/resend-otp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({ email: email.trim().toLowerCase() })
  });

  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.detail || body?.message || 'Không thể gửi lại mã OTP vào lúc này.');
  }
  return body;
}

export interface ResetPasswordPayload {
  email: string;
  resetToken: string;
  newPassword: string;
  confirmPassword?: string;
}

/**
 * Đặt lại mật khẩu mới với token xác thực đã được cấp.
 */
export async function resetPassword(payload: ResetPasswordPayload): Promise<{ status: string; message: string }> {
  const res = await fetch('/api/v1/auth/reset-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({
      email: payload.email.trim().toLowerCase(),
      resetToken: payload.resetToken,
      newPassword: payload.newPassword,
      confirmPassword: payload.confirmPassword || payload.newPassword
    })
  });

  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.detail || body?.message || 'Đặt lại mật khẩu không thành công.');
  }
  return body;
}
