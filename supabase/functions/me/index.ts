import { AuthError, verifyFirebaseAndUpsertUser } from '../_shared/firebaseAuth.ts';
import { mintRealtimeToken } from '../_shared/realtime.ts';
import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { PatchMeSchema } from '../_shared/validation.ts';

function getTier(xp: number): string {
  if (xp >= 5000) return 'Diamond';
  if (xp >= 3000) return 'Platinum';
  if (xp >= 1500) return 'Gold';
  if (xp >= 500) return 'Silver';
  return 'Bronze';
}

function toUserProfile(u: Record<string, unknown>) {
  const xp = Number(u.total_xp ?? 0);
  return {
    id: u.id,
    username: u.username,
    avatar: u.avatar ?? null,
    email: u.email,
    name: u.name,
    role: u.role,
    selectedLanguage: u.selected_language,
    totalXp: xp,
    tier: getTier(xp),
    streak: Number(u.streak ?? 0),
    lastActiveDay: u.last_active_day ?? null,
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
    const isActivity = url.pathname.split('/').filter(Boolean).pop() === 'activity';

    if (req.method === 'GET' && isActivity) {
      let targetUserId = user.id;
      const requestedUsername = url.searchParams.get('username')?.trim().toLowerCase();
      if (requestedUsername && requestedUsername !== user.username) {
        const { data: targetUser } = await supabase
          .from('users')
          .select('id')
          .eq('username', requestedUsername)
          .maybeSingle();
        if (!targetUser) {
          return fail('NOT_FOUND', 'User not found', requestId, 404, req);
        }
        targetUserId = targetUser.id;
      }

      const { data: heatmap, error: heatErr } = await supabase.rpc('get_user_activity_heatmap', {
        p_user_id: targetUserId,
        p_days: 182,
      });

      if (heatErr || !heatmap) {
        return fail('INTERNAL_ERROR', heatErr?.message ?? 'Failed to load activity heatmap', requestId, 500, req);
      }

      return ok(heatmap, requestId, 200, req);
    }

    if (req.method === 'GET') {
      const realtimeToken = await mintRealtimeToken(user.id);
      return ok({ profile: toUserProfile(user as unknown as Record<string, unknown>), realtimeToken }, requestId);
    }

    if (req.method === 'PATCH') {
      const rawBody = await req.json().catch(() => null);
      const parsed = PatchMeSchema.safeParse(rawBody);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid profile payload', requestId, 400, req);
      }

      const updates: Record<string, unknown> = {};
      if (parsed.data.username !== undefined) {
        updates.username = parsed.data.username;
      }
      if (parsed.data.selectedLanguage !== undefined) {
        updates.selected_language = parsed.data.selectedLanguage;
      }

      if (Object.keys(updates).length === 0) {
        return ok({ profile: toUserProfile(user as unknown as Record<string, unknown>) }, requestId);
      }

      const { data: updated, error } = await supabase
        .from('users')
        .update(updates)
        .eq('id', user.id)
        .select('*')
        .single();

      if (error) {
        if (error.code === '23505') {
          return fail('CONFLICT', 'Username is already taken', requestId, 409);
        }
        return fail('INTERNAL_ERROR', error.message, requestId, 500);
      }

      return ok({ profile: toUserProfile(updated) }, requestId);
    }

    return fail('METHOD_NOT_ALLOWED', 'Method not allowed', requestId, 405);
  } catch (err) {
    if (err instanceof AuthError) {
      return fail(err.code, err.message, requestId, err.status);
    }
    return fail('INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected error', requestId, 500);
  }
});
