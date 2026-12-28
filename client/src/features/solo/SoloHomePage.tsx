import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GAME_MODE_CONFIG, type GameMode } from '@shared/contracts';
import { ModeSelector } from '@/components/ModeSelector';
import { PixelAvatar } from '@/components/PixelAvatar';
import { PixelBackdrop } from '@/components/PixelBackdrop';
import { useAuthStore } from '@/features/auth/authStore';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';

export function SoloHomePage() {
  usePageTitle('Solo Play');
  const navigate = useNavigate();
  const { profile, fixtureMode } = useAuthStore();
  const [mode, setMode] = useState<GameMode>(
    import.meta.env.VITE_CODE_ROUNDS_ENABLED === 'false' ? 'MCQ_ONLY' : 'MIX'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile) return null;

  const handleStartSolo = async () => {
    setBusy(true);
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        navigate('/solo/fixture-solo');
        return;
      }
      const s = await api.post<{ sessionId: string }>('/solo/start', { mode });
      navigate(`/solo/${s.sessionId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start solo session');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[760px] mx-auto px-4 py-12 flex flex-col gap-8">
      <PixelBackdrop />
      <section className="card card-pixel p-6 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <PixelAvatar seed={profile.id} size={48} />
          <div>
            <div className="text-[20px] font-bold text-ink">{profile.username}</div>
            <div className="text-[14px] text-muted">
              Tier: <span className="text-info font-bold">{profile.tier}</span> · Language: {profile.selectedLanguage}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[28px] font-bold text-action tabular-nums">{profile.totalXp} XP</div>
          <div className="text-[14px] text-muted">Streak: {profile.streak}d</div>
        </div>
      </section>

      <section className="card card-pixel-lg p-6 flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1
            className="text-[28px] sm:text-[32px] text-info leading-none"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            SOLO QUICK PLAY
          </h1>
          <p className="text-[16px] text-ink leading-[1.6]">
            {GAME_MODE_CONFIG[mode].description} — earn XP in Java, C++, or Python.
          </p>
        </div>

        <ModeSelector value={mode} onChange={setMode} disabled={busy} />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[14px]">
          <div className="p-3 bg-raised/60 border border-line/50 rounded-[2px]">
            <div className="text-muted">MCQ</div>
            <div className="text-correct font-bold">+10 XP</div>
          </div>
          <div className="p-3 bg-raised/60 border border-line/50 rounded-[2px]">
            <div className="text-muted">Debugging</div>
            <div className="text-correct font-bold">+20 XP</div>
          </div>
          <div className="p-3 bg-raised/60 border border-line/50 rounded-[2px]">
            <div className="text-muted">Partial Code</div>
            <div className="text-correct font-bold">+25 XP</div>
          </div>
        </div>

        {error && <p className="text-[14px] text-wrong">{error}</p>}

        <div>
          <button
            type="button"
            className="btn btn-main w-full sm:w-auto"
            disabled={busy}
            onClick={handleStartSolo}
          >
            {busy ? 'Starting...' : 'Start Solo Run'}
          </button>
        </div>
      </section>
    </div>
  );
}
