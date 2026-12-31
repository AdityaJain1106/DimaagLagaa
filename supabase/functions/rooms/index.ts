import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';
import { AuthError, verifyFirebaseAndUpsertUser } from '../_shared/firebaseAuth.ts';
import { broadcastEvent } from '../_shared/realtime.ts';
import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import {
  CreateRoomSchema,
  ReadyRoomSchema,
  RoomCodeBodySchema,
  UpdateRoomFormatSchema,
  UpdateRoomModeSchema,
} from '../_shared/validation.ts';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i]! % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

async function buildRoomSnapshot(supabase: SupabaseClient, roomId: string) {
  const { data: room, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('id', roomId)
    .single();

  if (error || !room) throw new Error('Room not found');

  const { data: players } = await supabase
    .from('room_players')
    .select('*, users!inner(id, username, avatar)')
    .eq('room_id', roomId)
    .order('joined_at', { ascending: true });

  const { data: liveMatch } = await supabase
    .from('matches')
    .select('id')
    .eq('room_id', roomId)
    .not('phase', 'in', '("MATCH_COMPLETE","ABANDONED")')
    .maybeSingle();

  let effectiveStatus = room.status;
  let effectivePlayers = players ?? [];
  if (!liveMatch && room.status === 'IN_MATCH') {
    effectiveStatus = 'WAITING';
    await supabase.from('rooms').update({ status: 'WAITING' }).eq('id', roomId);
    await supabase.from('room_players').update({ ready: false }).eq('room_id', roomId);
    effectivePlayers = effectivePlayers.map((p) => ({ ...p, ready: false }));
  }

  return {
    id: room.id,
    roomCode: room.room_code,
    name: room.name,
    hostId: room.host_id,
    visibility: room.visibility,
    maxPlayers: room.max_players,
    format: room.format ?? 'STANDARD',
    mode: room.mode ?? 'MIX',
    status: effectiveStatus,
    expiresAt: room.expires_at,
    activeMatchId: liveMatch?.id ?? null,
    players: effectivePlayers.map((p) => ({
      id: p.users.id,
      username: p.users.username,
      avatar: p.users.avatar,
      ready: p.ready,
      isHost: p.user_id === room.host_id,
      connected: p.connected,
      joinedAt: p.joined_at,
    })),
  };
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const requestId = makeRequestId();
  try {
    const supabase = getSupabaseAdmin();
    const user = await verifyFirebaseAndUpsertUser(req, supabase);

    const url = new URL(req.url);
    const parts = url.pathname.split('/').filter(Boolean);
    // Expected paths: /rooms, /rooms/join, /rooms/ready, /rooms/:code, /rooms/:code/leave
    const sub = parts[parts.length - 1];
    const prev = parts[parts.length - 2];

    if (req.method === 'POST' && sub === 'rooms') {
      const rawBody = await req.json().catch(() => ({}));
      const parsed = CreateRoomSchema.safeParse(rawBody);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid room payload', requestId, 400, req);
      }
      const { name, maxPlayers, format } = parsed.data;
      const codeEnabled = Deno.env.get('CODE_ROUNDS_ENABLED') !== 'false';
      const mode = codeEnabled ? parsed.data.mode : 'MCQ_ONLY';
      const effectiveMaxPlayers = format === 'CHAMPIONSHIP' ? 8 : maxPlayers;
      const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

      let room = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        const roomCode = generateRoomCode();
        const { data, error } = await supabase
          .from('rooms')
          .insert({
            room_code: roomCode,
            name,
            host_id: user.id,
            visibility: 'PRIVATE',
            max_players: effectiveMaxPlayers,
            format,
            mode,
            status: 'WAITING',
            expires_at: expiresAt,
          })
          .select('*')
          .single();

        if (!error && data) {
          room = data;
          break;
        }
      }

      if (!room) {
        return fail('INTERNAL_ERROR', 'Could not allocate room code', requestId, 500);
      }

      await supabase.from('room_players').insert({
        room_id: room.id,
        user_id: user.id,
        ready: false,
        connected: true,
      });

      const snapshot = await buildRoomSnapshot(supabase, room.id);
      return ok(snapshot, requestId, 201);
    }

    if (req.method === 'POST' && sub === 'join') {
      const rawBody = await req.json().catch(() => null);
      const parsed = RoomCodeBodySchema.safeParse(rawBody);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', 'Invalid room code format', requestId, 400, req);
      }
      const code = parsed.data.roomCode;

      const { data: room } = await supabase
        .from('rooms')
        .select('*')
        .eq('room_code', code)
        .maybeSingle();

      if (!room) return fail('NOT_FOUND', 'Room not found', requestId, 404);
      if (new Date(room.expires_at).getTime() <= Date.now() || room.status === 'CLOSED') {
        return fail('ROOM_EXPIRED', 'This room has expired or closed', requestId, 410);
      }
      if (room.status !== 'WAITING') {
        return fail('CONFLICT', 'Match has already started in this room', requestId, 409);
      }

      const { data: existingPlayers } = await supabase
        .from('room_players')
        .select('user_id')
        .eq('room_id', room.id);

      const alreadyIn = (existingPlayers ?? []).some((p) => p.user_id === user.id);
      if (!alreadyIn && (existingPlayers?.length ?? 0) >= room.max_players) {
        return fail('ROOM_FULL', 'Room is full', requestId, 409);
      }

      await supabase.from('room_players').upsert({
        room_id: room.id,
        user_id: user.id,
        ready: false,
        connected: true,
      });

      const snapshot = await buildRoomSnapshot(supabase, room.id);
      await broadcastEvent(`room:${snapshot.roomCode}`, 'room:state', snapshot);
      return ok(snapshot, requestId);
    }

    if (req.method === 'POST' && sub === 'ready') {
      const rawBody = await req.json().catch(() => null);
      const parsed = ReadyRoomSchema.safeParse(rawBody);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', 'Invalid ready payload', requestId, 400, req);
      }
      const { roomCode: code, ready } = parsed.data;

      const { data: room } = await supabase
        .from('rooms')
        .select('*')
        .eq('room_code', code)
        .maybeSingle();

      if (!room) return fail('NOT_FOUND', 'Room not found', requestId, 404);
      if (room.status !== 'WAITING') {
        return fail('CONFLICT', 'Cannot change ready state after match starts', requestId, 409);
      }

      const { data: updated } = await supabase
        .from('room_players')
        .update({ ready })
        .eq('room_id', room.id)
        .eq('user_id', user.id)
        .select('*')
        .maybeSingle();

      if (!updated) {
        return fail('FORBIDDEN', 'You are not a member of this room', requestId, 403);
      }

      const snapshot = await buildRoomSnapshot(supabase, room.id);
      await broadcastEvent(`room:${snapshot.roomCode}`, 'room:state', snapshot);
      return ok(snapshot, requestId);
    }

    if (req.method === 'POST' && sub === 'mode') {
      const rawBody = await req.json().catch(() => null);
      const parsed = UpdateRoomModeSchema.safeParse(rawBody);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', 'Invalid mode payload', requestId, 400, req);
      }
      const { roomCode: code } = parsed.data;
      const codeEnabled = Deno.env.get('CODE_ROUNDS_ENABLED') !== 'false';
      const nextMode = codeEnabled ? parsed.data.mode : 'MCQ_ONLY';

      const { data: room } = await supabase
        .from('rooms')
        .select('*')
        .eq('room_code', code)
        .maybeSingle();

      if (!room) return fail('NOT_FOUND', 'Room not found', requestId, 404, req);
      if (room.host_id !== user.id) {
        return fail('FORBIDDEN', 'Only the host can change the game mode', requestId, 403, req);
      }
      if (room.status !== 'WAITING') {
        return fail('CONFLICT', 'Cannot change mode while match is in progress', requestId, 409, req);
      }

      await supabase.from('rooms').update({ mode: nextMode }).eq('id', room.id);

      const snapshot = await buildRoomSnapshot(supabase, room.id);
      await broadcastEvent(`room:${snapshot.roomCode}`, 'room:state', snapshot);
      return ok(snapshot, requestId, 200, req);
    }

    if (req.method === 'POST' && sub === 'format') {
      const rawBody = await req.json().catch(() => null);
      const parsed = UpdateRoomFormatSchema.safeParse(rawBody);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', 'Invalid format payload', requestId, 400, req);
      }
      const { roomCode: code, format } = parsed.data;

      const { data: room } = await supabase
        .from('rooms')
        .select('*')
        .eq('room_code', code)
        .maybeSingle();

      if (!room) return fail('NOT_FOUND', 'Room not found', requestId, 404, req);
      if (room.host_id !== user.id) {
        return fail('FORBIDDEN', 'Only the host can change the tournament format', requestId, 403, req);
      }
      if (room.status !== 'WAITING') {
        return fail('CONFLICT', 'Cannot change format while match is in progress', requestId, 409, req);
      }

      const updateFields: Record<string, unknown> = { format };
      if (format === 'CHAMPIONSHIP') {
        updateFields.max_players = 8;
      }
      await supabase.from('rooms').update(updateFields).eq('id', room.id);

      const snapshot = await buildRoomSnapshot(supabase, room.id);
      await broadcastEvent(`room:${snapshot.roomCode}`, 'room:state', snapshot);
      return ok(snapshot, requestId, 200, req);
    }

    if (req.method === 'POST' && sub === 'leave' && prev) {
      const code = prev.toUpperCase();
      const { data: room } = await supabase
        .from('rooms')
        .select('*')
        .eq('room_code', code)
        .maybeSingle();

      if (!room) return fail('NOT_FOUND', 'Room not found', requestId, 404);

      await supabase
        .from('room_players')
        .delete()
        .eq('room_id', room.id)
        .eq('user_id', user.id);

      const { data: remaining } = await supabase
        .from('room_players')
        .select('user_id, joined_at')
        .eq('room_id', room.id)
        .order('joined_at', { ascending: true });

      if (!remaining || remaining.length === 0) {
        await supabase.from('rooms').update({ status: 'CLOSED' }).eq('id', room.id);
        return ok({ left: true, closed: true }, requestId);
      }

      if (room.host_id === user.id) {
        await supabase.from('rooms').update({ host_id: remaining[0]!.user_id }).eq('id', room.id);
      }

      const snapshot = await buildRoomSnapshot(supabase, room.id);
      await broadcastEvent(`room:${snapshot.roomCode}`, 'room:state', snapshot);
      return ok({ left: true, room: snapshot }, requestId);
    }

    if (req.method === 'GET' && sub && sub !== 'rooms') {
      const code = sub.toUpperCase();
      const { data: room } = await supabase
        .from('rooms')
        .select('*')
        .eq('room_code', code)
        .maybeSingle();

      if (!room) return fail('NOT_FOUND', 'Room not found', requestId, 404);

      const { data: member } = await supabase
        .from('room_players')
        .select('user_id')
        .eq('room_id', room.id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!member) {
        return fail('FORBIDDEN', 'You are not a member of this room', requestId, 403);
      }

      const snapshot = await buildRoomSnapshot(supabase, room.id);
      return ok(snapshot, requestId);
    }

    return fail('NOT_FOUND', 'Unknown rooms route', requestId, 404);
  } catch (err) {
    if (err instanceof AuthError) {
      return fail(err.code, err.message, requestId, err.status);
    }
    return fail('INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected error', requestId, 500);
  }
});
