import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  login as apiLogin,
  register as apiRegister,
  logout as apiLogout,
  logoutAll as apiLogoutAll,
  LoginPayload,
  RegisterPayload
} from '../services/authApi';
import { getProfile, UserProfile } from '../services/profileApi';
import { refreshAccessToken, onAuthEvent, clearAccessToken } from '../services/apiClient';

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchUserProfile = useCallback(async () => {
    try {
      const profile = await getProfile();
      setUser(profile);
      setIsAuthenticated(true);
    } catch {
      setUser(null);
      setIsAuthenticated(false);
    }
  }, []);

  // Khôi phục phiên làm việc khi load ứng dụng qua HttpOnly Cookie
  useEffect(() => {
    let isMounted = true;

    async function initializeSession() {
      try {
        const token = await refreshAccessToken();
        if (token && isMounted) {
          await fetchUserProfile();
        } else if (isMounted) {
          setUser(null);
          setIsAuthenticated(false);
        }
      } catch {
        if (isMounted) {
          setUser(null);
          setIsAuthenticated(false);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    initializeSession();

    // Lắng nghe sự kiện đồng bộ giữa các tab trình duyệt
    const unsubscribe = onAuthEvent((event) => {
      if (event.type === 'LOGOUT') {
        setUser(null);
        setIsAuthenticated(false);
      } else if (event.type === 'LOGIN' || event.type === 'REFRESH') {
        fetchUserProfile();
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [fetchUserProfile]);

  const login = async (payload: LoginPayload) => {
    const authData = await apiLogin(payload);
    if (authData?.user) {
      setUser(authData.user as any);
      setIsAuthenticated(true);
    }
    await fetchUserProfile();
  };

  const register = async (payload: RegisterPayload) => {
    const authData = await apiRegister(payload);
    if (authData?.user) {
      setUser(authData.user as any);
      setIsAuthenticated(true);
    }
    await fetchUserProfile();
  };

  const logout = async () => {
    try {
      await apiLogout();
    } finally {
      clearAccessToken();
      setUser(null);
      setIsAuthenticated(false);
    }
  };

  const logoutAll = async () => {
    try {
      await apiLogoutAll();
    } finally {
      clearAccessToken();
      setUser(null);
      setIsAuthenticated(false);
    }
  };

  const refreshProfile = async () => {
    if (isAuthenticated) {
      await fetchUserProfile();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoading,
        login,
        register,
        logout,
        logoutAll,
        refreshProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

