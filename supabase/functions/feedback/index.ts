import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { FeedbackSchema } from '../_shared/validation.ts';

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const requestId = makeRequestId();
  if (req.method !== 'POST') {
    return fail('METHOD_NOT_ALLOWED', 'Method not allowed', requestId, 405, req);
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = FeedbackSchema.safeParse(rawBody);
    if (!parsed.success) {
      return fail(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Please provide your email/name and a valid message.',
        requestId,
        400,
        req
      );
    }

    const supabase = getSupabaseAdmin();
    const { contact, category, message } = parsed.data;

    // Basic spam guard: max 10 feedback reports per minute globally
    const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
    const { count: recentCount } = await supabase
      .from('feedback')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', oneMinAgo);
    if ((recentCount ?? 0) >= 10) {
      return fail('RATE_LIMITED', 'Too many reports right now. Please try again shortly.', requestId, 429, req);
    }

    const { error } = await supabase.from('feedback').insert({
      contact,
      category,
      message,
    });

    if (error) {
      return fail('INTERNAL_ERROR', error.message, requestId, 500, req);
    }

    return ok({ submitted: true }, requestId, 201, req);
  } catch (err) {
    return fail('INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected error', requestId, 500, req);
  }
});
