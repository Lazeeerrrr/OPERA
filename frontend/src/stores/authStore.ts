import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  tenantId: string;
  roles: string[];
  permissions: string[];
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  setTokens: (p: { accessToken: string; refreshToken: string; user: AuthUser }) => void;
  logout: () => void;
  hasPermission: (perm: string) => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      setTokens: (p) => set({ accessToken: p.accessToken, refreshToken: p.refreshToken, user: p.user }),
      logout: () => set({ accessToken: null, refreshToken: null, user: null }),
      hasPermission: (perm) => get().user?.permissions.includes(perm) ?? false,
    }),
    { name: 'opera.auth' },
  ),
);
