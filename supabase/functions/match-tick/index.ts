import { broadcastMatchSnapshots, tryAdvanceMatch } from '../_shared/matchEngine.ts';
import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const requestId = makeRequestId();
  const auth = req.headers.get('Authorization') ?? '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const expectedSecret = Deno.env.get('CRON_SECRET') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

  if (!expectedSecret || !bearer || !constantTimeEquals(bearer, expectedSecret)) {
    return fail('UNAUTHORIZED', 'Invalid tick credentials', requestId, 401, req);
  }

  try {
    const supabase = getSupabaseAdmin();
    const now = new Date();
    const nowIso = now.toISOString();
    const abandonCutoffMs = now.getTime() - 60_000;

    const { data: dueMatches, error } = await supabase
      .from('matches')
      .select('id')
      .in('phase', ['COUNTDOWN', 'ROUND_ACTIVE', 'ROUND_SETTLING', 'ROUND_REVIEW'])
      .lte('phase_ends_at', nowIso)
      .limit(50);

    if (error) {
      return fail('INTERNAL_ERROR', error.message, requestId, 500, req);
    }

    let advanced = 0;
    for (const m of dueMatches ?? []) {
      const changed = await tryAdvanceMatch(supabase, m.id);
      if (changed) advanced++;
    }

    // Abandon live matches where nobody has been connected for >= 60s
    const { data: liveMatches } = await supabase
      .from('matches')
      .select('id, room_id, phase, round_number')
      .in('phase', ['COUNTDOWN', 'ROUND_ACTIVE', 'ROUND_SETTLING', 'ROUND_REVIEW'])
      .limit(50);

    let abandoned = 0;
    for (const lm of liveMatches ?? []) {
      const { data: parts } = await supabase
        .from('match_participants')
        .select('left_at, disconnected_at')
        .eq('match_id', lm.id);

      const anyoneConnectedOrRecent = (parts ?? []).some((p) => {
        if (p.left_at) return false;
        if (!p.disconnected_at) return true;
        return new Date(p.disconnected_at).getTime() > abandonCutoffMs;
      });

      if (!anyoneConnectedOrRecent && (parts?.length ?? 0) > 0) {
        const { data: okAbandon } = await supabase.rpc('advance_phase', {
          p_match_id: lm.id,
          p_expected_phase: lm.phase,
          p_expected_round: lm.round_number,
          p_next_phase: 'ABANDONED',
          p_next_round: lm.round_number,
          p_phase_ends_at: null,
        });
        if (okAbandon) {
          abandoned++;
          const { count: memberCount } = await supabase
            .from('room_players')
            .select('user_id', { count: 'exact', head: true })
            .eq('room_id', lm.room_id);

          if ((memberCount ?? 0) > 0) {
            await supabase.from('rooms').update({ status: 'WAITING' }).eq('id', lm.room_id);
            await supabase.from('room_players').update({ ready: false }).eq('room_id', lm.room_id);
          } else {
            await supabase.from('rooms').update({ status: 'CLOSED' }).eq('id', lm.room_id);
          }
          await broadcastMatchSnapshots(supabase, lm.id);
        }
      }
    }

    // Close expired WAITING rooms
    await supabase
      .from('rooms')
      .update({ status: 'CLOSED' })
      .eq('status', 'WAITING')
      .lte('expires_at', nowIso);

    return ok({ checked: dueMatches?.length ?? 0, advanced, abandoned }, requestId, 200, req);
  } catch (err) {
    return fail('INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected error', requestId, 500, req);
  }
});
