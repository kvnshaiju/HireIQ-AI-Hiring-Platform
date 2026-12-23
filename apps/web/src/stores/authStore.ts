import { create } from 'zustand';
import { authApi } from '../lib/api';
import type { User } from '../types';

// ── Read from localStorage synchronously at module load time ──────────────
function readStoredAuth(): { user: User | null; token: string | null; isAuthenticated: boolean } {
  try {
    const token = localStorage.getItem('hireiq_token');
    const userStr = localStorage.getItem('hireiq_user');
    if (token && userStr) {
      const user = JSON.parse(userStr) as User;
      return { user, token, isAuthenticated: true };
    }
  } catch {
    localStorage.removeItem('hireiq_token');
    localStorage.removeItem('hireiq_user');
  }
  return { user: null, token: null, isAuthenticated: false };
}

const storedAuth = readStoredAuth();

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (data: {
    email: string;
    password: string;
    fullName: string;
    role: string;
    orgName?: string;
  }) => Promise<void>;
  logout: () => void;
  loadFromStorage: () => void;
  refreshUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  // ── Initialize directly from localStorage — no flash, no redirect ──────
  user: storedAuth.user,
  token: storedAuth.token,
  isAuthenticated: storedAuth.isAuthenticated,
  isLoading: false,
  error: null,

  // Keep loadFromStorage for compatibility (now a no-op since we init above)
  loadFromStorage: () => {
    const auth = readStoredAuth();
    set({ user: auth.user, token: auth.token, isAuthenticated: auth.isAuthenticated });
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const { data } = await authApi.login(email, password);
      localStorage.setItem('hireiq_token', data.token);
      localStorage.setItem('hireiq_user', JSON.stringify(data.user));
      set({ user: data.user, token: data.token, isAuthenticated: true, isLoading: false });
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        'Login failed';
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  register: async (data) => {
    set({ isLoading: true, error: null });
    try {
      const { data: res } = await authApi.register(data);
      localStorage.setItem('hireiq_token', res.token);
      localStorage.setItem('hireiq_user', JSON.stringify(res.user));
      set({ user: res.user, token: res.token, isAuthenticated: true, isLoading: false });
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        'Registration failed';
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  logout: () => {
    localStorage.removeItem('hireiq_token');
    localStorage.removeItem('hireiq_user');
    set({ user: null, token: null, isAuthenticated: false });
  },

  // Refresh user data from server — fixes stale orgId in JWT
  refreshUser: async () => {
    try {
      const { data } = await authApi.me();
      localStorage.setItem('hireiq_user', JSON.stringify(data));
      set({ user: data });
    } catch {
      // If /me fails (expired token), log out
      localStorage.removeItem('hireiq_token');
      localStorage.removeItem('hireiq_user');
      set({ user: null, token: null, isAuthenticated: false });
    }
  },
}));
