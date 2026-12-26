function getAllowedOrigin(reqOrigin: string | null): string {
  const configured = Deno.env.get('ALLOWED_ORIGINS');
  if (!configured || !configured.trim()) {
    return '*';
  }
  const allowed = configured
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (reqOrigin && allowed.includes(reqOrigin)) {
    return reqOrigin;
  }
  return allowed[0] ?? '*';
}

export function buildCorsHeaders(req?: Request): Record<string, string> {
  const origin = req ? getAllowedOrigin(req.headers.get('Origin')) : '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    Vary: 'Origin',
  };
}

export const corsHeaders: Record<string, string> = buildCorsHeaders();

export function makeRequestId(): string {
  return crypto.randomUUID();
}

export function handleOptions(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req) });
  }
  return null;
}

export function ok<T>(data: T, requestId: string, status = 200, req?: Request): Response {
  return new Response(JSON.stringify({ data, requestId }), {
    status,
    headers: { ...buildCorsHeaders(req), 'Content-Type': 'application/json' },
  });
}

export function fail(
  code: string,
  message: string,
  requestId: string,
  status = 400,
  req?: Request
): Response {
  const safeMessage =
    status >= 500 || code === 'INTERNAL_ERROR'
      ? 'Internal server error'
      : message;
  if (status >= 500 || code === 'INTERNAL_ERROR') {
    console.error(`[${requestId}] ${code}:`, message);
  }
  return new Response(JSON.stringify({ error: { code, message: safeMessage }, requestId }), {
    status,
    headers: { ...buildCorsHeaders(req), 'Content-Type': 'application/json' },
  });
}
