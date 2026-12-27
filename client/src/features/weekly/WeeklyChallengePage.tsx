import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { Language, PublicCodeBlock, Verdict, VisibleTestCase } from '@shared/contracts';
import { CodeEditor } from '@/components/CodeEditor';
import { PixelAvatar } from '@/components/PixelAvatar';
import { useAuthStore } from '@/features/auth/authStore';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';

interface WeeklyChallengeDetail {
  id: string;
  weekKey: string;
  slug: string;
  problemNumber: number;
  title: string;
  topic: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  xpReward: number;
  prompt: string;
  visibleTests: VisibleTestCase[];
  starterByLang: Record<Language, PublicCodeBlock>;
  solved: boolean;
}

interface SolverRow {
  rank: number;
  id: string;
  username: string;
  avatar: string | null;
  language: Language;
  solveMs: number;
}

interface WeeklyDetailResponse {
  challenge: WeeklyChallengeDetail;
  solvers: SolverRow[];
}

interface WeeklySubmitResult {
  verdict: Verdict;
  message: string | null;
  xpAwarded: number;
  solveMs: number | null;
}

function formatSolveTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${(ms / 1000).toFixed(1)}s`;
}

export function WeeklyChallengePage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { profile, fixtureMode, refreshProfile } = useAuthStore();

  const [editorLang, setEditorLang] = useState<Language>(profile?.selectedLanguage ?? 'JAVA');
  const [initialCode, setInitialCode] = useState<string>('');
  const latestCodeRef = useRef<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<WeeklySubmitResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['weekly-challenge', slug],
    queryFn: () => api.get<WeeklyDetailResponse>(`/weekly/${slug}`),
    enabled: Boolean(slug && profile && isBackendConfigured && !fixtureMode),
  });

  const challenge = data?.challenge ?? null;

  usePageTitle(
    challenge ? `${challenge.problemNumber}. ${challenge.title}` : 'Weekly Challenge'
  );

  const activeBlock = useMemo(() => {
    if (!challenge) return null;
    return challenge.starterByLang[editorLang] ?? challenge.starterByLang.JAVA;
  }, [challenge, editorLang]);

  const editorResetKey = challenge ? `${challenge.slug}:${editorLang}` : '';
  const draftTimerRef = useRef<number | null>(null);
  const activeDraftKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (draftTimerRef.current !== null && activeDraftKeyRef.current) {
      window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
      window.sessionStorage.setItem(activeDraftKeyRef.current, latestCodeRef.current);
    }

    if (!challenge || !activeBlock) return;
    const key = `dimaag:weekly:${challenge.slug}:${editorLang}`;
    activeDraftKeyRef.current = key;
    const saved = window.sessionStorage.getItem(key);
    const nextCode = saved ?? activeBlock.starterCode;
    latestCodeRef.current = nextCode;
    setInitialCode(nextCode);
    setResult(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorResetKey]);

  const handleCodeChange = (val: string) => {
    latestCodeRef.current = val;
    if (!challenge) return;
    const key = `dimaag:weekly:${challenge.slug}:${editorLang}`;
    activeDraftKeyRef.current = key;
    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
    }
    draftTimerRef.current = window.setTimeout(() => {
      draftTimerRef.current = null;
      window.sessionStorage.setItem(key, latestCodeRef.current);
    }, 400);
  };

  useEffect(() => {
    return () => {
      if (draftTimerRef.current !== null && activeDraftKeyRef.current) {
        window.clearTimeout(draftTimerRef.current);
        window.sessionStorage.setItem(activeDraftKeyRef.current, latestCodeRef.current);
      }
    };
  }, []);

  const handleSubmit = async () => {
    if (!challenge || submitting) return;
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.post<WeeklySubmitResult>(`/weekly/${challenge.slug}/submit`, {
        language: editorLang,
        answer: latestCodeRef.current,
      });
      setResult(res);
      if (res.verdict === 'ACCEPTED') {
        await refreshProfile();
        await refetch();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) {
    return <div className="max-w-[1200px] mx-auto px-4 py-12 text-muted">Loading challenge...</div>;
  }

  if (!challenge) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 py-12 flex flex-col gap-4">
        <div className="card p-6 text-wrong">Challenge not found.</div>
        <button type="button" className="btn w-fit" onClick={() => navigate('/weekly')}>
          ← Back to Weekly Boss
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 py-6 flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <button type="button" className="btn py-1.5 px-3 text-[13px]" onClick={() => navigate('/weekly')}>
          ← Back to Weekly Boss
        </button>
        <div className="flex items-center gap-3">
          <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px]">
            {challenge.topic}
          </span>
          <span className="text-[13px] font-bold text-wrong">
            {challenge.difficulty} · +{challenge.xpReward} XP
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 card p-6 flex flex-col gap-5">
          <h1 className="text-[20px] font-bold text-ink">
            {challenge.problemNumber}. {challenge.title}
          </h1>

          <p className="text-[16px] leading-[1.6] text-ink">{challenge.prompt}</p>

          {challenge.visibleTests.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="text-[14px] font-bold text-muted uppercase">Sample tests</div>
              {challenge.visibleTests.map((t, i) => (
                <div key={i} className="p-3 bg-raised/60 border border-line/50 rounded-[2px] text-[14px]">
                  <div className="text-muted">Input: <span className="text-ink">{t.input}</span></div>
                  <div className="text-muted">Expected: <span className="text-correct">{t.expectedOutput}</span></div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-auto pt-4 border-t border-line/40 text-[13px] text-muted">
            {challenge.solved ? (
              <span className="text-correct font-bold">✓ Solved · XP claimed</span>
            ) : (
              <span>Solve from scratch to earn +{challenge.xpReward} XP</span>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col gap-4">
          {activeBlock && (
            <CodeEditor
              resetKey={editorResetKey}
              language={editorLang}
              onLanguageChange={setEditorLang}
              prefix={activeBlock.prefix}
              value={initialCode}
              suffix={activeBlock.suffix}
              support={activeBlock.support}
              onChange={handleCodeChange}
              disabled={submitting}
            />
          )}

          <div className="card p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex-1 min-w-0">
              {error && <p className="text-[14px] text-wrong">{error}</p>}
              {!error && submitting && <p className="text-[14px] text-info">Running tests...</p>}
              {!error && !submitting && result && (
                <div className="flex flex-col gap-1">
                  <p className={`text-[15px] font-bold ${result.verdict === 'ACCEPTED' ? 'text-correct' : 'text-wrong'}`}>
                    {result.verdict === 'ACCEPTED'
                      ? `✓ Accepted${result.xpAwarded > 0 ? ` (+${result.xpAwarded} XP)` : ''}${
                          result.solveMs !== null ? ` · ${formatSolveTime(result.solveMs)}` : ''
                        }`
                      : `✗ ${result.verdict}`}
                  </p>
                  {result.message && (
                    <pre className="p-2 bg-raised text-[12px] text-muted overflow-x-auto rounded-[2px]">
                      {result.message}
                    </pre>
                  )}
                </div>
              )}
              {!error && !submitting && !result && (
                <p className="text-[14px] text-muted">Code from scratch using the provided node definition.</p>
              )}
            </div>

            <button
              type="button"
              className="btn btn-main shrink-0 w-full sm:w-auto"
              disabled={submitting}
              onClick={handleSubmit}
            >
              {submitting ? 'Running...' : 'SUBMIT'}
            </button>
          </div>
        </div>
      </div>

      {/* Problem Fastest Solvers */}
      {(data?.solvers?.length ?? 0) > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[18px] font-bold text-ink">Fastest Solvers — #{challenge.problemNumber}</h2>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-line/60 text-muted">
                <tr>
                  <th className="p-3">Rank</th>
                  <th className="p-3">Contestant</th>
                  <th className="p-3">Language</th>
                  <th className="p-3 text-right">Solve Time</th>
                </tr>
              </thead>
              <tbody>
                {data!.solvers.map((s) => (
                  <tr
                    key={s.id}
                    className={`border-b border-line/30 last:border-0 ${
                      s.id === profile?.id ? 'bg-raised text-info font-bold' : ''
                    }`}
                  >
                    <td className="p-3 tabular-nums">#{s.rank}</td>
                    <td className="p-3 flex items-center gap-2">
                      <PixelAvatar seed={s.id} size={24} />
                      <span>{s.username}</span>
                    </td>
                    <td className="p-3">{s.language}</td>
                    <td className="p-3 text-right tabular-nums text-action">{formatSolveTime(s.solveMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
