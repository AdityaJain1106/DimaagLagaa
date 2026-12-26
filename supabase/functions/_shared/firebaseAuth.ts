import { createRemoteJWKSet, jwtVerify } from 'https://esm.sh/jose@5.9.6';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

export interface AuthUser {
  id: string;
  firebase_uid: string;
  email: string;
  name: string;
  username: string;
  avatar: string | null;
  role: 'USER' | 'ADMIN';
  selected_language: 'JAVA' | 'CPP' | 'PYTHON';
  total_xp: number;
  streak: number;
  last_active_day: string | null;
}

export class AuthError extends Error {
  constructor(
    public readonly code: 'UNAUTHORIZED' | 'DOMAIN_NOT_ALLOWED' | 'FORBIDDEN',
    message: string,
    public readonly status = 401
  ) {
    super(message);
  }
}

function deriveUsername(email: string, uid: string): string {
  const local = email.split('@')[0] ?? 'player';
  const cleaned = local.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 14);
  const suffix = uid.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || '0001';
  const base = cleaned.length >= 3 ? cleaned : `user_${cleaned}`;
  return `${base}_${suffix}`.slice(0, 20);
}

export async function verifyFirebaseAndUpsertUser(
  req: Request,
  supabase: SupabaseClient
): Promise<AuthUser> {
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new AuthError('UNAUTHORIZED', 'Missing Bearer token', 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AuthError('UNAUTHORIZED', 'Empty Bearer token', 401);
  }

  const projectId = Deno.env.get('FIREBASE_PROJECT_ID');
  if (!projectId) {
    throw new Error('Missing FIREBASE_PROJECT_ID');
  }

  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    payload = verified.payload as Record<string, unknown>;
  } catch {
    throw new AuthError('UNAUTHORIZED', 'Invalid or expired Firebase ID token', 401);
  }

  const firebaseUid = typeof payload.sub === 'string' ? payload.sub : '';
  const email = typeof payload.email === 'string' ? payload.email.toLowerCase().trim() : '';
  const emailVerified = payload.email_verified === true;
  const displayName =
    typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim()
      : email.split('@')[0] ?? 'Player';

  if (!firebaseUid || !email) {
    throw new AuthError('UNAUTHORIZED', 'Token missing subject or email', 401);
  }

  if (!emailVerified) {
    throw new AuthError('DOMAIN_NOT_ALLOWED', 'Email must be verified', 403);
  }

  const allowedDomain = (Deno.env.get('ALLOWED_EMAIL_DOMAIN') ?? '').trim().toLowerCase();
  if (allowedDomain && !email.endsWith(`@${allowedDomain}`)) {
    throw new AuthError(
      'DOMAIN_NOT_ALLOWED',
      `Only @${allowedDomain} accounts are allowed`,
      403
    );
  }

  const { data: existing, error: selectErr } = await supabase
    .from('users')
    .select('*')
    .eq('firebase_uid', firebaseUid)
    .maybeSingle();

  if (selectErr) {
    throw new Error(`Failed to query user: ${selectErr.message}`);
  }

  if (existing) {
    return existing as AuthUser;
  }

  const username = deriveUsername(email, firebaseUid);
  const { data: inserted, error: insertErr } = await supabase
    .from('users')
    .insert({
      firebase_uid: firebaseUid,
      email,
      name: displayName,
      username,
      role: 'USER',
      selected_language: 'JAVA',
    })
    .select('*')
    .single();

  if (insertErr || !inserted) {
    throw new Error(`Failed to create user: ${insertErr?.message ?? 'unknown'}`);
  }

  return inserted as AuthUser;
}
