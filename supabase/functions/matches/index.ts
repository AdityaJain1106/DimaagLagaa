import { AuthError, verifyFirebaseAndUpsertUser } from '../_shared/firebaseAuth.ts';
import {
  broadcastMatchSnapshots,
  buildMatchSnapshot,
  tryAdvanceMatch,
} from '../_shared/matchEngine.ts';
import { broadcastEvent } from '../_shared/realtime.ts';
import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { RoomCodeBodySchema } from '../_shared/validation.ts';

function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  const rand = new Uint32Array(1);
  for (let i = arr.length - 1; i > 0; i--) {
    crypto.getRandomValues(rand);
    const j = rand[0]! % (i + 1);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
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
    const sub = parts[parts.length - 1];

    if (req.method === 'POST' && sub === 'start') {
      const rawBody = await req.json().catch(() => null);
      const parsed = RoomCodeBodySchema.safeParse(rawBody);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', 'Invalid room code', requestId, 400, req);
      }
      const code = parsed.data.roomCode;

      const { data: room } = await supabase
        .from('rooms')
        .select('*')
        .eq('room_code', code)
        .maybeSingle();

      if (!room) return fail('NOT_FOUND', 'Room not found', requestId, 404);
      if (room.host_id !== user.id) {
        return fail('FORBIDDEN', 'Only the host can start the match', requestId, 403);
      }
      if (room.status !== 'WAITING') {
        return fail('CONFLICT', 'Room is not in WAITING state', requestId, 409);
      }
      if (new Date(room.expires_at).getTime() <= Date.now()) {
        return fail('ROOM_EXPIRED', 'Room has expired', requestId, 410);
      }

      const { data: players } = await supabase
        .from('room_players')
        .select('*')
        .eq('room_id', room.id);

      const format = (room.format ?? 'STANDARD') as 'STANDARD' | 'CHAMPIONSHIP';
      if (format === 'CHAMPIONSHIP') {
        if (!players || (players.length !== 4 && players.length !== 8)) {
          return fail(
            'NOT_READY',
            'Championship requires exactly 4 or 8 players',
            requestId,
            400,
            req
          );
        }
      } else if (!players || players.length < 2) {
        return fail('NOT_READY', 'At least 2 players are required to start', requestId, 400, req);
      }
      if (players.some((p) => !p.ready)) {
        return fail('NOT_READY', 'All players must be ready', requestId, 400, req);
      }

      const userIds = players.map((p) => p.user_id);
      const codeEnabled = Deno.env.get('CODE_ROUNDS_ENABLED') !== 'false';
      const mode = codeEnabled ? (room.mode ?? 'MIX') : 'MCQ_ONLY';

      let setId: string | null = null;
      let selectedRounds: Array<{
        id: string;
        round_number: number;
        stage?: 'QF' | 'SF' | 'FINAL';
        spots_total?: number;
      }> = [];

      if (format === 'CHAMPIONSHIP') {
        const isEight = players.length === 8;
        const stagePlan: Array<{
          stage: 'QF' | 'SF' | 'FINAL';
          spots: number;
          type: 'MCQ' | 'DEBUG' | 'PARTIAL';
        }> = isEight
          ? [
              {
                stage: 'QF',
                spots: 4,
                type: mode === 'CODE_ONLY' ? 'DEBUG' : 'MCQ',
              },
              {
                stage: 'SF',
                spots: 2,
                type: mode === 'MCQ_ONLY' ? 'MCQ' : 'DEBUG',
              },
              {
                stage: 'FINAL',
                spots: 1,
                type: mode === 'MCQ_ONLY' ? 'MCQ' : 'PARTIAL',
              },
            ]
          : [
              {
                stage: 'SF',
                spots: 2,
                type: mode === 'MCQ_ONLY' ? 'MCQ' : 'DEBUG',
              },
              {
                stage: 'FINAL',
                spots: 1,
                type: mode === 'MCQ_ONLY' ? 'MCQ' : 'PARTIAL',
              },
            ];

        const { data: allPublished } = await supabase
          .from('questions')
          .select('id, type, question_sets!inner(status)')
          .eq('question_sets.status', 'PUBLISHED');

        const usedIds = new Set<string>();
        for (let idx = 0; idx < stagePlan.length; idx++) {
          const step = stagePlan[idx]!;
          const pool = secureShuffle(
            (allPublished ?? []).filter((q) => q.type === step.type && !usedIds.has(q.id))
          );
          const chosen = pool[0];
          if (!chosen) {
            return fail(
              'INTERNAL_ERROR',
              `Not enough published ${step.type} questions for Championship`,
              requestId,
              500,
              req
            );
          }
          usedIds.add(chosen.id);
          selectedRounds.push({
            id: chosen.id,
            round_number: idx + 1,
            stage: step.stage,
            spots_total: step.spots,
          });
        }
      } else if (mode === 'MIX') {
        const { data: pickedSetId, error: setErr } = await supabase.rpc('select_question_set_for_match', {
          p_user_ids: userIds,
        });
        if (setErr || !pickedSetId) {
          return fail('INTERNAL_ERROR', 'No published question set available', requestId, 500);
        }
        setId = pickedSetId;

        const { data: questions } = await supabase
          .from('questions')
          .select('id, round_number')
          .eq('set_id', setId)
          .order('round_number', { ascending: true });

        if (!questions || questions.length < 7) {
          return fail('INTERNAL_ERROR', 'Selected question set is incomplete', requestId, 500);
        }
        selectedRounds = questions.slice(0, 7);
      } else if (mode === 'MCQ_ONLY') {
        const { data: mcqs } = await supabase
          .from('questions')
          .select('id, question_sets!inner(status)')
          .eq('type', 'MCQ')
          .eq('question_sets.status', 'PUBLISHED');

        const picked = secureShuffle(mcqs ?? []).slice(0, 10);
        if (picked.length < 10) {
          return fail('INTERNAL_ERROR', 'Not enough published MCQ questions', requestId, 500);
        }
        selectedRounds = picked.map((q, idx) => ({ id: q.id, round_number: idx + 1 }));
      } else {
        const { data: codeQs } = await supabase
          .from('questions')
          .select('id, type, question_sets!inner(status)')
          .in('type', ['DEBUG', 'PARTIAL'])
          .eq('question_sets.status', 'PUBLISHED');

        const debugs = secureShuffle((codeQs ?? []).filter((q) => q.type === 'DEBUG')).slice(0, 3);
        const partials = secureShuffle((codeQs ?? []).filter((q) => q.type === 'PARTIAL')).slice(0, 2);
        const picked = [...debugs, ...partials];
        if (picked.length < 5) {
          return fail('INTERNAL_ERROR', 'Not enough published code questions', requestId, 500);
        }
        selectedRounds = picked.map((q, idx) => ({ id: q.id, round_number: idx + 1 }));
      }

      const totalRounds = selectedRounds.length;
      const countdownEnds = new Date(Date.now() + 3000).toISOString();
      const firstRoundMeta = selectedRounds[0];
      const { data: match, error: matchErr } = await supabase
        .from('matches')
        .insert({
          room_id: room.id,
          set_id: setId,
          format,
          mode,
          total_rounds: totalRounds,
          championship_stage: format === 'CHAMPIONSHIP' ? (firstRoundMeta?.stage ?? 'SF') : null,
          championship_spots: format === 'CHAMPIONSHIP' ? (firstRoundMeta?.spots_total ?? 2) : null,
          phase: 'COUNTDOWN',
          round_number: 1,
          phase_ends_at: countdownEnds,
        })
        .select('*')
        .single();

      if (matchErr || !match) {
        return fail('CONFLICT', 'A live match already exists for this room', requestId, 409, req);
      }

      const { data: playerUsers } = await supabase
        .from('users')
        .select('id, selected_language')
        .in('id', userIds);

      const langByUser = new Map<string, string>(
        (playerUsers ?? []).map((u: { id: string; selected_language: string }) => [u.id, u.selected_language])
      );

      await supabase.from('match_participants').insert(
        players.map((p) => ({
          match_id: match.id,
          user_id: p.user_id,
          language: langByUser.get(p.user_id) ?? 'JAVA',
          championship_status: 'ACTIVE',
        }))
      );

      await supabase.from('match_rounds').insert(
        selectedRounds.map((q) => ({
          match_id: match.id,
          round_number: q.round_number,
          question_id: q.id,
          stage: q.stage ?? null,
          spots_total: q.spots_total ?? null,
        }))
      );

      await supabase.from('rooms').update({ status: 'IN_MATCH' }).eq('id', room.id);

      await broadcastEvent(`room:${room.room_code}`, 'room:state', {
        id: room.id,
        roomCode: room.room_code,
        status: 'IN_MATCH',
        activeMatchId: match.id,
      });
      await broadcastMatchSnapshots(supabase, match.id);

      const snapshot = await buildMatchSnapshot(supabase, match.id, user.id);
      return ok(snapshot, requestId, 201);
    }

    if (req.method === 'GET' && sub === 'active') {
      const { data: active } = await supabase
        .from('match_participants')
        .select('match_id, matches!inner(id, room_id, phase, started_at, phase_ends_at)')
        .eq('user_id', user.id)
        .is('left_at', null)
        .not('matches.phase', 'in', '("MATCH_COMPLETE","ABANDONED")')
        .order('started_at', { foreignTable: 'matches', ascending: false })
        .limit(1)
        .maybeSingle();

      if (!active) {
        return ok({ matchId: null }, requestId);
      }

      const matchId = active.match_id;
      // Advance any overdue phases so completed matches don't linger as active
      for (let i = 0; i < 8; i++) {
        const changed = await tryAdvanceMatch(supabase, matchId);
        if (!changed) break;
      }

      const { data: refreshed } = await supabase
        .from('matches')
        .select('id, room_id, phase, started_at')
        .eq('id', matchId)
        .single();

      if (
        !refreshed ||
        refreshed.phase === 'MATCH_COMPLETE' ||
        refreshed.phase === 'ABANDONED'
      ) {
        return ok({ matchId: null }, requestId);
      }

      // Check if everyone left or match is stale (> 35 min old)
      const { count: remainingCount } = await supabase
        .from('match_participants')
        .select('user_id', { count: 'exact', head: true })
        .eq('match_id', matchId)
        .is('left_at', null);

      const ageMs = Date.now() - new Date(refreshed.started_at).getTime();
      if ((remainingCount ?? 0) === 0 || ageMs > 35 * 60 * 1000) {
        await supabase
          .from('matches')
          .update({ phase: 'ABANDONED', phase_ends_at: null, completed_at: new Date().toISOString() })
          .eq('id', matchId);
        const { count: memberCount } = await supabase
          .from('room_players')
          .select('user_id', { count: 'exact', head: true })
          .eq('room_id', refreshed.room_id);
        if ((memberCount ?? 0) > 0) {
          await supabase.from('rooms').update({ status: 'WAITING' }).eq('id', refreshed.room_id);
          await supabase.from('room_players').update({ ready: false }).eq('room_id', refreshed.room_id);
        } else {
          await supabase.from('rooms').update({ status: 'CLOSED' }).eq('id', refreshed.room_id);
        }
        return ok({ matchId: null }, requestId);
      }

      return ok({ matchId }, requestId);
    }

    const prev = parts[parts.length - 2];
    if (req.method === 'POST' && sub === 'leave' && prev) {
      const matchId = prev;
      await supabase
        .from('match_participants')
        .update({ left_at: new Date().toISOString() })
        .eq('match_id', matchId)
        .eq('user_id', user.id);

      const { count: remainingCount } = await supabase
        .from('match_participants')
        .select('user_id', { count: 'exact', head: true })
        .eq('match_id', matchId)
        .is('left_at', null);

      if ((remainingCount ?? 0) === 0) {
        const { data: m } = await supabase
          .from('matches')
          .update({ phase: 'ABANDONED', phase_ends_at: null, completed_at: new Date().toISOString() })
          .eq('id', matchId)
          .select('room_id')
          .maybeSingle();
        if (m?.room_id) {
          await supabase.from('rooms').update({ status: 'CLOSED' }).eq('id', m.room_id);
        }
      } else {
        await broadcastMatchSnapshots(supabase, matchId);
      }

      return ok({ left: true }, requestId);
    }

    if (req.method === 'GET' && sub && sub !== 'matches') {
      const matchId = sub;
      const { data: member } = await supabase
        .from('match_participants')
        .select('user_id')
        .eq('match_id', matchId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!member) {
        return fail('FORBIDDEN', 'You are not a participant in this match', requestId, 403);
      }

      await tryAdvanceMatch(supabase, matchId);
      const snapshot = await buildMatchSnapshot(supabase, matchId, user.id);
      return ok(snapshot, requestId);
    }

    return fail('NOT_FOUND', 'Unknown matches route', requestId, 404);
  } catch (err) {
    if (err instanceof AuthError) {
      return fail(err.code, err.message, requestId, err.status);
    }
    return fail('INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected error', requestId, 500);
  }
});
