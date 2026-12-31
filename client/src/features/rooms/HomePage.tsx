import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  GAME_MODE_CONFIG,
  ROOM_CODE_LENGTH,
  RoomCodeSchema,
  type GameMode,
  type RoomFormat,
  type RoomSnapshot,
} from '@shared/contracts';
import { FIXTURE_MATCH_MCQ, FIXTURE_ROOM } from '@shared/fixtures';
import { ModeSelector } from '@/components/ModeSelector';
import { PixelAvatar } from '@/components/PixelAvatar';
import { PixelBackdrop } from '@/components/PixelBackdrop';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuthStore } from '@/features/auth/authStore';

export function HomePage() {
  usePageTitle('Arena');
  const navigate = useNavigate();
  const { profile, fixtureMode } = useAuthStore();
  const [codeChars, setCodeChars] = useState<string[]>(Array(ROOM_CODE_LENGTH).fill(''));
  const [format, setFormat] = useState<RoomFormat>('STANDARD');
  const [mode, setMode] = useState<GameMode>(
    import.meta.env.VITE_CODE_ROUNDS_ENABLED === 'false' ? 'MCQ_ONLY' : 'MIX'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const { data: activeData } = useQuery({
    queryKey: ['active-match'],
    queryFn: () => api.get<{ matchId: string | null }>('/matches/active'),
    enabled: Boolean(profile && isBackendConfigured && !fixtureMode),
    refetchInterval: 15_000,
  });

  const handleCreateRoom = async () => {
    setBusy(true);
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        navigate(`/room/${FIXTURE_ROOM.roomCode}`);
        return;
      }
      const room = await api.post<RoomSnapshot>('/rooms', {
        name: format === 'CHAMPIONSHIP' ? 'Championship Arena' : 'Battle Room',
        maxPlayers: 8,
        format,
        mode,
      });
      navigate(`/room/${room.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create room');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (rawCode?: string) => {
    const joined = (rawCode ?? codeChars.join('')).toUpperCase().trim();
    const parsed = RoomCodeSchema.safeParse(joined);
    if (!parsed.success) {
      setError('Enter a valid 6-character room code (no I, O, 0, or 1).');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        navigate(`/room/${parsed.data}`);
        return;
      }
      const room = await api.post<RoomSnapshot>('/rooms/join', { roomCode: parsed.data });
      navigate(`/room/${room.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room');
    } finally {
      setBusy(false);
    }
  };

  const handleBoxChange = (idx: number, val: string) => {
    const clean = val.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(-1);
    const next = [...codeChars];
    next[idx] = clean;
    setCodeChars(next);
    if (clean && idx < ROOM_CODE_LENGTH - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleBoxKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !codeChars[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
    if (e.key === 'Enter') {
      void handleJoin();
    }
  };

  if (!profile) return null;

  return (
    <div className="max-w-[760px] mx-auto px-4 py-12 flex flex-col gap-12">
      <PixelBackdrop />
      {/* Active match rejoin banner */}
      {activeData?.matchId && (
        <div className="card card-pixel p-4 border-info flex items-center justify-between gap-4">
          <div>
            <p className="font-bold text-info">Match in progress</p>
            <p className="text-[14px] text-muted">You have an active 7-round battle.</p>
          </div>
          <button
            type="button"
            className="btn border-info text-info"
            onClick={() => navigate(`/match/${activeData.matchId}`)}
          >
            Rejoin match
          </button>
        </div>
      )}

      {/* Player XP & Tier Card */}
      <section className="card card-pixel p-4 sm:p-6 flex items-center justify-between gap-4 flex-wrap">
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

      {/* Create & Join */}
      <section className="card card-pixel-lg p-4 sm:p-6 flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2
            className="text-[24px] sm:text-[28px] text-action leading-none"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            BATTLE ARENA
          </h2>
          <p className="text-[14px] text-muted">
            {format === 'CHAMPIONSHIP'
              ? '4 or 8 players · 8 → 4 → 2 → 1 single-elimination tournament'
              : `2–8 players · ${GAME_MODE_CONFIG[mode].description}`}
          </p>
        </div>

        {/* Format Toggle: Standard vs Championship */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Room format">
          <button
            type="button"
            disabled={busy}
            onClick={() => setFormat('STANDARD')}
            className={`p-3 text-left border rounded-[2px] flex flex-col gap-1 cursor-pointer ${
              format === 'STANDARD'
                ? 'border-info bg-raised text-ink'
                : 'border-line bg-surface text-ink hover:bg-raised/60'
            }`}
          >
            <span className={`text-[14px] font-bold ${format === 'STANDARD' ? 'text-info' : 'text-ink'}`}>
              STANDARD ARENA
            </span>
            <span className="text-[12px] text-muted">2–8 players · Points &amp; speed bonus</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setFormat('CHAMPIONSHIP')}
            className={`p-3 text-left border rounded-[2px] flex flex-col gap-1 cursor-pointer ${
              format === 'CHAMPIONSHIP'
                ? 'border-action bg-raised text-ink'
                : 'border-line bg-surface text-ink hover:bg-raised/60'
            }`}
          >
            <span className={`text-[14px] font-bold ${format === 'CHAMPIONSHIP' ? 'text-action' : 'text-ink'}`}>
              CHAMPIONSHIP
            </span>
            <span className="text-[12px] text-muted">4 or 8 players · Single elimination (8→4→2→1)</span>
          </button>
        </div>

        <ModeSelector value={mode} onChange={setMode} disabled={busy} />

        <button
          type="button"
          className="btn btn-main w-full sm:w-auto"
          disabled={busy}
          onClick={handleCreateRoom}
        >
          Create room
        </button>

        <div className="border-t border-line/40 pt-6 flex flex-col gap-4">
          <label className="text-[14px] font-bold text-muted uppercase tracking-wider">
            Join with 6-character code
          </label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="grid grid-cols-6 gap-1.5 sm:gap-2 w-full sm:w-auto">
              {codeChars.map((ch, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="text"
                  maxLength={1}
                  value={ch}
                  onChange={(e) => handleBoxChange(idx, e.target.value)}
                  onKeyDown={(e) => handleBoxKeyDown(idx, e)}
                  aria-label={`Room code character ${idx + 1}`}
                  className="min-w-0 w-full aspect-square max-w-[48px] sm:w-11 sm:h-12 sm:aspect-auto text-center text-[18px] sm:text-[20px] font-bold bg-surface border border-line rounded-[2px] text-ink uppercase focus:border-info"
                />
              ))}
            </div>
            <button
              type="button"
              className="btn w-full sm:w-auto"
              disabled={busy || codeChars.some((c) => !c)}
              onClick={() => void handleJoin()}
            >
              Join room
            </button>
          </div>
          {error && <p className="text-[14px] text-wrong">{error}</p>}
        </div>

        {fixtureMode && (
          <div className="border-t border-line/40 pt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn text-[14px]"
              onClick={() => navigate(`/match/${FIXTURE_MATCH_MCQ.matchId}`)}
            >
              Preview Match UI (Fixtures)
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
