import { tryAdvanceMatch } from '../_shared/matchEngine.ts';
import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const requestId = makeRequestId();
  try {
    const supabase = getSupabaseAdmin();
    const nowIso = new Date().toISOString();

    const { data: dueMatches, error } = await supabase
      .from('matches')
      .select('id')
      .in('phase', ['COUNTDOWN', 'ROUND_ACTIVE', 'ROUND_SETTLING', 'ROUND_REVIEW'])
      .lte('phase_ends_at', nowIso)
      .limit(50);

    if (error) {
      return fail('INTERNAL_ERROR', error.message, requestId, 500);
    }

    let advanced = 0;
    for (const m of dueMatches ?? []) {
      const changed = await tryAdvanceMatch(supabase, m.id);
      if (changed) advanced++;
    }

    // Also close expired WAITING rooms
    await supabase
      .from('rooms')
      .update({ status: 'CLOSED' })
      .eq('status', 'WAITING')
      .lte('expires_at', nowIso);

    return ok({ checked: dueMatches?.length ?? 0, advanced }, requestId);
  } catch (err) {
    return fail('INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected error', requestId, 500);
  }
});
