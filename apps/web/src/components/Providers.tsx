'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { UserRole } from '@marketsphere/shared';
import { apiRequest } from '@/lib/apiClient';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  sellerId?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { email: string; password: string; fullName: string; role?: 'customer' | 'seller' }) => Promise<void>;
  logout: () => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  aiOpen: boolean;
  setAiOpen: (open: boolean) => void;
  banner: string | null;
  setBanner: (msg: string | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const SESSION_KEY = 'marketsphere_auth_v1';

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside Providers');
  return ctx;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: process.env.NODE_ENV === 'test' ? false : 1,
          },
        },
      })
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV === 'test' || typeof window === 'undefined') return;
    try {
      const saved = window.sessionStorage.getItem(SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { user: AuthUser; token: string };
        if (parsed?.token && parsed?.user) {
          setToken(parsed.token);
          setUser(parsed.user);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  function persistSession(nextUser: AuthUser | null, nextToken: string | null) {
    if (process.env.NODE_ENV === 'test' || typeof window === 'undefined') return;
    try {
      if (nextUser && nextToken) {
        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ user: nextUser, token: nextToken }));
      } else {
        window.sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  async function login(email: string, password: string) {
    const res = await apiRequest<{ accessToken: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.data) {
      setToken(res.data.accessToken);
      setUser(res.data.user);
      persistSession(res.data.user, res.data.accessToken);
    }
  }

  async function register(input: { email: string; password: string; fullName: string; role?: 'customer' | 'seller' }) {
    const res = await apiRequest<{ accessToken: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    if (res.data) {
      setToken(res.data.accessToken);
      setUser(res.data.user);
      persistSession(res.data.user, res.data.accessToken);
    }
  }

  function logout() {
    setToken(null);
    setUser(null);
    persistSession(null, null);
    queryClient.clear();
  }

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{
          user,
          token,
          login,
          register,
          logout,
          cartOpen,
          setCartOpen,
          aiOpen,
          setAiOpen,
          banner,
          setBanner,
        }}
      >
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}
