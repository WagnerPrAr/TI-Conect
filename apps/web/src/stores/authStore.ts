import { create } from 'zustand';
import { useThemeStore, type ThemeId } from './themeStore';

export interface OrganizationProfile {
  id: number;
  name: string;
  slug: string;
  plan: string;
  defaultTheme: string;
  preventiveThreshold: number;
  onboardingDone: boolean;
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: 'USER' | 'TECH' | 'SUPERVISOR' | 'ADMIN';
  shift: string;
  sector: string;
  organizationId?: number;
  organization?: OrganizationProfile;
}

export interface RegisterOrganizationPayload {
  organizationName: string;
  adminName: string;
  email: string;
  password: string;
  plan: 'STARTER' | 'PRO' | 'ENTERPRISE';
}

interface AuthState {
  token: string | null;
  user: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  registerOrganization: (payload: RegisterOrganizationPayload) => Promise<void>;
  setOrganization: (org: OrganizationProfile) => void;
  logout: () => void;
}

const TOKEN_KEY = 'ti-conect:token';
const USER_KEY = 'ti-conect:user';

function loadUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

function applyOrgThemeIfPresent(user: UserProfile | null) {
  const theme = user?.organization?.defaultTheme;
  if (theme === 'indigo' || theme === 'navy' || theme === 'graphite' || theme === 'teal') {
    useThemeStore.getState().setTheme(theme as ThemeId);
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: localStorage.getItem(TOKEN_KEY),
  user: loadUser(),
  loading: false,

  login: async (email, password) => {
    set({ loading: true });
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Falha ao autenticar.');
      }

      localStorage.setItem(TOKEN_KEY, data.token);
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      applyOrgThemeIfPresent(data.user);
      set({ token: data.token, user: data.user, loading: false });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  registerOrganization: async (payload) => {
    set({ loading: true });
    try {
      const res = await fetch('/api/auth/register-organization', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Falha ao cadastrar empresa.');
      }

      localStorage.setItem(TOKEN_KEY, data.token);
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      applyOrgThemeIfPresent(data.user);
      set({ token: data.token, user: data.user, loading: false });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  setOrganization: (org) => {
    const current = get().user;
    if (!current) return;
    const updatedUser: UserProfile = { ...current, organization: org, organizationId: org.id };
    localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
    set({ user: updatedUser });
  },

  logout: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    set({ token: null, user: null });
  },
}));
