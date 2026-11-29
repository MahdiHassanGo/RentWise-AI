'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, ApiError, setClientCsrfToken } from '@/lib/api';
import type { UserProfile } from '@/lib/schemas';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  login: (email: string, password: string, totpCode?: string) => Promise<UserProfile>;
  register: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<{ user: UserProfile; devVerifyToken?: string }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ data: { user: UserProfile } }>('/auth/me');
      setUser(res.data.user);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string, totpCode?: string) => {
    const res = await apiFetch<{ data: { user: UserProfile; csrfToken: string } }>(
      '/auth/login',
      {
        method: 'POST',
        body: { email, password, ...(totpCode ? { totpCode } : {}) },
      },
    );
    setClientCsrfToken(res.data.csrfToken);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const register = useCallback(
    async (email: string, password: string, displayName: string) => {
      const res = await apiFetch<{
        data: { user: UserProfile; csrfToken: string; devVerifyToken?: string };
      }>('/auth/register', {
        method: 'POST',
        body: { email, password, displayName },
      });
      setClientCsrfToken(res.data.csrfToken);
      setUser(res.data.user);
      return { user: res.data.user, devVerifyToken: res.data.devVerifyToken };
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      setClientCsrfToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
