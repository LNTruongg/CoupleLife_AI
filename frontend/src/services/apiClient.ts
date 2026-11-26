/**
 * Central API Client for Couple Assistant Frontend.
 *
 * Security Architecture:
 * - Access Token is stored strictly IN MEMORY (never in localStorage or sessionStorage).
 * - Refresh Token is managed via HttpOnly, SameSite=Lax Cookie.
 * - Single-flight refresh queue: when multiple 401s occur concurrently,
 *   only ONE refresh request is dispatched; all waiting requests await its resolution.
 * - Multi-tab coordination via BroadcastChannel('couple_auth_channel') ensures
 *   token rotation doesn't trigger RFC 9700 replay defense when multiple tabs are open.
 */

export interface ApiResponse<T> {
  status: string;
  message?: string;
  data: T;
}

export class ApiError extends Error {
  status: number;
  errorCode?: string;
  details?: unknown;

  constructor(message: string, status: number, errorCode?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = errorCode;
    this.details = details;
  }
}

// In-memory token storage (XSS Safe)
let memoryAccessToken: string | null = null;
let tokenExpiresAt: number | null = null;

export function getAccessToken(): string | null {
  return memoryAccessToken;
}

export function setAccessToken(token: string | null, expiresInSeconds?: number): void {
  memoryAccessToken = token;
  if (token && expiresInSeconds) {
    tokenExpiresAt = Date.now() + expiresInSeconds * 1000;
  } else {
    tokenExpiresAt = null;
  }
}

export function clearAccessToken(): void {
  memoryAccessToken = null;
  tokenExpiresAt = null;
}

// Cross-tab broadcast channel
const authChannel = typeof window !== 'undefined' && 'BroadcastChannel' in window
  ? new BroadcastChannel('couple_auth_channel')
  : null;

// Auth event listener callback
type AuthEventListener = (event: { type: 'LOGIN' | 'LOGOUT' | 'REFRESH'; token?: string | null }) => void;
const authListeners: Set<AuthEventListener> = new Set();

export function onAuthEvent(listener: AuthEventListener): () => void {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

function notifyAuthListeners(event: { type: 'LOGIN' | 'LOGOUT' | 'REFRESH'; token?: string | null }) {
  authListeners.forEach((l) => l(event));
}

// Broadcast across browser tabs
if (authChannel) {
  authChannel.onmessage = (event) => {
    const data = event.data;
    if (data?.type === 'REFRESH' && data.token) {
      memoryAccessToken = data.token;
      notifyAuthListeners({ type: 'REFRESH', token: data.token });
    } else if (data?.type === 'LOGOUT') {
      clearAccessToken();
      notifyAuthListeners({ type: 'LOGOUT' });
    } else if (data?.type === 'LOGIN' && data.token) {
      memoryAccessToken = data.token;
      notifyAuthListeners({ type: 'LOGIN', token: data.token });
    }
  };
}

// Single-flight refresh mutex/promise
let refreshPromise: Promise<string | null> | null = null;

/**
 * Perform Refresh Token rotation with single-flight locking and cross-tab notification.
 */
export async function refreshAccessToken(): Promise<string | null> {
  // If a refresh is already in-flight, return the active promise
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        // HttpOnly cookie 'refreshToken' is sent automatically with credentials: 'include'
        credentials: 'include',
        body: JSON.stringify({})
      });

      if (!response.ok) {
        clearAccessToken();
        authChannel?.postMessage({ type: 'LOGOUT' });
        notifyAuthListeners({ type: 'LOGOUT' });
        return null;
      }

      const body = await response.json();
      const authData = body?.data || body;
      const newAccessToken = authData?.accessToken || authData?.access_token || body?.access_token;
      const expiresIn = authData?.expiresIn || authData?.expires_in || body?.expires_in;

      if (newAccessToken) {
        setAccessToken(newAccessToken, expiresIn);
        authChannel?.postMessage({ type: 'REFRESH', token: newAccessToken });
        notifyAuthListeners({ type: 'REFRESH', token: newAccessToken });
        return newAccessToken;
      }

      clearAccessToken();
      return null;
    } catch {
      clearAccessToken();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * Core authenticated fetch with automatic 401 refresh & retry.
 */
export async function fetchWithAuth<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');

  if (memoryAccessToken) {
    headers.set('Authorization', `Bearer ${memoryAccessToken}`);
  }

  // Ensure cookies are included for HttpOnly refresh cookie
  const fetchOptions: RequestInit = {
    ...options,
    headers,
    credentials: 'include'
  };

  let response: Response;
  try {
    response = await fetch(url, fetchOptions);
  } catch {
    throw new ApiError(
      'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và đảm bảo backend đang hoạt động.',
      0,
      'NETWORK_DISCONNECTED'
    );
  }

  // If 401 Unauthorized, attempt transparent token refresh once
  if (response.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      try {
        response = await fetch(url, {
          ...options,
          headers,
          credentials: 'include'
        });
      } catch {
        throw new ApiError(
          'Mất kết nối máy chủ khi thực hiện lại yêu cầu.',
          0,
          'NETWORK_DISCONNECTED'
        );
      }
    }
  }

  if (!response.ok) {
    let errorData: any = {};
    try {
      errorData = await response.json();
    } catch {
      // Non-JSON response
    }

    const message =
      errorData?.message ||
      (typeof errorData?.detail === 'string' ? errorData.detail : null) ||
      `Yêu cầu không thành công (${response.status})`;
    const errorCode = errorData?.errorCode || (response.status === 403 ? 'FORBIDDEN' : 'API_ERROR');
    throw new ApiError(message, response.status, errorCode, errorData?.details);
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return null as unknown as T;
  }

  return response.json();
}

