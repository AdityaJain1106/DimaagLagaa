import { createClient, type RealtimeChannel } from '@supabase/supabase-js';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
  '';

export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

export function setRealtimeToken(token: string | null): void {
  if (supabase && token) {
    supabase.realtime.setAuth(token);
  }
}

export function subscribePrivateChannel(
  topic: string,
  handlers: Record<string, (payload: unknown) => void>,
  onStatus?: (status: string) => void
): () => void {
  if (!supabase) return () => {};

  const channel: RealtimeChannel = supabase.channel(topic, {
    config: { private: true },
  });

  for (const [event, fn] of Object.entries(handlers)) {
    channel.on('broadcast', { event }, (msg) => {
      fn(msg.payload);
    });
  }

  channel.subscribe((status) => {
    onStatus?.(status);
  });

  return () => {
    void supabase.removeChannel(channel);
  };
}
