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
import { ModeSelector } from '@/components/ModeSelector';
import { PixelAvatar } from '@/components/PixelAvatar';
import { PixelBackdrop } from '@/components/PixelBackdrop';
import { useAuthStore } from '@/features/auth/authStore';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';
import { subscribePrivateChannel } from '@/lib/supabase';

export function LobbyPage() {
  const { code = '' } = useParams();
  usePageTitle(code ? `Lobby ${code.toUpperCase()}` : 'Lobby');
  const navigate = useNavigate();
  const { profile, fixtureMode } = useAuthStore();
  const [room, setRoom] = useState<RoomSnapshot | null>(
    fixtureMode || !isBackendConfigured ? FIXTURE_ROOM : null
  );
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
      navigate('/arena');
      return;
    }
    if (!fixtureMode && isBackendConfigured) {
      await api.post(`/rooms/${room.roomCode}/leave`).catch(() => {});
    }
    navigate('/arena');
  };

  if (error && !room) {
    return (
      <div className="max-w-[760px] mx-auto px-4 py-12 flex flex-col gap-4">
        <div className="card p-6 border-wrong text-wrong">{error}</div>
        <button type="button" className="btn w-fit" onClick={() => navigate('/arena')}>
          Back to Arena
        </button>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="max-w-[760px] mx-auto px-4 py-12 text-muted">Loading lobby...</div>
    );
  }

  const emptySeats = Math.max(0, room.maxPlayers - room.players.length);

  return (
    <div className="max-w-[900px] mx-auto px-4 py-10 flex flex-col gap-8">
      <PixelBackdrop />
      {/* Room code header */}
      <div className="card card-pixel-lg p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[14px] text-muted uppercase tracking-wider">Room code</span>
            {isChampionship && (
              <span className="text-[12px] font-bold px-2 py-0.5 border border-action text-action rounded-[2px]">
                CHAMPIONSHIP
              </span>
            )}
            <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px]">
              {GAME_MODE_CONFIG[room.mode ?? 'MIX'].label}
            </span>
            <span className="text-[12px] font-bold px-2 py-0.5 border border-line text-muted rounded-[2px] tabular-nums">
              {room.players.length} / {room.maxPlayers} Players
            </span>
          </div>
          <div
            className="text-[40px] sm:text-[48px] leading-none text-ink tracking-widest mt-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {room.roomCode}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" className="btn" onClick={handleCopy}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" className="btn" onClick={handleLeave}>
            Leave
          </button>
        </div>
      </div>

      {/* Host Mode Switcher */}
      {isHost && room.status === 'WAITING' && (
        <div className="card card-pixel p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[14px] font-bold text-muted uppercase tracking-wider">
              Tournament &amp; Mode (Host)
            </span>
            <span className="text-[13px] text-info font-bold">
              {isChampionship
                ? '4 or 8 players · Single elimination (8→4→2→1)'
                : GAME_MODE_CONFIG[room.mode ?? 'MIX'].description}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleChangeFormat('STANDARD')}
              className={`p-2 text-[13px] font-bold border rounded-[2px] cursor-pointer ${
                !isChampionship
                  ? 'border-info bg-raised text-info'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              Standard (2–8P)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleChangeFormat('CHAMPIONSHIP')}
              className={`p-2 text-[13px] font-bold border rounded-[2px] cursor-pointer ${
                isChampionship
                  ? 'border-action bg-raised text-action'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              Championship (4 or 8P)
            </button>
          </div>
          <ModeSelector
            value={room.mode ?? 'MIX'}
            onChange={(m) => void handleChangeMode(m)}
            disabled={busy}
          />
        </div>
      )}

      {/* Player grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {room.players.map((p) => (
          <div
            key={p.id}
            className={`card card-pixel p-4 flex items-center justify-between gap-4 ${
              p.id === profile?.id ? 'border-info' : ''
            }`}
          >
            <div className="flex items-center gap-3">
              <PixelAvatar seed={p.id} size={40} />
              <div>
                <div className="font-bold text-ink flex items-center gap-2">
                  <span>{p.username}</span>
                  {p.isHost && (
                    <span className="text-[12px] px-1.5 py-0.5 border border-action text-action rounded-[2px]">
                      HOST
                    </span>
                  )}
                </div>
                <div className="text-[14px] text-muted">
                  {p.connected ? 'Connected' : 'Disconnected'}
                </div>
              </div>
            </div>
            <div
              className={`text-[14px] font-bold ${
                p.ready ? 'text-correct' : 'text-muted'
              }`}
            >
              {p.ready ? '✓ Ready' : 'Not ready'}
            </div>
          </div>
        ))}

        {Array.from({ length: emptySeats }).map((_, idx) => (
          <div
            key={`empty-${idx}`}
            className="p-4 border border-dashed border-line/50 rounded-[4px] flex items-center justify-center text-[14px] text-muted h-[74px]"
          >
            Empty seat
          </div>
        ))}
      </div>

      {error && <p className="text-[14px] text-wrong">{error}</p>}

      {/* Controls */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <button
          type="button"
          className="btn"
          disabled={busy || !me}
          onClick={handleToggleReady}
        >
          {me?.ready ? 'Unready' : 'Mark Ready'}
        </button>

        {isHost && (
          <div className="flex items-center gap-3 flex-wrap">
            {isChampionship && !validCount && (
              <span className="text-[13px] font-bold text-action">
                Need 4 or 8 players
              </span>
            )}
            <button
              type="button"
              className="btn btn-main"
              disabled={busy || !allReady}
              onClick={handleStart}
            >
              {isChampionship ? 'Start Championship' : 'Start match'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
