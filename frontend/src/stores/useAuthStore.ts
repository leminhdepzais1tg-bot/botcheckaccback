import { create } from 'zustand';
import { apiClient } from '@/services/api';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  role: string;
  permissions: string[];
  balance: number;
  currency: string;
  membershipName?: string;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  fetchCurrentUser: () => Promise<void>;
  refreshBalance: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: true,

  fetchCurrentUser: async () => {
    set({ isLoading: true });
    try {
      const { data } = await apiClient.get<{ user: AuthUser }>('/auth/me');
      set({ user: data.user, isLoading: false });
    } catch {
      set({ user: null, isLoading: false });
    }
  },

  refreshBalance: async () => {
    const currentUser = get().user;
    if (!currentUser) return;
    try {
      const { data } = await apiClient.get<{ balance: number; currency: string }>('/wallet/me');
      set({
        user: {
          ...currentUser,
          balance: data.balance,
          currency: data.currency,
        },
      });
    } catch {
      // Giữ nguyên trạng thái nếu lỗi mạng tạm thời
    }
  },

  logout: async () => {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      set({ user: null });
    }
  },
}));
