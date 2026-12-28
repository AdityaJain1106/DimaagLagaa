import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UsernameSchema, type Language, type UserProfile } from '@shared/contracts';
import { PixelAvatar } from '@/components/PixelAvatar';
import { PixelBackdrop } from '@/components/PixelBackdrop';
import { useAuthStore } from '@/features/auth/authStore';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';

export function ProfilePage() {
  const navigate = useNavigate();
  const { profile, fixtureMode, refreshProfile, logout } = useAuthStore();
  usePageTitle(profile?.username ?? 'Profile');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [language, setLanguage] = useState<Language>(profile?.selectedLanguage ?? 'JAVA');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    <div className="max-w-[640px] mx-auto px-4 py-10 flex flex-col gap-6">
      <PixelBackdrop />
      <div className="card card-pixel p-6 flex items-center gap-4">
        <PixelAvatar seed={profile.id} size={56} />
        <div>
          <div className="text-[20px] font-bold">{profile.username}</div>
          <div className="text-[14px] text-muted">{profile.email}</div>
          <div className="text-[14px] text-info mt-1">
            {profile.tier} · {profile.totalXp} XP · Streak {profile.streak}d
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="card card-pixel-lg p-6 flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label className="text-[14px] font-bold text-muted uppercase">Username</label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            className="px-3 py-2 bg-surface border border-line rounded-[2px] text-ink focus:border-info"
          />
          <span className="text-[12px] text-muted">
            3–20 lowercase letters, numbers, or underscores.
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <label className="text-[14px] font-bold text-muted uppercase">Preferred Language</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as Language)}
            className="px-3 py-2 bg-surface border border-line rounded-[2px] text-ink focus:border-info"
          >
            <option value="JAVA">Java</option>
            <option value="CPP">C++</option>
            <option value="PYTHON">Python</option>
          </select>
        </div>

        {error && <p className="text-[14px] text-wrong">{error}</p>}
        <div className="flex items-center gap-4 flex-wrap">
          <button type="submit" className="btn btn-main w-fit" disabled={busy}>
            {busy ? 'Saving...' : 'Save profile'}
          </button>
          {message && <span className="text-[14px] font-bold text-correct">{message}</span>}
        </div>
      </form>

      <div className="md:hidden">
        <button type="button" className="btn w-full" onClick={() => void logout()}>
          Sign out
        </button>
      </div>
    </div>
  );
}
