import { create } from "zustand";
import { apiClient } from "@/lib/api-client";
import type { UserProfileDto } from "@/types/api";

interface AuthState {
  user: UserProfileDto | null;
  isInitialized: boolean;
  isLoading: boolean;
  fetchMe: () => Promise<UserProfileDto | null>;
  setUser: (user: UserProfileDto | null) => void;
  logout: () => Promise<void>;
}

let inFlightFetchMe: Promise<UserProfileDto | null> | null = null;

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isInitialized: false,
  isLoading: false,

  fetchMe: async () => {
    if (inFlightFetchMe) {
      return inFlightFetchMe;
    }

    set({ isLoading: true });
    inFlightFetchMe = apiClient
      .get<UserProfileDto>("/api/v1/auth/me")
      .then((profile) => {
        set({ user: profile ?? null, isInitialized: true, isLoading: false });
        return profile ?? null;
      })
      .catch(() => {
        set({ user: null, isInitialized: true, isLoading: false });
        return null;
      })
      .finally(() => {
        inFlightFetchMe = null;
      });

    return inFlightFetchMe;
  },

  setUser: (user) => set({ user, isInitialized: true, isLoading: false }),

  logout: async () => {
    set({ isLoading: true });
    try {
      await apiClient.post<void>("/api/v1/auth/logout");
    } catch {
      // Clear local session state even if server logout fails.
    } finally {
      set({ user: null, isInitialized: true, isLoading: false });
    }
  },
}));
