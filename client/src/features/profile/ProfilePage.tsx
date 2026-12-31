import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  UsernameSchema,
  type ActivityHeatmap as ActivityHeatmapData,
  type Language,
  type UserProfile,
} from '@shared/contracts';
import { ActivityHeatmap } from '@/components/ActivityHeatmap';
import { LobbyDropdown, type DropdownOption } from '@/components/LobbyDropdown';
import { PixelAvatar } from '@/components/PixelAvatar';
import { PixelBackdrop } from '@/components/PixelBackdrop';
import { useAuthStore } from '@/features/auth/authStore';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';

const LANGUAGE_OPTIONS: Array<DropdownOption<Language>> = [
  { value: 'JAVA', title: 'JAVA', subtitle: 'JDK 21 · Default Arena Runtime' },
  { value: 'CPP', title: 'C++', subtitle: 'GCC · Fast STL Execution' },
  { value: 'PYTHON', title: 'PYTHON', subtitle: 'CPython 3 · Rapid Scripting' },
];

export function ProfilePage() {
  const navigate = useNavigate();
  const { profile, fixtureMode, refreshProfile, logout } = useAuthStore();
  usePageTitle(profile?.username ?? 'Profile');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [language, setLanguage] = useState<Language>(profile?.selectedLanguage ?? 'JAVA');
  const [openMenu, setOpenMenu] = useState<'desktop-lang' | 'mobile-lang' | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: heatmapData, isLoading: heatmapLoading } = useQuery({
    queryKey: ['activity-heatmap', profile?.id],
    queryFn: () => api.get<ActivityHeatmapData>('/me/activity'),
    enabled: Boolean(profile && isBackendConfigured && !fixtureMode),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (profile) {
      setUsername(profile.username);
      setLanguage(profile.selectedLanguage);
    }
  }, [profile]);

  if (!profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = username.trim().toLowerCase();
    const parsed = UsernameSchema.safeParse(cleaned);
    if (!parsed.success) {
      setError('3-20 lowercase letters, numbers, or underscores only.');
      return;
    }

    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (!fixtureMode && isBackendConfigured) {
        const res = await api.patch<{ profile: UserProfile }>('/me', {
          username: parsed.data,
          selectedLanguage: language,
        });
        await refreshProfile();
        if (res.profile.username !== profile.username) {
          navigate(`/u/${res.profile.username}`, { replace: true });
        }
      }
      setMessage('✓ Saved');
      window.setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[1220px] mx-auto px-4 pt-6 pb-8 md:pt-8 md:pb-8 overflow-x-hidden flex flex-col gap-5">
      <PixelBackdrop />

      {/* =====================================================================
          DESKTOP & TABLET SPLIT PROFILE (md: and up)
      ===================================================================== */}
      <div className="hidden md:grid md:grid-cols-[240px_1fr] lg:grid-cols-[290px_1fr] gap-5 items-start">
        {/* Left Rail */}
        <aside className="card card-pixel-lg p-4 flex flex-col gap-5 relative z-20">
          {/* Vertical Player Card */}
          <div className="flex flex-col items-center text-center gap-3 pt-1">
            <PixelAvatar seed={profile.id} size={64} />
            <div className="min-w-0 w-full">
              <div className="text-[18px] font-bold text-ink truncate">{profile.username}</div>
              <div className="text-[12px] text-muted truncate mt-0.5">{profile.email}</div>
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px]">
                {profile.tier}
              </span>
              <span className="text-[12px] font-bold px-2 py-0.5 border border-action text-action rounded-[2px] tabular-nums">
                {profile.totalXp} XP
              </span>
            </div>
            <div className="w-full border-t border-line/40 pt-2 flex items-center justify-between text-[12px] text-muted">
              <span>Streak</span>
              <span className="text-ink font-bold">{profile.streak}d</span>
            </div>
          </div>

          {/* Profile Settings */}
          <form onSubmit={handleSave} className="border-t border-line/40 pt-4 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-bold text-muted uppercase tracking-wider">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                className="w-full px-3 py-2 bg-surface border border-line rounded-[2px] text-ink text-[14px] focus:border-info"
              />
              <span className="text-[11px] text-muted">
                3–20 lowercase letters, numbers, or underscores.
              </span>
            </div>

            <LobbyDropdown
              label="Preferred Language"
              value={language}
              options={LANGUAGE_OPTIONS}
              isOpen={openMenu === 'desktop-lang'}
              onToggle={() =>
                setOpenMenu((prev) => (prev === 'desktop-lang' ? null : 'desktop-lang'))
              }
              onClose={() => setOpenMenu(null)}
              onSelect={setLanguage}
              disabled={busy}
              direction="up"
            />

            {error && <p className="text-[13px] text-wrong">{error}</p>}

            <div className="flex flex-col gap-2">
              <button type="submit" className="btn btn-main w-full" disabled={busy}>
                {busy ? 'Saving...' : 'Save profile'}
              </button>
              {message && (
                <span className="text-[13px] font-bold text-correct text-center">{message}</span>
              )}
            </div>
          </form>
        </aside>

        {/* Right Stage */}
        <section className="flex flex-col gap-5 min-w-0">
          {/* Header Bar */}
          <div className="card card-pixel px-5 py-4 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <h1
                className="text-[24px] lg:text-[28px] text-action leading-none"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                PLAYER PROFILE
              </h1>
              <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px] tabular-nums">
                {profile.tier} · {profile.totalXp} XP
              </span>
            </div>
            <span className="text-[13px] text-muted">Last 26 weeks</span>
          </div>

          <ActivityHeatmap data={heatmapData} isLoading={heatmapLoading} />
        </section>
      </div>

      {/* =====================================================================
          MOBILE LAYOUT (< md, down to 320px)
      ===================================================================== */}
      <div className="md:hidden flex flex-col gap-4 pb-20">
        {/* 1. Compact Header Bar */}
        <div className="card card-pixel px-4 py-3 flex items-center justify-between gap-2 flex-wrap">
          <h1
            className="text-[20px] text-action leading-none"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            PLAYER PROFILE
          </h1>
          <span className="text-[12px] text-muted">26 weeks</span>
        </div>

        {/* 2. Compact Horizontal Player Card */}
        <section className="card card-pixel p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <PixelAvatar seed={profile.id} size={48} />
            <div className="min-w-0">
              <div className="text-[16px] font-bold text-ink truncate">{profile.username}</div>
              <div className="text-[12px] text-muted truncate">{profile.email}</div>
              <div className="text-[12px] text-info font-bold mt-0.5">{profile.tier}</div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[18px] font-bold text-action tabular-nums">{profile.totalXp} XP</div>
            <div className="text-[12px] text-muted">{profile.streak}d</div>
          </div>
        </section>

        {/* 3. Activity Log */}
        <ActivityHeatmap data={heatmapData} isLoading={heatmapLoading} />

        {/* 4. Settings Card */}
        <form onSubmit={handleSave} className="card card-pixel p-4 flex flex-col gap-4 relative z-20">
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-bold text-muted uppercase tracking-wider">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              className="w-full px-3 py-2 bg-surface border border-line rounded-[2px] text-ink text-[14px] focus:border-info"
            />
            <span className="text-[11px] text-muted">
              3–20 lowercase letters, numbers, or underscores.
            </span>
          </div>

          <LobbyDropdown
            label="Preferred Language"
            value={language}
            options={LANGUAGE_OPTIONS}
            isOpen={openMenu === 'mobile-lang'}
            onToggle={() =>
              setOpenMenu((prev) => (prev === 'mobile-lang' ? null : 'mobile-lang'))
            }
            onClose={() => setOpenMenu(null)}
            onSelect={setLanguage}
            disabled={busy}
            direction="up"
          />

          {error && <p className="text-[14px] text-wrong">{error}</p>}

          <button type="submit" className="btn btn-main w-full" disabled={busy}>
            {busy ? 'Saving...' : 'Save profile'}
          </button>
          {message && (
            <span className="text-[14px] font-bold text-correct text-center">{message}</span>
          )}
        </form>

        <button type="button" className="btn w-full" onClick={() => void logout()}>
          Sign out
        </button>
      </div>
    </div>
  );
}
