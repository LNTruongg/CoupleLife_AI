import { fetchWithAuth } from './apiClient';

export interface UserProfile {
  id: number;
  email: string;
  fullName: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  phoneNumber?: string | null;
  role: string;
  status: string;
  createdAt?: string;
}

export interface UpdateProfilePayload {
  displayName?: string;
  bio?: string;
  phoneNumber?: string;
}

export interface ChangePasswordPayload {
  oldPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface AvatarUploadResponse {
  avatarUrl: string;
  filename?: string;
  fileSize?: number;
  contentType?: string;
}

/**
 * Lấy thông tin hồ sơ cá nhân của người dùng đang đăng nhập.
 */
export async function getProfile(): Promise<UserProfile> {
  try {
    const res: any = await fetchWithAuth('/api/v1/users/profile');
    return res?.data || res;
  } catch {
    const res: any = await fetchWithAuth('/api/v1/auth/me');
    return res?.data || res;
  }
}

/**
 * Cập nhật tên hiển thị, tiểu sử, số điện thoại.
 */
export async function updateProfile(payload: UpdateProfilePayload): Promise<UserProfile> {
  const res: any = await fetchWithAuth('/api/v1/users/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  return res?.data || res;
}

/**
 * Đổi mật khẩu tài khoản.
 */
export async function changePassword(payload: ChangePasswordPayload): Promise<string> {
  const res: any = await fetchWithAuth('/api/v1/users/password', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  return res?.message || 'Đổi mật khẩu thành công';
}

/**
 * Tải lên ảnh đại diện (JPG, PNG, WebP tối đa 5MB).
 * Backend UserController yêu cầu request param 'avatar'.
 */
export async function uploadAvatar(file: File): Promise<AvatarUploadResponse> {
  const formData = new FormData();
  formData.append('avatar', file);

  const res: any = await fetchWithAuth('/api/v1/users/avatar', {
    method: 'POST',
    body: formData
  });
  return res?.data || res;
}
