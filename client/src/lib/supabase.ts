import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
  '';

let clientPromise: Promise<SupabaseClient | null> | null = null;
let pendingToken: string | null = null;

async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) => {
      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      if (pendingToken) {
        client.realtime.setAuth(pendingToken);
      }
      return client;
    });
  }
  return clientPromise;
}

export function setRealtimeToken(token: string | null): void {
  pendingToken = token;
  if (clientPromise && token) {
    void clientPromise.then((client) => {
      if (client) client.realtime.setAuth(token);
    });
  }
}

export function subscribePrivateChannel(
  topic: string,
  handlers: Record<string, (payload: unknown) => void>,
  onStatus?: (status: string) => void
): () => void {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return () => {};

  let disposed = false;
  let activeChannel: RealtimeChannel | null = null;
  let activeClient: SupabaseClient | null = null;

  void getSupabaseClient().then((client) => {
    if (!client || disposed) return;
    activeClient = client;
    const channel: RealtimeChannel = client.channel(topic, {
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
    activeChannel = channel;
  });

  return () => {
    disposed = true;
    if (activeClient && activeChannel) {
      void activeClient.removeChannel(activeChannel);
    }
  };
}
