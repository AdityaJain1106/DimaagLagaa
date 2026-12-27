import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  GAME_MODE_CONFIG,
  ROOM_CODE_LENGTH,
  RoomCodeSchema,
  type GameMode,
  type RoomSnapshot,
} from '@shared/contracts';
import { FIXTURE_MATCH_MCQ, FIXTURE_ROOM } from '@shared/fixtures';
import { PixelAvatar } from '@/components/PixelAvatar';
import { ModeShowcase } from '@/features/rooms/ModeShowcase';
import { useAuthStore } from '@/features/auth/authStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { api, isBackendConfigured } from '@/lib/api';

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Pick a Mode',
    body: 'Choose Mix (7Q), MCQ (10Q), or Code (5Q).',
  },
  {
    step: '02',
    title: 'Compete Live',
    body: 'Answer MCQs or submit code against the server clock.',
  },
  {
    step: '03',
    title: 'Earn XP & Climb',
    body: 'Fastest accurate solutions take the win and leaderboard spots.',
  },
] as const;

const SOLO_ACTION_LABELS: Record<GameMode, string> = {
  MIX: 'Start MIX Run',
  MCQ_ONLY: 'Start MCQ Run',
  CODE_ONLY: 'Start CODE Run',
};

const ARENA_ACTION_LABELS: Record<GameMode, string> = {
  MIX: 'Create MIX Room',
  MCQ_ONLY: 'Create MCQ Room',
  CODE_ONLY: 'Create CODE Room',
};

