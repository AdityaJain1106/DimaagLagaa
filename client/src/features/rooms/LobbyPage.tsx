import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import {
  GAME_MODE_CONFIG,
  MIN_ROOM_PLAYERS,
  type GameMode,
  type MatchSnapshot,
  type RoomFormat,
  type RoomSnapshot,
} from '@shared/contracts';
import { FIXTURE_MATCH_MCQ, FIXTURE_ROOM } from '@shared/fixtures';
import { LobbyDropdown, type DropdownOption } from '@/components/LobbyDropdown';
import { PixelAvatar } from '@/components/PixelAvatar';
import { PixelBackdrop } from '@/components/PixelBackdrop';
import { useAuthStore } from '@/features/auth/authStore';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';
import { subscribePrivateChannel } from '@/lib/supabase';

type OpenMenuId = 'desktop-format' | 'desktop-mode' | 'mobile-format' | 'mobile-mode' | null;

const CODE_ROUNDS_ENABLED = import.meta.env.VITE_CODE_ROUNDS_ENABLED !== 'false';
const SUB_MODES: GameMode[] = CODE_ROUNDS_ENABLED
  ? ['MIX', 'MCQ_ONLY', 'CODE_ONLY']
  : ['MCQ_ONLY'];

const FORMAT_OPTIONS: Array<DropdownOption<RoomFormat>> = [
  {
    value: 'STANDARD',
    title: 'STANDARD',
    subtitle: '2–8P · Points & speed bonus',
  },
  {
    value: 'CHAMPIONSHIP',
    title: 'CHAMPIONSHIP',
    subtitle: '4 or 8P · 8→4→2→1 elimination',
  },
];

