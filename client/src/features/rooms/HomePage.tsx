import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
import { LobbyDropdown, type DropdownOption } from '@/components/LobbyDropdown';
import { PixelAvatar } from '@/components/PixelAvatar';
import { PixelBackdrop } from '@/components/PixelBackdrop';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuthStore } from '@/features/auth/authStore';

type PrimaryPlayMode = 'ARENA' | 'CHAMPIONSHIP' | 'SOLO';
type OpenMenuId = 'desktop-play' | 'desktop-format' | 'mobile-play' | 'mobile-format' | null;

const CODE_ROUNDS_ENABLED = import.meta.env.VITE_CODE_ROUNDS_ENABLED !== 'false';
const SUB_MODES: GameMode[] = CODE_ROUNDS_ENABLED
  ? ['MIX', 'MCQ_ONLY', 'CODE_ONLY']
  : ['MCQ_ONLY'];

const PRIMARY_MODES: Array<{
  id: PrimaryPlayMode;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'ARENA',
    title: 'ARENA',
    subtitle: '2–8P Standard Match',
  },
  {
    id: 'CHAMPIONSHIP',
    title: 'CHAMPIONSHIP',
    subtitle: '4 or 8P · 8→4→2→1',
  },
  {
    id: 'SOLO',
    title: 'SOLO',
    subtitle: 'Quick Play XP Run',
  },
];

function parsePlayModeParam(raw: string | null): PrimaryPlayMode | null {
  const val = raw?.trim().toLowerCase();
  if (val === 'solo') return 'SOLO';
  if (val === 'championship' || val === 'champ') return 'CHAMPIONSHIP';
  if (val === 'arena') return 'ARENA';
  return null;
}