export function HomePage() {
  usePageTitle('Arena');
  const navigate = useNavigate();
  const { profile, fixtureMode } = useAuthStore();
  const [codeChars, setCodeChars] = useState<string[]>(Array(ROOM_CODE_LENGTH).fill(''));
  const [mode, setMode] = useState<GameMode>(
    import.meta.env.VITE_CODE_ROUNDS_ENABLED === 'false' ? 'MCQ_ONLY' : 'MIX'
  );
  const [busyAction, setBusyAction] = useState<'create' | 'join' | 'solo' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const { data: activeData } = useQuery({
    queryKey: ['active-match'],
    queryFn: () => api.get<{ matchId: string | null }>('/matches/active'),
    enabled: Boolean(profile && isBackendConfigured && !fixtureMode),
    refetchInterval: 15_000,
  });

  const busy = busyAction !== null;

  const handleCreateRoom = async () => {
    setBusyAction('create');
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        navigate(`/room/${FIXTURE_ROOM.roomCode}`);
        return;
      }
      const room = await api.post<RoomSnapshot>('/rooms', {
        name: 'Battle Room',
        maxPlayers: 8,
        mode,
      });
      navigate(`/room/${room.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create room');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoin = async (rawCode?: string) => {
    const joined = (rawCode ?? codeChars.join('')).toUpperCase().trim();
    const parsed = RoomCodeSchema.safeParse(joined);
    if (!parsed.success) {
      setError('Enter a valid 6-character room code (no I, O, 0, or 1).');
      return;
    }

    setBusyAction('join');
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
      setBusyAction(null);
    }
  };

  const handleStartSolo = async () => {
    setBusyAction('solo');
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        navigate('/solo/fixture-solo');
        return;
      }
      const session = await api.post<{ sessionId: string }>('/solo/start', { mode });
      navigate(`/solo/${session.sessionId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start solo session');
    } finally {
      setBusyAction(null);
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

  const handleBoxPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData
      .getData('text')
      .toUpperCase()
      .replace(/[^A-HJ-NP-Z2-9]/g, '')
      .slice(0, ROOM_CODE_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const next = Array(ROOM_CODE_LENGTH).fill('');
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i];
    }
    setCodeChars(next);
    const focusIdx = Math.min(pasted.length, ROOM_CODE_LENGTH - 1);
    inputRefs.current[focusIdx]?.focus();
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

  const selectedModeConfig = GAME_MODE_CONFIG[mode];

  return (
    <div className="max-w-[1040px] mx-auto px-4 py-8 sm:py-10 flex flex-col gap-10">
      {/* Active match rejoin banner */}
      {activeData?.matchId && (
        <div className="card p-4 border-info bg-raised/60 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="font-bold text-info">Match in progress</p>
            <p className="text-[14px] text-muted">
              You have an active battle waiting for your return.
            </p>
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

      {/* Hero + Player Strip */}
      <section className="card p-6 sm:p-8 flex flex-col gap-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="flex flex-col gap-4 max-w-[620px]">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold">
              <span className="px-2.5 py-1 rounded-[2px] border border-info text-info bg-raised">
                3 Game Modes
              </span>
              <span className="px-2.5 py-1 rounded-[2px] border border-correct text-correct bg-surface">
                Real-Time Battles
              </span>
              <span className="px-2.5 py-1 rounded-[2px] border border-action text-action bg-surface">
                Java · C++ · Python
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <h1
                className="text-[30px] sm:text-[40px] text-ink leading-[1.15] tracking-wide"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                BATTLE ARENA
              </h1>
              <p className="text-[16px] sm:text-[18px] text-ink leading-[1.55]">
                Code fast. Debug sharp. Outplay your lobby.
              </p>
            </div>
          </div>

          {/* Compact Player Card */}
          <div className="p-4 rounded-[4px] border border-line bg-raised/50 flex items-center justify-between gap-5 shrink-0">
            <div className="flex items-center gap-3">
              <PixelAvatar seed={profile.id} size={44} />
              <div>
                <div className="text-[16px] font-bold text-ink">{profile.username}</div>
                <div className="text-[13px] text-muted">
                  <span className="text-info font-bold">{profile.tier}</span> · {profile.selectedLanguage}
                </div>
              </div>
            </div>
            <div className="text-right border-l border-line/50 pl-4">
              <div className="text-[22px] font-bold text-action tabular-nums leading-tight">
                {profile.totalXp} XP
              </div>
              <div className="text-[12px] text-muted">Streak: {profile.streak}d</div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Game Mode Showcase & Selector */}
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-[20px] font-bold text-ink">Choose Your Mode</h2>
            <p className="text-[14px] text-muted">
              Select once — applies to both Battle Arena rooms and Solo Practice runs.
            </p>
          </div>
          <span className="text-[13px] text-info font-bold">
            Active: {selectedModeConfig.label}
          </span>
        </div>

        <ModeShowcase value={mode} onChange={setMode} disabled={busy} />
      </section>

      {/* Action Cards: Battle Arena vs Solo Practice */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Battle Arena Card */}
        <div className="card p-6 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[20px] font-bold text-ink">Battle Arena</h2>
              <span className="text-[12px] font-bold px-2 py-0.5 rounded-[2px] border border-line text-muted">
                2–8 Players
              </span>
            </div>
            <p className="text-[14px] text-muted leading-[1.5]">
              Host a private lobby in <span className="text-ink font-bold">{selectedModeConfig.shortLabel}</span> mode ({selectedModeConfig.totalRounds} rounds) or jump into a friend&apos;s room.
            </p>

            <div>
              <button
                type="button"
                className="btn btn-main w-full"
                disabled={busy}
                onClick={() => void handleCreateRoom()}
              >
                {busyAction === 'create' ? 'Creating Room...' : ARENA_ACTION_LABELS[mode]}
              </button>
            </div>
          </div>

          <div className="border-t border-line/40 pt-5 flex flex-col gap-3">
            <label className="text-[13px] font-bold text-muted uppercase tracking-wider">
              Join Room with 6-Char Code
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex gap-1.5 sm:gap-2">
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
                    onPaste={handleBoxPaste}
                    onKeyDown={(e) => handleBoxKeyDown(idx, e)}
                    aria-label={`Room code character ${idx + 1}`}
                    className="w-10 h-11 sm:w-11 sm:h-12 text-center text-[18px] sm:text-[20px] font-bold bg-surface border border-line rounded-[2px] text-ink uppercase focus:border-info"
                  />
                ))}
              </div>
              <button
                type="button"
                className="btn active:translate-y-[2px]"
                disabled={busy || codeChars.some((c) => !c)}
                onClick={() => void handleJoin()}
              >
                {busyAction === 'join' ? 'Joining...' : 'Join'}
              </button>
            </div>
          </div>
        </div>

        {/* Solo Practice Card */}
        <div className="card p-6 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[20px] font-bold text-ink">Solo Practice</h2>
              <span className="text-[12px] font-bold px-2 py-0.5 rounded-[2px] border border-info text-info">
                Instant · 1 Player
              </span>
            </div>
            <p className="text-[14px] text-muted leading-[1.5]">
              Grind <span className="text-ink font-bold">{selectedModeConfig.shortLabel}</span> rounds at your own pace with live judge feedback and instant XP rewards.
            </p>

            <div className="grid grid-cols-3 gap-2 text-[13px]">
              <div className="p-2.5 bg-raised/60 border border-line/50 rounded-[2px]">
                <div className="text-muted">MCQ</div>
                <div className="text-correct font-bold">+10 XP</div>
              </div>
              <div className="p-2.5 bg-raised/60 border border-line/50 rounded-[2px]">
                <div className="text-muted">Debug</div>
                <div className="text-correct font-bold">+20 XP</div>
              </div>
              <div className="p-2.5 bg-raised/60 border border-line/50 rounded-[2px]">
                <div className="text-muted">Partial</div>
                <div className="text-correct font-bold">+25 XP</div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <button
              type="button"
              className="btn border-info text-info hover:bg-raised active:translate-y-[2px] w-full"
              disabled={busy}
              onClick={() => void handleStartSolo()}
            >
              {busyAction === 'solo' ? 'Starting Run...' : SOLO_ACTION_LABELS[mode]}
            </button>

            {fixtureMode && (
              <button
                type="button"
                className="btn text-[14px] w-full"
                onClick={() => navigate(`/match/${FIXTURE_MATCH_MCQ.matchId}`)}
              >
                Preview Match UI (Fixtures)
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div className="card p-3 border-wrong text-[14px] text-wrong" role="alert">
          ✗ {error}
        </div>
      )}

      {/* How It Works Strip */}
      <section className="flex flex-col gap-4">
        <h2 className="text-[16px] font-bold text-muted uppercase tracking-wider">
          How It Works
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <div key={item.step} className="card p-4 flex items-start gap-3">
              <span className="text-[14px] font-bold text-action px-2 py-0.5 rounded-[2px] border border-action/60 bg-raised shrink-0">
                {item.step}
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="text-[15px] font-bold text-ink">{item.title}</h3>
                <p className="text-[13px] text-muted leading-[1.5]">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Secondary Highlights: Weekly Boss & Leaderboard */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          to="/weekly"
          className="card p-4 no-underline flex items-center justify-between gap-4 hover:bg-raised/70 active:translate-y-[2px] transition-transform duration-100"
        >
          <div className="flex flex-col gap-1">
            <span className="text-[12px] font-bold uppercase tracking-wider text-action">
              Weekly Boss
            </span>
            <span className="text-[16px] font-bold text-ink">
              2 Pure DSA Challenges
            </span>
            <span className="text-[13px] text-muted">
              Solve from scratch and rank on the speed leaderboard.
            </span>
          </div>
          <span className="text-[14px] font-bold text-info shrink-0">Enter →</span>
        </Link>

        <Link
          to="/leaderboard"
          className="card p-4 no-underline flex items-center justify-between gap-4 hover:bg-raised/70 active:translate-y-[2px] transition-transform duration-100"
        >
          <div className="flex flex-col gap-1">
            <span className="text-[12px] font-bold uppercase tracking-wider text-correct">
              Rankings
            </span>
            <span className="text-[16px] font-bold text-ink">
              Global XP Leaderboard
            </span>
            <span className="text-[13px] text-muted">
              Track tiers from Bronze to Diamond and top arena winners.
            </span>
          </div>
          <span className="text-[14px] font-bold text-info shrink-0">View →</span>
        </Link>
      </section>
    </div>
  );
}
