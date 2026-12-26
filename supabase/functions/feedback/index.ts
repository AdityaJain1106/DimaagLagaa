import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

const CATEGORIES = new Set(['BUG', 'JUDGE', 'QUESTION', 'OTHER']);

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const requestId = makeRequestId();
  if (req.method !== 'POST') {
    return fail('METHOD_NOT_ALLOWED', 'Method not allowed', requestId, 405);
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return fail('VALIDATION_ERROR', 'Invalid JSON body', requestId, 400);
    }

    const contact = typeof body.contact === 'string' ? body.contact.trim().slice(0, 120) : '';
    const category = typeof body.category === 'string' ? body.category.toUpperCase() : 'OTHER';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!contact || !CATEGORIES.has(category) || message.length < 5 || message.length > 2000) {
      return fail('VALIDATION_ERROR', 'Please provide your email/name and a message (5-2000 chars).', requestId, 400);
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from('feedback').insert({
      contact,
      category,
      message,
    });

    if (error) {
      return fail('INTERNAL_ERROR', error.message, requestId, 500);
    }

    return ok({ submitted: true }, requestId, 201);
  } catch (err) {
    return fail('INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected error', requestId, 500);
  }
});
