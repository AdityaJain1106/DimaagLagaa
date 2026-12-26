import type { ApiResponse, ErrorCode } from '@shared/contracts';
import { getFreshIdToken } from './auth';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
  '';

export const isBackendConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export class ApiRequestError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly requestId: string,
    public readonly status: number
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  if (!isBackendConfigured) {
    throw new ApiRequestError('INTERNAL_ERROR', 'Supabase backend URL is not configured', 'local', 503);
  }

  let token = await getFreshIdToken(false);
  if (!token) {
    throw new ApiRequestError('UNAUTHORIZED', 'Please sign in to continue', 'local', 401);
  }

  const doFetch = async (bearer: string) =>
    fetch(`${SUPABASE_URL}/functions/v1${path}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${bearer}`,
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

  let res = await doFetch(token);
  if (res.status === 401) {
    const refreshed = await getFreshIdToken(true);
    if (refreshed) {
      token = refreshed;
      res = await doFetch(token);
    }
  }

  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!json) {
    throw new ApiRequestError('INTERNAL_ERROR', `HTTP ${res.status}`, 'unknown', res.status);
  }

  if ('error' in json) {
    throw new ApiRequestError(json.error.code, json.error.message, json.requestId, res.status);
  }

  return json.data;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
};
