import { buildSource, evaluateJudgeOutput } from '../_shared/buildSource.ts';
import { AuthError, verifyFirebaseAndUpsertUser } from '../_shared/firebaseAuth.ts';
import { executeWithFallback, type SupportedLang } from '../_shared/judgeRunner.ts';
import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { WeeklySubmitSchema } from '../_shared/validation.ts';

type SupportedLang = 'JAVA' | 'CPP' | 'PYTHON';

const WANDBOX_COMPILERS: Record<SupportedLang, string> = {
  JAVA: 'openjdk-jdk-21+35',
  CPP: 'gcc-head',
  PYTHON: 'cpython-3.13.18',
};

async function runWandbox(source: string, lang: SupportedLang): Promise<JudgeRunResult> {
  const code =
    lang === 'JAVA'
      ? source
          .replace(/\bpublic\s+class\s+Main\b/g, 'class Main')
          .replace(/\bpublic\s+class\s+Codec\b/g, 'class Codec')
          .replace(/\bpublic\s+class\s+Solution\b/g, 'class Solution')
      : source;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch('https://wandbox.org/api/compile.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ compiler: WANDBOX_COMPILERS[lang], code }),
      signal: controller.signal,
    });
    if (!res.ok) return { stdout: '', stderr: '', timedOut: false, compileFailed: false, internalError: true };
    const data = await res.json();
    if (data.compiler_error) {
      return { stdout: '', stderr: String(data.compiler_error).slice(0, 16_000), timedOut: false, compileFailed: true };
    }
    const sig = String(data.signal ?? '');
    return {
      stdout: String(data.program_output ?? '').slice(0, 64_000),
      stderr: String(data.program_error ?? '').slice(0, 16_000),
      timedOut: sig === 'SIGKILL' || sig === 'SIGXCPU',
      compileFailed: false,
    };
  } catch {
    return { stdout: '', stderr: '', timedOut: false, compileFailed: false, internalError: true };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const requestId = makeRequestId();
  try {
    const supabase = getSupabaseAdmin();
    const user = await verifyFirebaseAndUpsertUser(req, supabase);
    const url = new URL(req.url);
    const parts = url.pathname.split('/').filter(Boolean);
    const sub = parts[parts.length - 1];
    const prev = parts[parts.length - 2];

    if (req.method === 'GET' && sub === 'weekly') {
      const { data: rows, error } = await supabase
        .from('weekly_challenges')
        .select('id, week_key, slug, problem_number, title, topic, difficulty, xp_reward')
        .order('problem_number', { ascending: true });

      if (error) {
        return fail('INTERNAL_ERROR', error.message, requestId, 500);
      }

      const { data: solves } = await supabase
        .from('weekly_solves')
        .select('challenge_slug, user_id, language, solve_ms, solved_at, users!inner(id, username, avatar)')
        .order('solve_ms', { ascending: true });

      const mySolvedSet = new Set<string>();
      const agg = new Map<
        string,
        { id: string; username: string; avatar: string | null; solvedCount: number; totalSolveMs: number; earliestSolvedAt: number }
      >();

      for (const s of solves ?? []) {
        if (s.user_id === user.id) mySolvedSet.add(s.challenge_slug);
        const u = s.users as { id: string; username: string; avatar: string | null };
        const cur = agg.get(u.id) ?? {
          id: u.id,
          username: u.username,
          avatar: u.avatar,
          solvedCount: 0,
          totalSolveMs: 0,
          earliestSolvedAt: new Date(s.solved_at).getTime(),
        };
        cur.solvedCount += 1;
        cur.totalSolveMs += Number(s.solve_ms);
        cur.earliestSolvedAt = Math.min(cur.earliestSolvedAt, new Date(s.solved_at).getTime());
        agg.set(u.id, cur);
      }

      const leaderboard = [...agg.values()]
        .sort((a, b) => {
          if (b.solvedCount !== a.solvedCount) return b.solvedCount - a.solvedCount;
          if (a.totalSolveMs !== b.totalSolveMs) return a.totalSolveMs - b.totalSolveMs;
          return a.earliestSolvedAt - b.earliestSolvedAt;
        })
        .map((row, idx) => ({
          rank: idx + 1,
          id: row.id,
          username: row.username,
          avatar: row.avatar,
          solvedCount: row.solvedCount,
          totalSolveMs: row.totalSolveMs,
        }));

      return ok(
        {
          weekKey: rows?.[0]?.week_key ?? '2026-W52',
          challenges: (rows ?? []).map((r: Record<string, unknown>) => ({
            id: r.id,
            weekKey: r.week_key,
            slug: r.slug,
            problemNumber: r.problem_number,
            title: r.title,
            topic: r.topic,
            difficulty: r.difficulty,
            xpReward: r.xp_reward,
            solved: mySolvedSet.has(String(r.slug)),
          })),
          leaderboard,
        },
        requestId
      );
    }

    if (req.method === 'GET' && sub && sub !== 'weekly') {
      const slug = sub;
      const { data: r, error } = await supabase
        .from('weekly_challenges')
        .select('id, week_key, slug, problem_number, title, topic, difficulty, xp_reward, prompt, visible_tests, starter_by_lang')
        .eq('slug', slug)
        .maybeSingle();

      if (error || !r) {
        return fail('NOT_FOUND', 'Weekly challenge not found', requestId, 404);
      }

      // Record first-open timestamp for solve time tracking (never resets on refresh)
      await supabase
        .from('weekly_attempts')
        .upsert(
          { challenge_slug: slug, user_id: user.id },
          { onConflict: 'challenge_slug,user_id', ignoreDuplicates: true }
        );

      const { data: solvers } = await supabase
        .from('weekly_solves')
        .select('user_id, language, solve_ms, solved_at, users!inner(id, username, avatar)')
        .eq('challenge_slug', slug)
        .order('solve_ms', { ascending: true })
        .order('solved_at', { ascending: true })
        .limit(20);

      const mySolve = (solvers ?? []).find((s) => s.user_id === user.id);

      return ok(
        {
          challenge: {
            id: r.id,
            weekKey: r.week_key,
            slug: r.slug,
            problemNumber: r.problem_number,
            title: r.title,
            topic: r.topic,
            difficulty: r.difficulty,
            xpReward: r.xp_reward,
            prompt: r.prompt,
            visibleTests: r.visible_tests ?? [],
            starterByLang: r.starter_by_lang,
            solved: Boolean(mySolve),
          },
          solvers: (solvers ?? []).map((s, idx) => {
            const u = s.users as { id: string; username: string; avatar: string | null };
            return {
              rank: idx + 1,
              id: u.id,
              username: u.username,
              avatar: u.avatar,
              language: s.language,
              solveMs: Number(s.solve_ms),
            };
          }),
        },
        requestId
      );
    }

    if (req.method === 'POST' && sub === 'submit' && prev) {
      const slug = prev;
      const rawBody = await req.json().catch(() => null);
      const parsed = WeeklySubmitSchema.safeParse(rawBody);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid submission payload', requestId, 400, req);
      }
      const { language, answer } = parsed.data;

      const { data: challenge } = await supabase
        .from('weekly_challenges')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (!challenge) {
        return fail('NOT_FOUND', 'Weekly challenge not found', requestId, 404);
      }

      const lang = language as SupportedLang;
      const starter = challenge.starter_by_lang?.[lang];
      const secret = challenge.secret_by_lang;
      const probe = secret?.[lang]?.probe ?? '';

      if (!starter || !probe) {
        return fail('VALIDATION_ERROR', `Language ${lang} is not configured for this challenge`, requestId, 400);
      }

      const nonce = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
      const fullSource = buildSource(
        { prefix: starter.prefix ?? '', suffix: starter.suffix ?? '', support: starter.support ?? '' },
        answer,
        probe,
        nonce,
        lang
      );

      let runResult = await executeWithFallback(fullSource, lang);
      if (runResult.internalError) {
        runResult = await executeWithFallback(fullSource, lang);
      }

      const graded = evaluateJudgeOutput(runResult, secret?.tests ?? [], nonce);

      let xpAwarded = 0;
      let solveMs: number | null = null;
      if (graded.verdict === 'ACCEPTED') {
        const { data: attempt } = await supabase
          .from('weekly_attempts')
          .select('started_at')
          .eq('challenge_slug', slug)
          .eq('user_id', user.id)
          .maybeSingle();

        solveMs = attempt?.started_at
          ? Math.max(0, Date.now() - new Date(attempt.started_at).getTime())
          : 0;

        await supabase
          .from('weekly_solves')
          .upsert(
            { challenge_slug: slug, user_id: user.id, language: lang, solve_ms: solveMs },
            { onConflict: 'challenge_slug,user_id', ignoreDuplicates: true }
          );

        const { data: awarded } = await supabase.rpc('award_weekly_xp', {
          p_user_id: user.id,
          p_slug: slug,
          p_amount: Number(challenge.xp_reward ?? 40),
        });
        xpAwarded = Number(awarded ?? 0);
      }

      return ok(
        {
          verdict: graded.verdict,
          message: graded.message,
          testResults: graded.testResults,
          xpAwarded,
          solveMs,
        },
        requestId
      );
    }

    return fail('NOT_FOUND', 'Unknown weekly route', requestId, 404);
  } catch (err) {
    if (err instanceof AuthError) {
      return fail(err.code, err.message, requestId, err.status);
    }
    return fail('INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected error', requestId, 500);
  }
});
