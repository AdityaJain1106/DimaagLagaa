import { create } from 'zustand';
import type { UserProfile } from '@shared/contracts';
import { FIXTURE_USERS } from '@shared/fixtures';
import { api, isBackendConfigured } from '@/lib/api';
import { signOutUser, subscribeAuthState } from '@/lib/auth';
import { setRealtimeToken } from '@/lib/supabase';

interface AuthState {
  loading: boolean;
  firebaseSignedIn: boolean;
  profile: UserProfile | null;
  error: string | null;
  fixtureMode: boolean;
  init: () => () => void;
  refreshProfile: () => Promise<void>;
  enterFixturePreview: () => void;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  loading: true,
  firebaseSignedIn: false,
  profile: null,
  error: null,
  fixtureMode: false,

  init: () => {
    return subscribeAuthState(async (fbUser) => {
      if (!fbUser) {
        set({
          loading: false,
          firebaseSignedIn: false,
          profile: get().fixtureMode ? FIXTURE_USERS[0]! : null,
          error: null,
        });
        return;
      }

      set({ loading: true, firebaseSignedIn: true, error: null, fixtureMode: false });
      try {
        if (isBackendConfigured) {
          const data = await api.get<{ profile: UserProfile; realtimeToken: string | null }>('/me');
          setRealtimeToken(data.realtimeToken);
          set({ loading: false, profile: data.profile, error: null });
        } else {
          set({ loading: false, profile: FIXTURE_USERS[0]!, error: null });
        }
      } catch (err) {
        set({
          loading: false,
          profile: null,
          error: err instanceof Error ? err.message : 'Failed to load profile',
        });
      }
    });
  },

  refreshProfile: async () => {
    if (get().fixtureMode || !isBackendConfigured) return;
    const data = await api.get<{ profile: UserProfile; realtimeToken: string | null }>('/me');
    setRealtimeToken(data.realtimeToken);
    set({ profile: data.profile });
  },

  enterFixturePreview: () => {
    if (isBackendConfigured) return;
    set({ fixtureMode: true, profile: FIXTURE_USERS[0]!, loading: false, error: null });
  },

  logout: async () => {
    await signOutUser();
    set({ firebaseSignedIn: false, profile: null, fixtureMode: false, error: null });
  },
}));
