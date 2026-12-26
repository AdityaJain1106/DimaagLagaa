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

const PROFILE_CACHE_KEY = 'dimaag:profile_cache';

function readCachedProfile(): UserProfile | null {
  try {
    const raw = window.sessionStorage.getItem(PROFILE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

function writeCachedProfile(profile: UserProfile | null) {
  try {
    if (profile) {
      window.sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
    } else {
      window.sessionStorage.removeItem(PROFILE_CACHE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

const initialCached = readCachedProfile();

export const useAuthStore = create<AuthState>((set, get) => ({
  loading: initialCached === null,
  firebaseSignedIn: initialCached !== null,
  profile: initialCached,
  error: null,
  fixtureMode: false,

  init: () => {
    return subscribeAuthState(async (fbUser) => {
      if (!fbUser) {
        writeCachedProfile(null);
        set({
          loading: false,
          firebaseSignedIn: false,
          profile: get().fixtureMode ? FIXTURE_USERS[0]! : null,
          error: null,
        });
        return;
      }

      if (!get().profile) {
        set({ loading: true, firebaseSignedIn: true, error: null, fixtureMode: false });
      }
      try {
        if (isBackendConfigured) {
          const data = await api.get<{ profile: UserProfile; realtimeToken: string | null }>('/me');
          setRealtimeToken(data.realtimeToken);
          writeCachedProfile(data.profile);
          set({ loading: false, profile: data.profile, error: null });
        } else {
          set({ loading: false, profile: FIXTURE_USERS[0]!, error: null });
        }
      } catch (err) {
        writeCachedProfile(null);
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
    writeCachedProfile(data.profile);
    set({ profile: data.profile });
  },

  enterFixturePreview: () => {
    if (isBackendConfigured) return;
    set({ fixtureMode: true, profile: FIXTURE_USERS[0]!, loading: false, error: null });
  },

  logout: async () => {
    await signOutUser();
    writeCachedProfile(null);
    set({ firebaseSignedIn: false, profile: null, fixtureMode: false, error: null });
  },
}));
