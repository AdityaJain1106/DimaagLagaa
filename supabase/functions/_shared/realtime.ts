import { SignJWT } from 'https://esm.sh/jose@5.9.6';

export async function broadcastEvent(
  topic: string,
  event: string,
  payload: unknown
): Promise<void> {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return;

  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
      },
      body: JSON.stringify({
        messages: [
          {
            topic,
            event,
            payload,
            private: true,
          },
        ],
      }),
    });
  } catch (err) {
    console.error('Realtime broadcast error:', err);
  }
}

export async function mintRealtimeToken(userId: string): Promise<string | null> {
  const secret = Deno.env.get('SUPABASE_JWT_SECRET');
  if (!secret) return null;

  const key = new TextEncoder().encode(secret);
  return await new SignJWT({
    role: 'authenticated',
    sub: userId,
    aud: 'authenticated',
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(key);
}
