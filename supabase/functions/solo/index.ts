import { buildSource, evaluateJudgeOutput } from '../_shared/buildSource.ts';
import { AuthError, verifyFirebaseAndUpsertUser } from '../_shared/firebaseAuth.ts';
import { executeWithFallback, type SupportedLang } from '../_shared/judgeRunner.ts';
import { fail, handleOptions, makeRequestId, ok } from '../_shared/response.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { SoloStartSchema, SoloSubmitSchema } from '../_shared/validation.ts';

function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  const rand = new Uint32Array(1);
  for (let i = arr.length - 1; i > 0; i--) {
    crypto.getRandomValues(rand);
    const j = rand[0]! % (i + 1);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

type SupportedLang = 'JAVA' | 'CPP' | 'PYTHON';

const WANDBOX_COMPILERS: Record<SupportedLang, string> = {
  JAVA: 'openjdk-jdk-21+35',
  CPP: 'gcc-head',
  PYTHON: 'cpython-3.13.18',
};

const SOLO_XP_BY_TYPE: Record<string, number> = {
  MCQ: 10,
  DEBUG: 20,
  PARTIAL: 25,
};

async function runWandbox(source: string, lang: SupportedLang): Promise<JudgeRunResult> {
  const code = lang === 'JAVA' ? source.replace(/\bpublic\s+class\s+Main\b/, 'class Main') : source;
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

function toPublicQuestion(q: Record<string, unknown>, lang: SupportedLang) {
  const codeMap = (q.code as Record<string, unknown> | null) ?? null;
  return {
    id: q.id,
    questionKey: q.question_key,
    roundNumber: q.round_number,
    type: q.type,
    difficulty: q.difficulty,
    topic: q.topic,
    prompt: q.prompt,
    timeLimitSec: q.time_limit_sec,
    options: q.options ?? null,
    code: codeMap ? (codeMap[lang] ?? codeMap.JAVA ?? null) : null,
    codeByLang: codeMap ?? undefined,
    visibleTests: q.visible_tests ?? [],
  };
}

async function buildSoloSnapshot(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  session: Record<string, unknown>,
  preferredLang: SupportedLang
) {
  const questionIds = (session.question_ids as string[]) ?? [];
  const pos = Number(session.position ?? 0);
  const completed = Boolean(session.completed_at) || pos >= questionIds.length;
  const currentQId = !completed ? questionIds[pos] : null;

  let currentQuestion = null;
  if (currentQId) {
    const { data: q } = await supabase
      .from('questions')
      .select('id, question_key, round_number, type, difficulty, topic, prompt, time_limit_sec, options, code, visible_tests')
      .eq('id', currentQId)
      .single();
    if (q) currentQuestion = toPublicQuestion(q, preferredLang);
  }

  return {
    sessionId: session.id,
    mode: session.mode,
    position: pos,
    totalQuestions: questionIds.length,
    completed,
    question: currentQuestion,
  };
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

    if (req.method === 'POST' && sub === 'start') {
      const rawBody = await req.json().catch(() => ({}));
      const parsed = SoloStartSchema.safeParse(rawBody ?? {});
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid solo mode', requestId, 400, req);
      }

      const codeEnabled = Deno.env.get('CODE_ROUNDS_ENABLED') !== 'false';
      const mode = codeEnabled ? parsed.data.mode : 'MCQ_ONLY';

      const { data: allQs } = await supabase
        .from('questions')
        .select('id, type, question_sets!inner(status)')
        .eq('question_sets.status', 'PUBLISHED');

      if (!allQs || allQs.length === 0) {
        return fail('INTERNAL_ERROR', 'No published questions available', requestId, 500);
      }

      const mcqs = secureShuffle(allQs.filter((q) => q.type === 'MCQ'));
      const debugs = secureShuffle(allQs.filter((q) => q.type === 'DEBUG'));
      const partials = secureShuffle(allQs.filter((q) => q.type === 'PARTIAL'));

      let picked: typeof allQs = [];
      if (mode === 'MCQ_ONLY') {
        picked = mcqs.slice(0, 10);
      } else if (mode === 'CODE_ONLY') {
        picked = [...debugs.slice(0, 3), ...partials.slice(0, 2)];
      } else {
        picked = [...mcqs.slice(0, 2), ...debugs.slice(0, 3), ...partials.slice(0, 2)];
      }

      if (picked.length === 0) {
        return fail('INTERNAL_ERROR', 'Not enough published questions for this mode', requestId, 500);
      }
      const questionIds = picked.map((q) => q.id);

      const { data: session, error } = await supabase
        .from('solo_sessions')
        .insert({
          user_id: user.id,
          mode,
          question_ids: questionIds,
          position: 0,
        })
        .select('*')
        .single();

      if (error || !session) {
        return fail('INTERNAL_ERROR', error?.message ?? 'Could not start solo session', requestId, 500);
      }

      const snap = await buildSoloSnapshot(supabase, session, user.selected_language);
      return ok(snap, requestId, 201);
    }

    if (req.method === 'POST' && sub === 'submit' && prev) {
      const sessionId = prev;
      const rawBody = await req.json().catch(() => null);
      const parsed = SoloSubmitSchema.safeParse(rawBody);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid submission payload', requestId, 400, req);
      }
      const { language, answer, clientRequestId } = parsed.data;

      const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
      const { count: recentCount } = await supabase
        .from('submissions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('received_at', oneMinAgo);
      if ((recentCount ?? 0) >= 20) {
        return fail('RATE_LIMITED', 'Too many submissions. Please wait a moment.', requestId, 429, req);
      }

      const { data: session } = await supabase
        .from('solo_sessions')
        .select('*')
        .eq('id', sessionId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!session) return fail('NOT_FOUND', 'Solo session not found', requestId, 404);
      if (session.completed_at) return fail('ROUND_CLOSED', 'Solo session already completed', requestId, 409);

      const questionIds = (session.question_ids as string[]) ?? [];
      const pos = Number(session.position ?? 0);
      const qId = questionIds[pos];
      if (!qId) return fail('ROUND_CLOSED', 'No active question', requestId, 409);

      const { data: q } = await supabase.from('questions').select('*').eq('id', qId).single();
      const { data: secret } = await supabase.from('question_secrets').select('*').eq('question_id', qId).single();
      if (!q || !secret) return fail('NOT_FOUND', 'Question not found', requestId, 404);

      let verdict = 'INTERNAL_ERROR';
      let message: string | null = null;
      let testResults: unknown[] = [];

      if (q.type === 'MCQ') {
        const isCorrect = answer.trim() === secret.evaluation?.correctOptionId;
        verdict = isCorrect ? 'ACCEPTED' : 'WRONG_ANSWER';
        message = isCorrect ? 'Correct!' : `Incorrect. Correct answer: ${secret.evaluation?.correctOptionId}`;
      } else {
        const lang = language as SupportedLang;
        const codeParts = q.code?.[lang] ?? q.code?.JAVA ?? { prefix: '', suffix: '', support: '' };
        const probe = secret.code?.[lang]?.probe ?? secret.code?.JAVA?.probe ?? '';
        const nonce = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
        const fullSource = buildSource(codeParts, answer, probe, nonce, lang);

        let runResult = await executeWithFallback(fullSource, lang);
        if (runResult.internalError) {
          runResult = await executeWithFallback(fullSource, lang);
        }
        const graded = evaluateJudgeOutput(runResult, secret.evaluation?.tests ?? [], nonce);
        verdict = graded.verdict;
        message = graded.message;
        testResults = graded.testResults;
      }

      await supabase.from('submissions').upsert(
        {
          solo_session_id: sessionId,
          question_id: q.id,
          user_id: user.id,
          attempt_number: 1,
          client_request_id: clientRequestId,
          verdict,
          language,
          answer,
          test_results: testResults,
          message,
        },
        { onConflict: 'user_id,client_request_id' }
      );

      let xpAwarded = 0;
      if (verdict === 'ACCEPTED') {
        const baseXp = SOLO_XP_BY_TYPE[q.type] ?? 10;
        const { data: awarded } = await supabase.rpc('award_solo_question_xp', {
          p_user_id: user.id,
          p_question_key: q.question_key,
          p_amount: baseXp,
        });
        xpAwarded = Number(awarded ?? 0);
      }

      return ok(
        {
          verdict,
          message,
          testResults,
          xpAwarded,
          explanation: secret.explanation ?? null,
        },
        requestId
      );
    }

    if (req.method === 'POST' && sub === 'next' && prev) {
      const sessionId = prev;
      const { data: session } = await supabase
        .from('solo_sessions')
        .select('*')
        .eq('id', sessionId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!session) return fail('NOT_FOUND', 'Solo session not found', requestId, 404);
      const questionIds = (session.question_ids as string[]) ?? [];
      const nextPos = Number(session.position ?? 0) + 1;
      const done = nextPos >= questionIds.length;

      const { data: updated } = await supabase
        .from('solo_sessions')
        .update({
          position: nextPos,
          completed_at: done ? new Date().toISOString() : null,
        })
        .eq('id', sessionId)
        .select('*')
        .single();

      const snap = await buildSoloSnapshot(supabase, updated ?? session, user.selected_language);
      return ok(snap, requestId);
    }

    if (req.method === 'GET' && sub && sub !== 'solo') {
      const { data: session } = await supabase
        .from('solo_sessions')
        .select('*')
        .eq('id', sub)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!session) return fail('NOT_FOUND', 'Solo session not found', requestId, 404);
      const snap = await buildSoloSnapshot(supabase, session, user.selected_language);
      return ok(snap, requestId);
    }

    return fail('NOT_FOUND', 'Unknown solo route', requestId, 404);
  } catch (err) {
    if (err instanceof AuthError) {
      return fail(err.code, err.message, requestId, err.status);
    }
    return fail('INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected error', requestId, 500);
  }
});
