import { handleOptions, makeRequestId, ok } from '../_shared/response.ts';

Deno.serve((req) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const requestId = makeRequestId();
  const pistonUrl = Deno.env.get('PISTON_URL') ?? '';
  const usePiston =
    Deno.env.get('JUDGE_PROVIDER') === 'piston' ||
    (Boolean(pistonUrl) && !pistonUrl.includes('127.0.0.1') && !pistonUrl.includes('localhost'));

  return ok(
    {
      status: 'ok',
      judge: usePiston ? 'piston' : 'judge0',
      codeRoundsEnabled: Deno.env.get('CODE_ROUNDS_ENABLED') !== 'false',
      serverNow: Date.now(),
    },
    requestId
  );
});
