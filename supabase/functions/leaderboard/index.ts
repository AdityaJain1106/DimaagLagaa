import { AuthError, verifyFirebaseAndUpsertUser } from '../_shared/firebaseAuth.ts';
import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

function getTier(xp: number): string {
  if (xp >= 5000) return 'Diamond';
  if (xp >= 3000) return 'Platinum';
  if (xp >= 1500) return 'Gold';
  if (xp >= 500) return 'Silver';
  return 'Bronze';
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const requestId = makeRequestId();
  try {
    const supabase = getSupabaseAdmin();
    const user = await verifyFirebaseAndUpsertUser(req, supabase);

    const url = new URL(req.url);
    const periodParam = url.searchParams.get('period') ?? 'all';
    const period = periodParam === 'week' || periodParam === 'month' ? periodParam : 'all';

    const { data: rows, error } = await supabase.rpc('get_leaderboard', {
      p_period: period,
      p_limit: 50,
    });

    if (error) {
      return fail('INTERNAL_ERROR', error.message, requestId, 500);
    }

    const formatted = (rows ?? []).map((r: Record<string, unknown>) => ({
      id: r.user_id,
      username: r.username,
      avatar: r.avatar ?? null,
      rank: Number(r.rank),
      xp: Number(r.xp),
      tier: getTier(Number(r.xp)),
      wins: Number(r.wins),
    }));

    const callerRow = formatted.find((r: { id: unknown }) => r.id === user.id) ?? null;

    return ok({ period, rows: formatted, callerRow }, requestId);
  } catch (err) {
    if (err instanceof AuthError) {
      return fail(err.code, err.message, requestId, err.status);
    }
    return fail('INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected error', requestId, 500);
  }
});