export function HomePage() {
  usePageTitle('Play');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile, fixtureMode } = useAuthStore();
  const [playMode, setPlayMode] = useState<PrimaryPlayMode>(
    () => parsePlayModeParam(searchParams.get('mode')) ?? 'ARENA'
  );

  useEffect(() => {
    const parsed = parsePlayModeParam(searchParams.get('mode'));
    if (parsed) {
      setPlayMode(parsed);
    }
  }, [searchParams]);
  const [mode, setMode] = useState<GameMode>(CODE_ROUNDS_ENABLED ? 'MIX' : 'MCQ_ONLY');
  const [openMenu, setOpenMenu] = useState<OpenMenuId>(null);
  const [codeChars, setCodeChars] = useState<string[]>(Array(ROOM_CODE_LENGTH).fill(''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const desktopInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const mobileInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const { data: activeData } = useQuery({
    queryKey: ['active-match'],
    queryFn: () => api.get<{ matchId: string | null }>('/matches/active'),
    enabled: Boolean(profile && isBackendConfigured && !fixtureMode),
    refetchInterval: 15_000,
  });

  const activeFormat: RoomFormat = playMode === 'CHAMPIONSHIP' ? 'CHAMPIONSHIP' : 'STANDARD';

  const handleCreateRoom = async () => {
    setBusy(true);
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        navigate(`/room/${FIXTURE_ROOM.roomCode}`);
        return;
      }
      const room = await api.post<RoomSnapshot>('/rooms', {
        name: activeFormat === 'CHAMPIONSHIP' ? 'Championship Arena' : 'Battle Room',
        maxPlayers: 8,
        format: activeFormat,
        mode,
      });
      navigate(`/room/${room.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create room');
    } finally {
      setBusy(false);
    }
  };

  const handleStartSolo = async () => {
    setBusy(true);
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

  const handlePrimaryAction = () => {
    if (playMode === 'SOLO') {
      void handleStartSolo();
    } else {
      void handleCreateRoom();
    }
  };

  const handleBoxChange = (
    idx: number,
    val: string,
    refs: React.MutableRefObject<Array<HTMLInputElement | null>>
  ) => {
    const clean = val.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(-1);
    const next = [...codeChars];
    next[idx] = clean;
    setCodeChars(next);
    if (clean && idx < ROOM_CODE_LENGTH - 1) {
      refs.current[idx + 1]?.focus();
    }
  };

  const handleBoxKeyDown = (
    idx: number,
    e: React.KeyboardEvent<HTMLInputElement>,
    refs: React.MutableRefObject<Array<HTMLInputElement | null>>
  ) => {
    if (e.key === 'Backspace' && !codeChars[idx] && idx > 0) {
      refs.current[idx - 1]?.focus();
    }
    if (e.key === 'Enter') {
      void handleJoin();
    }
  };

  if (!profile) return null;

  const primaryCtaLabel =
    playMode === 'CHAMPIONSHIP'
      ? 'Create championship'
      : playMode === 'SOLO'
        ? 'Start Solo Run'
        : 'Create room';

  const seatTotal = 8;
  const openSeats = seatTotal - 1;
  const modeMeta = GAME_MODE_CONFIG[mode];

  const primaryModeOptions: Array<DropdownOption<PrimaryPlayMode>> = PRIMARY_MODES.map((pm) => ({
    value: pm.id,
    title: pm.title,
    subtitle: pm.subtitle,
  }));

  const subModeOptions: Array<DropdownOption<GameMode>> = SUB_MODES.map((m) => ({
    value: m,
    title: GAME_MODE_CONFIG[m].label,
    subtitle: GAME_MODE_CONFIG[m].description,
  }));

  return (
    <div className="max-w-[1220px] mx-auto px-4 py-6 md:py-8 overflow-x-hidden flex flex-col gap-5">
      <PixelBackdrop />

      {/* Active match rejoin banner */}
      {activeData?.matchId && (
        <div className="card card-pixel p-4 border-info flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="font-bold text-info">Match in progress</p>
            <p className="text-[14px] text-muted">You have an active battle waiting.</p>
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

      {/* =====================================================================
          DESKTOP & TABLET SPLIT LOBBY (md: and up)
      ===================================================================== */}
      <div className="hidden md:grid md:grid-cols-[240px_1fr] lg:grid-cols-[290px_1fr] gap-5 items-start">
        {/* Left Rail */}
        <aside className="card card-pixel-lg p-4 flex flex-col gap-5 relative z-20">
          <LobbyDropdown
            label="Play Mode"
            value={playMode}
            options={primaryModeOptions}
            isOpen={openMenu === 'desktop-play'}
            onToggle={() =>
              setOpenMenu((prev) => (prev === 'desktop-play' ? null : 'desktop-play'))
            }
            onClose={() => setOpenMenu(null)}
            onSelect={setPlayMode}
            disabled={busy}
            displayTitle
          />

          <div className="border-t border-line/40 pt-4">
            <LobbyDropdown
              label="Question Format"
              value={mode}
              options={subModeOptions}
              isOpen={openMenu === 'desktop-format'}
              onToggle={() =>
                setOpenMenu((prev) => (prev === 'desktop-format' ? null : 'desktop-format'))
              }
              onClose={() => setOpenMenu(null)}
              onSelect={setMode}
              disabled={busy}
            />
          </div>

          {/* Join With Code (ARENA / CHAMPIONSHIP only) */}
          {playMode !== 'SOLO' && (
            <div className="border-t border-line/40 pt-4 flex flex-col gap-2.5">
              <label className="text-[12px] font-bold text-muted uppercase tracking-wider">
                Join With Code
              </label>
              <div className="grid grid-cols-6 gap-1.5">
                {codeChars.map((ch, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      desktopInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="text"
                    maxLength={1}
                    value={ch}
                    onChange={(e) => handleBoxChange(idx, e.target.value, desktopInputRefs)}
                    onKeyDown={(e) => handleBoxKeyDown(idx, e, desktopInputRefs)}
                    aria-label={`Room code character ${idx + 1}`}
                    className="min-w-0 w-full aspect-square text-center text-[16px] font-bold bg-surface border border-line rounded-[2px] text-ink uppercase focus:border-info"
                  />
                ))}
              </div>
              <button
                type="button"
                className="btn w-full py-2 text-[14px]"
                disabled={busy || codeChars.some((c) => !c)}
                onClick={() => void handleJoin()}
              >
                Join room
              </button>
            </div>
          )}
        </aside>

        {/* Right Stage */}
        <section className="flex flex-col gap-5 min-w-0">
          {/* Stage Header */}
          <div className="card card-pixel px-5 py-4 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <h1
                className="text-[24px] lg:text-[28px] text-action leading-none"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {playMode === 'CHAMPIONSHIP'
                  ? 'CHAMPIONSHIP'
                  : playMode === 'SOLO'
                    ? 'SOLO LOADOUT'
                    : 'PLAY ARENA'}
              </h1>
              <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px]">
                {modeMeta.label}
              </span>
            </div>
            <div className="text-[13px] font-bold text-muted tabular-nums">
              {playMode === 'SOLO'
                ? `${modeMeta.totalRounds} Rounds · Solo`
                : playMode === 'CHAMPIONSHIP'
                  ? '1 / 8 Squad Preview (4 or 8P)'
                  : '1 / 8 Squad Preview (2–8P)'}
            </div>
          </div>

          {/* Squad Stage (ARENA / CHAMPIONSHIP) OR Loadout & Run Preview (SOLO) */}
          {playMode === 'SOLO' ? (
            <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4 items-stretch">
              {/* Vertical Player Card */}
              <div className="card card-pixel p-5 border-info flex flex-col items-center justify-between text-center gap-4">
                <div className="flex flex-col items-center gap-3">
                  <PixelAvatar seed={profile.id} size={64} />
                  <div>
                    <div className="text-[18px] font-bold text-ink">{profile.username}</div>
                    <div className="text-[13px] text-info font-bold">{profile.tier}</div>
                  </div>
                </div>
                <div className="w-full border-t border-line/40 pt-3 flex items-center justify-between text-[13px]">
                  <span className="text-action font-bold tabular-nums">{profile.totalXp} XP</span>
                  <span className="text-muted">Streak {profile.streak}d</span>
                </div>
              </div>

              {/* Run Preview Card */}
              <div className="card card-pixel p-5 flex flex-col justify-between gap-5">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <div className="text-[12px] font-bold text-muted uppercase tracking-wider">
                      Run Preview
                    </div>
                    <div className="text-[18px] font-bold text-ink mt-1">{modeMeta.label}</div>
                    <p className="text-[14px] text-muted mt-1">{modeMeta.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-bold px-2.5 py-1 border border-info text-info bg-raised rounded-[2px]">
                      {profile.selectedLanguage}
                    </span>
                    <Link
                      to={`/u/${profile.username}`}
                      className="text-[12px] text-muted hover:text-info underline"
                    >
                      Change
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-[13px]">
                  <div className="p-3 bg-raised/60 border border-line/50 rounded-[2px]">
                    <div className="text-muted">MCQ</div>
                    <div className="text-correct font-bold">+10 XP</div>
                  </div>
                  <div className="p-3 bg-raised/60 border border-line/50 rounded-[2px]">
                    <div className="text-muted">Debug</div>
                    <div className="text-correct font-bold">+20 XP</div>
                  </div>
                  <div className="p-3 bg-raised/60 border border-line/50 rounded-[2px]">
                    <div className="text-muted">Partial</div>
                    <div className="text-correct font-bold">+25 XP</div>
                  </div>
                </div>

                <div className="border-t border-line/40 pt-3 flex items-center justify-between text-[13px] text-muted">
                  <span>Current Streak: {profile.streak}d</span>
                  <span>Instant start · No lobby wait</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 auto-rows-fr gap-3">
              {/* Logged-in Player Vertical Banner */}
              <div className="card card-pixel p-3.5 border-info flex flex-col items-center justify-between text-center gap-2 h-full min-h-[172px]">
                <span className="text-[11px] font-bold px-2 py-0.5 border border-correct text-correct rounded-[2px]">
                  READY
                </span>
                <div className="flex flex-col items-center gap-1.5 min-w-0 w-full">
                  <PixelAvatar seed={profile.id} size={48} />
                  <div className="text-[14px] font-bold text-ink truncate max-w-full">
                    {profile.username}
                  </div>
                  <div className="text-[12px] text-info font-bold">{profile.tier}</div>
                </div>
                <div className="w-full border-t border-line/40 pt-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-action font-bold tabular-nums">{profile.totalXp} XP</span>
                  <span className="text-muted">{profile.streak}d</span>
                </div>
              </div>

              {/* Dashed Empty Seat Slots */}
              {Array.from({ length: openSeats }).map((_, idx) => (
                <div
                  key={idx}
                  className="border border-dashed border-line/60 bg-surface/60 rounded-[4px] p-4 flex flex-col items-center justify-center text-center gap-2 h-full min-h-[172px]"
                >
                  <span className="text-[20px] font-bold text-muted">+</span>
                  <span className="text-[12px] font-bold text-muted uppercase tracking-wider">
                    OPEN SEAT
                  </span>
                </div>
              ))}
            </div>
          )}

          {error && <p className="text-[14px] text-wrong">{error}</p>}

          {/* Bottom Primary Action Bar */}
          <div className="card card-pixel p-4 flex items-center justify-between gap-4 flex-wrap">
            <div className="text-[13px] text-muted">
              {playMode === 'SOLO'
                ? 'Launch solo practice immediately.'
                : playMode === 'CHAMPIONSHIP'
                  ? 'Create a lobby and invite 4 or 8 players.'
                  : 'Create a private room and share the 6-char code.'}
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              {fixtureMode && (
                <button
                  type="button"
                  className="btn text-[14px]"
                  onClick={() => navigate(`/match/${FIXTURE_MATCH_MCQ.matchId}`)}
                >
                  Preview Match UI
                </button>
              )}
              <button
                type="button"
                className="btn btn-main"
                disabled={busy}
                onClick={handlePrimaryAction}
              >
                {primaryCtaLabel}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* =====================================================================
          MOBILE LAYOUT (< md, down to 320px)
      ===================================================================== */}
      <div className="md:hidden flex flex-col gap-4 pb-20">
        {/* 1. Stacked Custom Dropdowns */}
        <div className="card card-pixel p-4 flex flex-col gap-4 relative z-20">
          <LobbyDropdown
            label="Play Mode"
            value={playMode}
            options={primaryModeOptions}
            isOpen={openMenu === 'mobile-play'}
            onToggle={() =>
              setOpenMenu((prev) => (prev === 'mobile-play' ? null : 'mobile-play'))
            }
            onClose={() => setOpenMenu(null)}
            onSelect={setPlayMode}
            disabled={busy}
            displayTitle
          />

          <LobbyDropdown
            label="Question Format"
            value={mode}
            options={subModeOptions}
            isOpen={openMenu === 'mobile-format'}
            onToggle={() =>
              setOpenMenu((prev) => (prev === 'mobile-format' ? null : 'mobile-format'))
            }
            onClose={() => setOpenMenu(null)}
            onSelect={setMode}
            disabled={busy}
          />
        </div>

        {/* 2. Stage summary: Run Preview (SOLO) or Seat Summary (ARENA / CHAMP) */}
        {playMode === 'SOLO' ? (
          <section className="card card-pixel p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-info">{modeMeta.label}</span>
              <Link
                to={`/u/${profile.username}`}
                className="text-[12px] text-muted hover:text-info underline"
              >
                Lang: {profile.selectedLanguage}
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 text-[12px]">
              <div className="p-2 bg-raised/60 border border-line/50 rounded-[2px]">
                <div className="text-muted">MCQ</div>
                <div className="text-correct font-bold">+10 XP</div>
              </div>
              <div className="p-2 bg-raised/60 border border-line/50 rounded-[2px]">
                <div className="text-muted">Debug</div>
                <div className="text-correct font-bold">+20 XP</div>
              </div>
              <div className="p-2 bg-raised/60 border border-line/50 rounded-[2px]">
                <div className="text-muted">Partial</div>
                <div className="text-correct font-bold">+25 XP</div>
              </div>
            </div>
          </section>
        ) : (
          <section className="card card-pixel p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[14px] font-bold text-ink">
                {playMode === 'CHAMPIONSHIP' ? 'Championship Squad' : 'Battle Squad'}
              </div>
              <div className="text-[12px] text-muted">
                You (Ready) + {openSeats} Open Seats
              </div>
            </div>
            <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px] tabular-nums">
              1 / {seatTotal}
            </span>
          </section>
        )}

        {/* 3. Primary Yellow CTA */}
        <button
          type="button"
          className="btn btn-main w-full"
          disabled={busy}
          onClick={handlePrimaryAction}
        >
          {primaryCtaLabel}
        </button>

        {/* 4. Join with 6-character code (ARENA / CHAMPIONSHIP only) */}
        {playMode !== 'SOLO' && (
          <section className="card card-pixel p-4 flex flex-col gap-3">
            <label className="text-[12px] font-bold text-muted uppercase tracking-wider">
              Join with 6-character code
            </label>
            <div className="grid grid-cols-6 gap-1.5">
              {codeChars.map((ch, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    mobileInputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="text"
                  maxLength={1}
                  value={ch}
                  onChange={(e) => handleBoxChange(idx, e.target.value, mobileInputRefs)}
                  onKeyDown={(e) => handleBoxKeyDown(idx, e, mobileInputRefs)}
                  aria-label={`Room code character ${idx + 1}`}
                  className="min-w-0 w-full aspect-square text-center text-[18px] font-bold bg-surface border border-line rounded-[2px] text-ink uppercase focus:border-info"
                />
              ))}
            </div>
            <button
              type="button"
              className="btn w-full"
              disabled={busy || codeChars.some((c) => !c)}
              onClick={() => void handleJoin()}
            >
              Join room
            </button>
          </section>
        )}

        {error && <p className="text-[14px] text-wrong">{error}</p>}

        {/* 5. Compact Horizontal Player Card */}
        <section className="card card-pixel p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <PixelAvatar seed={profile.id} size={44} />
            <div className="min-w-0">
              <div className="text-[16px] font-bold text-ink truncate">{profile.username}</div>
              <div className="text-[12px] text-muted">
                <span className="text-info font-bold">{profile.tier}</span> · {profile.selectedLanguage}
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[18px] font-bold text-action tabular-nums">{profile.totalXp} XP</div>
            <div className="text-[12px] text-muted">{profile.streak}d</div>
          </div>
        </section>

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
  );
}