export function LobbyPage() {
  const { code = '' } = useParams();
  usePageTitle(code ? `Lobby ${code.toUpperCase()}` : 'Lobby');
  const navigate = useNavigate();
  const { profile, fixtureMode } = useAuthStore();
  const [room, setRoom] = useState<RoomSnapshot | null>(
    fixtureMode || !isBackendConfigured ? FIXTURE_ROOM : null
  );
  const [openMenu, setOpenMenu] = useState<OpenMenuId>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (fixtureMode || !isBackendConfigured || !code) return;

    let active = true;
    const fetchRoom = () => {
      api
        .get<RoomSnapshot>(`/rooms/${code.toUpperCase()}`)
        .then((snap) => {
          if (!active) return;
          setRoom(snap);
          if (snap.activeMatchId) {
            navigate(`/match/${snap.activeMatchId}`, { replace: true });
          }
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : 'Failed to load room');
        });
    };

    fetchRoom();
    const pollId = window.setInterval(fetchRoom, 2000);

    const unsub = subscribePrivateChannel(`room:${code.toUpperCase()}`, {
      'room:state': (payload) => {
        const snap = payload as Partial<RoomSnapshot>;
        if (snap.activeMatchId) {
          navigate(`/match/${snap.activeMatchId}`, { replace: true });
          return;
        }
        if (snap.players) {
          setRoom(snap as RoomSnapshot);
        }
      },
    });

    return () => {
      active = false;
      window.clearInterval(pollId);
      unsub();
    };
  }, [code, fixtureMode, navigate]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(room?.roomCode ?? code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const me = room?.players.find((p) => p.id === profile?.id);
  const isHost = room?.hostId === profile?.id;
  const isChampionship = room?.format === 'CHAMPIONSHIP';
  const playerCount = room?.players.length ?? 0;
  const validCount = isChampionship
    ? playerCount === 4 || playerCount === 8
    : playerCount >= MIN_ROOM_PLAYERS;
  const allReady = validCount && Boolean(room?.players.every((p) => p.ready));

  const handleToggleReady = async () => {
    if (!room || !me) return;
    setBusy(true);
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        setRoom({
          ...room,
          players: room.players.map((p) =>
            p.id === me.id ? { ...p, ready: !p.ready } : p
          ),
        });
        return;
      }
      const updated = await api.post<RoomSnapshot>('/rooms/ready', {
        roomCode: room.roomCode,
        ready: !me.ready,
      });
      setRoom(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update ready state');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeMode = async (nextMode: GameMode) => {
    if (!room || !isHost || nextMode === room.mode) return;
    setBusy(true);
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        setRoom({ ...room, mode: nextMode });
        return;
      }
      const updated = await api.post<RoomSnapshot>('/rooms/mode', {
        roomCode: room.roomCode,
        mode: nextMode,
      });
      setRoom(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change mode');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeFormat = async (nextFormat: RoomFormat) => {
    if (!room || !isHost || nextFormat === (room.format ?? 'STANDARD')) return;
    setBusy(true);
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        setRoom({ ...room, format: nextFormat });
        return;
      }
      const updated = await api.post<RoomSnapshot>('/rooms/format', {
        roomCode: room.roomCode,
        format: nextFormat,
      });
      setRoom(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change format');
    } finally {
      setBusy(false);
    }
  };

  const handleStart = async () => {
    if (!room) return;
    setBusy(true);
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        navigate(`/match/${FIXTURE_MATCH_MCQ.matchId}`);
        return;
      }
      const match = await api.post<MatchSnapshot>('/matches/start', {
        roomCode: room.roomCode,
      });
      navigate(`/match/${match.matchId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start match');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!room) {
      navigate('/play');
      return;
    }
    if (!fixtureMode && isBackendConfigured) {
      await api.post(`/rooms/${room.roomCode}/leave`).catch(() => {});
    }
    navigate('/play');
  };

  if (error && !room) {
    return (
      <div className="max-w-[760px] mx-auto px-4 py-12 flex flex-col gap-4">
        <PixelBackdrop />
        <div className="card card-pixel p-6 border-wrong text-wrong">{error}</div>
        <button type="button" className="btn w-fit" onClick={() => navigate('/play')}>
          Back to Play Lobby
        </button>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="max-w-[760px] mx-auto px-4 py-12 text-muted">
        <PixelBackdrop />
        Loading lobby...
      </div>
    );
  }

  const currentMode = room.mode ?? 'MIX';
  const currentFormat = room.format ?? 'STANDARD';
  const modeLocked = !isHost || room.status !== 'WAITING';
  const emptySeats = Math.max(0, room.maxPlayers - room.players.length);

  const subModeOptions: Array<DropdownOption<GameMode>> = SUB_MODES.map((m) => ({
    value: m,
    title: GAME_MODE_CONFIG[m].label,
    subtitle: GAME_MODE_CONFIG[m].description,
  }));

  const statusHint = isChampionship && !validCount
    ? 'Need 4 or 8 players'
    : !allReady
      ? 'Waiting for players to ready up...'
      : isHost
        ? 'All players ready — launch when set.'
        : 'All players ready — waiting for host.';

  const renderSeatCards = (minHeightClass: string) => (
    <>
      {room.players.map((p) => (
        <div
          key={p.id}
          className={`card card-pixel p-3.5 flex flex-col items-center justify-between text-center gap-2 h-full ${minHeightClass} ${
            p.id === profile?.id ? 'border-info' : ''
          }`}
        >
          <span
            className={`text-[11px] font-bold px-2 py-0.5 border rounded-[2px] ${
              p.ready ? 'border-correct text-correct' : 'border-line text-muted'
            }`}
          >
            {p.ready ? 'READY' : 'NOT READY'}
          </span>

          <div className="flex flex-col items-center gap-1.5 min-w-0 w-full">
            <PixelAvatar seed={p.id} size={48} />
            <div className="text-[14px] font-bold text-ink truncate max-w-full">
              {p.username}
            </div>
            {p.isHost && (
              <span className="text-[11px] font-bold px-1.5 py-0.5 border border-action text-action rounded-[2px]">
                HOST
              </span>
            )}
          </div>

          <div className="w-full border-t border-line/40 pt-1.5 text-[11px] text-muted">
            {p.connected ? 'Connected' : 'Disconnected'}
          </div>
        </div>
      ))}

      {Array.from({ length: emptySeats }).map((_, idx) => (
        <div
          key={`empty-${idx}`}
          className={`border border-dashed border-line/60 bg-surface/60 rounded-[4px] p-4 flex flex-col items-center justify-center text-center gap-2 h-full ${minHeightClass}`}
        >
          <span className="text-[20px] font-bold text-muted">+</span>
          <span className="text-[12px] font-bold text-muted uppercase tracking-wider">
            OPEN SEAT
          </span>
        </div>
      ))}
    </>
  );

  return (
    <div className="max-w-[1220px] mx-auto px-4 py-6 md:py-8 overflow-x-hidden flex flex-col gap-5">
      <PixelBackdrop />

      {/* =====================================================================
          DESKTOP & TABLET SPLIT LOBBY (md: and up)
      ===================================================================== */}
      <div className="hidden md:grid md:grid-cols-[240px_1fr] lg:grid-cols-[290px_1fr] gap-5 items-start">
        {/* Left Rail */}
        <aside className="card card-pixel-lg p-4 flex flex-col gap-5 relative z-20">
          <LobbyDropdown
            label="Play Mode"
            value={currentFormat}
            options={FORMAT_OPTIONS}
            isOpen={openMenu === 'desktop-format'}
            onToggle={() =>
              setOpenMenu((prev) => (prev === 'desktop-format' ? null : 'desktop-format'))
            }
            onClose={() => setOpenMenu(null)}
            onSelect={(f) => void handleChangeFormat(f)}
            disabled={busy}
            locked={modeLocked}
            displayTitle
          />

          <div className="border-t border-line/40 pt-4">
            <LobbyDropdown
              label="Question Format"
              value={currentMode}
              options={subModeOptions}
              isOpen={openMenu === 'desktop-mode'}
              onToggle={() =>
                setOpenMenu((prev) => (prev === 'desktop-mode' ? null : 'desktop-mode'))
              }
              onClose={() => setOpenMenu(null)}
              onSelect={(m) => void handleChangeMode(m)}
              disabled={busy}
              locked={modeLocked}
            />
          </div>

          {/* Room Code Panel */}
          <div className="border-t border-line/40 pt-4 flex flex-col gap-3">
            <span className="text-[12px] font-bold text-muted uppercase tracking-wider">
              Room Code
            </span>
            <div
              className="text-[30px] lg:text-[34px] leading-none text-ink tracking-widest"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {room.roomCode}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn py-2 px-3 text-[13px]" onClick={handleCopy}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied!' : 'Copy'}
              </button>
              <button
                type="button"
                className="btn py-2 px-3 text-[13px] border-line hover:border-wrong hover:text-wrong"
                onClick={handleLeave}
              >
                Leave
              </button>
            </div>
          </div>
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
                {isChampionship ? 'CHAMPIONSHIP LOBBY' : 'ARENA LOBBY'}
              </h1>
              <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px]">
                {GAME_MODE_CONFIG[currentMode].label}
              </span>
            </div>
            <div className="text-[13px] font-bold text-muted tabular-nums">
              {room.players.length} / {room.maxPlayers} Players
            </div>
          </div>

          {/* 4x2 Vertical Player Card Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 auto-rows-fr gap-3">
            {renderSeatCards('min-h-[168px]')}
          </div>

          {error && <p className="text-[14px] text-wrong">{error}</p>}

          {/* Bottom Action Bar Card */}
          <div className="card card-pixel p-4 flex items-center justify-between gap-4 flex-wrap">
            <span
              className={`text-[13px] font-bold ${
                isChampionship && !validCount ? 'text-action' : 'text-muted'
              }`}
            >
              {statusHint}
            </span>
            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                className="btn"
                disabled={busy || !me}
                onClick={handleToggleReady}
              >
                {me?.ready ? 'Unready' : 'Mark Ready'}
              </button>
              {isHost && (
                <button
                  type="button"
                  className="btn btn-main"
                  disabled={busy || !allReady}
                  onClick={handleStart}
                >
                  {isChampionship ? 'Start Championship' : 'Start match'}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* =====================================================================
          MOBILE LAYOUT (< md, down to 320px)
      ===================================================================== */}
      <div className="md:hidden flex flex-col gap-4 pb-20">
        {/* 1. Compact Room Code Bar */}
        <section className="card card-pixel p-4 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="text-[11px] font-bold text-muted uppercase tracking-wider">
              {isChampionship ? 'Championship' : 'Arena'} · {room.players.length}/{room.maxPlayers}
            </div>
            <div
              className="text-[28px] leading-none text-ink tracking-widest mt-1"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {room.roomCode}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn py-2 px-3 text-[13px]" onClick={handleCopy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <button
              type="button"
              className="btn py-2 px-3 text-[13px] border-line hover:border-wrong hover:text-wrong"
              onClick={handleLeave}
            >
              Leave
            </button>
          </div>
        </section>

        {/* 2. Play Mode & Question Format Dropdowns */}
        <div className="card card-pixel p-4 flex flex-col gap-4 relative z-20">
          <LobbyDropdown
            label="Play Mode"
            value={currentFormat}
            options={FORMAT_OPTIONS}
            isOpen={openMenu === 'mobile-format'}
            onToggle={() =>
              setOpenMenu((prev) => (prev === 'mobile-format' ? null : 'mobile-format'))
            }
            onClose={() => setOpenMenu(null)}
            onSelect={(f) => void handleChangeFormat(f)}
            disabled={busy}
            locked={modeLocked}
            displayTitle
          />

          <LobbyDropdown
            label="Question Format"
            value={currentMode}
            options={subModeOptions}
            isOpen={openMenu === 'mobile-mode'}
            onToggle={() =>
              setOpenMenu((prev) => (prev === 'mobile-mode' ? null : 'mobile-mode'))
            }
            onClose={() => setOpenMenu(null)}
            onSelect={(m) => void handleChangeMode(m)}
            disabled={busy}
            locked={modeLocked}
          />
        </div>

        {/* 3. Uniform 2-Column Vertical Seat Grid */}
        <div className="grid grid-cols-2 auto-rows-fr gap-2.5">
          {renderSeatCards('min-h-[160px]')}
        </div>

        {error && <p className="text-[14px] text-wrong">{error}</p>}

        {/* 4. Bottom Action Bar Card */}
        <section className="card card-pixel p-4 flex flex-col gap-3">
          <span
            className={`text-[13px] font-bold ${
              isChampionship && !validCount ? 'text-action' : 'text-muted'
            }`}
          >
            {statusHint}
          </span>
          <button
            type="button"
            className="btn w-full"
            disabled={busy || !me}
            onClick={handleToggleReady}
          >
            {me?.ready ? 'Unready' : 'Mark Ready'}
          </button>
          {isHost && (
            <button
              type="button"
              className="btn btn-main w-full"
              disabled={busy || !allReady}
              onClick={handleStart}
            >
              {isChampionship ? 'Start Championship' : 'Start match'}
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
