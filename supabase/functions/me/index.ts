import { AuthError, verifyFirebaseAndUpsertUser } from '../_shared/firebaseAuth.ts';
import { mintRealtimeToken } from '../_shared/realtime.ts';
import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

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

    if (req.method === 'GET') {
      const realtimeToken = await mintRealtimeToken(user.id);
      return ok({ profile: toUserProfile(user as unknown as Record<string, unknown>), realtimeToken }, requestId);
    }

    if (req.method === 'PATCH') {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return fail('VALIDATION_ERROR', 'Invalid JSON body', requestId, 400);
      }

      const updates: Record<string, unknown> = {};
      if (typeof body.username === 'string') {
        const clean = body.username.trim().toLowerCase();
        if (!/^[a-z0-9_]{3,20}$/.test(clean)) {
          return fail(
            'VALIDATION_ERROR',
            'Username must be 3-20 lowercase letters, numbers, or underscores',
            requestId,
            400
          );
        }
        updates.username = clean;
      }
      if (body.selectedLanguage !== undefined) {
        if (
          body.selectedLanguage !== 'JAVA' &&
          body.selectedLanguage !== 'CPP' &&
          body.selectedLanguage !== 'PYTHON'
        ) {
          return fail('VALIDATION_ERROR', 'Unsupported language', requestId, 400);
        }
        updates.selected_language = body.selectedLanguage;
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
