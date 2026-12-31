import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  GAME_MODE_CONFIG,
  type GameMode,
  type Language,
  type PublicQuestion,
  type Verdict,
} from '@shared/contracts';
import { FIXTURE_DEBUG_QUESTION } from '@shared/fixtures';
import { CodeEditor } from '@/components/CodeEditor';
import { useAuthStore } from '@/features/auth/authStore';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';

interface SoloSnapshot {
  sessionId: string;
  mode: string;
  position: number;
  totalQuestions: number;
  completed: boolean;
  question: PublicQuestion | null;
}

interface SoloSubmitResponse {
  verdict: Verdict;
  message: string | null;
  xpAwarded: number;
  explanation: string | null;
}

export function SoloPage() {
  const { id: sessionId = '' } = useParams();
  const navigate = useNavigate();
  const { profile, fixtureMode, refreshProfile } = useAuthStore();

  const [snapshot, setSnapshot] = useState<SoloSnapshot | null>(
    fixtureMode || !isBackendConfigured
      ? {
          sessionId: 'fixture-solo',
          mode: 'QUICK',
          position: 0,
          totalQuestions: 5,
          completed: false,
          question: FIXTURE_DEBUG_QUESTION,
        }
      : null
  );
  const [editorLang, setEditorLang] = useState<Language>(profile?.selectedLanguage ?? 'JAVA');
  const [selectedOption, setSelectedOption] = useState('');
  const [codeDraft, setCodeDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SoloSubmitResponse | null>(null);
  const [sessionXp, setSessionXp] = useState(0);
  const [error, setError] = useState<string | null>(null);

  usePageTitle(
    snapshot
      ? snapshot.completed
        ? 'Solo Complete'
        : `Solo (${snapshot.position + 1}/${snapshot.totalQuestions})`
      : 'Solo Practice'
  );

  useEffect(() => {
    if (fixtureMode || !isBackendConfigured || !sessionId) return;
    api
      .get<SoloSnapshot>(`/solo/${sessionId}`)
      .then((snap) => setSnapshot(snap))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load solo session'));
  }, [sessionId, fixtureMode]);

  const activeCodeBlock = useMemo(() => {
    if (!snapshot?.question) return null;
    return snapshot.question.codeByLang?.[editorLang] ?? snapshot.question.code;
  }, [snapshot?.question, editorLang]);

  useEffect(() => {
    if (!snapshot?.question) return;
    setCodeDraft(activeCodeBlock?.starterCode ?? '');
    setSelectedOption('');
    setResult(null);
    setError(null);
  }, [snapshot?.question?.id, editorLang, activeCodeBlock]);

  const handleSubmit = async () => {
    if (!snapshot?.question || submitting) return;
    const answer = snapshot.question.type === 'MCQ' ? selectedOption : codeDraft;
    if (!answer) return;

    setSubmitting(true);
    setError(null);
    try {
      if (fixtureMode || !isBackendConfigured) {
        setResult({
          verdict: 'ACCEPTED',
          message: 'Accepted',
          xpAwarded: 20,
          explanation: 'Fixture solo preview.',
        });
        setSessionXp((x) => x + 20);
        return;
      }

      const res = await api.post<SoloSubmitResponse>(`/solo/${snapshot.sessionId}/submit`, {
        language: editorLang,
        answer,
        clientRequestId: crypto.randomUUID(),
      });
      setResult(res);
      if (res.xpAwarded > 0) {
        setSessionXp((x) => x + res.xpAwarded);
        await refreshProfile();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = async () => {
    if (!snapshot) return;
    if (fixtureMode || !isBackendConfigured) {
      navigate('/play?mode=solo');
      return;
    }
    const nextSnap = await api.post<SoloSnapshot>(`/solo/${snapshot.sessionId}/next`);
    setSnapshot(nextSnap);
  };

  const handlePlayAgain = async () => {
    if (fixtureMode || !isBackendConfigured) {
      navigate('/play?mode=solo');
      return;
    }
    const modeParam =
      snapshot?.mode === 'MIX' || snapshot?.mode === 'MCQ_ONLY' || snapshot?.mode === 'CODE_ONLY'
        ? snapshot.mode
        : 'MIX';
    const fresh = await api.post<SoloSnapshot>('/solo/start', { mode: modeParam });
    setSessionXp(0);
    navigate(`/solo/${fresh.sessionId}`, { replace: true });
  };

  if (error && !snapshot) {
    return (
      <div className="max-w-[900px] mx-auto px-4 py-12 flex flex-col gap-4">
        <div className="card p-6 border-wrong text-wrong">{error}</div>
        <button type="button" className="btn w-fit" onClick={() => navigate('/play?mode=solo')}>
          Back to Play Lobby
        </button>
      </div>
    );
  }

  if (!snapshot) {
    return <div className="max-w-[900px] mx-auto px-4 py-12 text-muted">Loading Solo Quick Play...</div>;
  }

  if (snapshot.completed || !snapshot.question) {
    return (
      <div className="max-w-[700px] mx-auto px-4 py-12">
        <div className="card p-8 text-center flex flex-col items-center gap-4">
          <h1
            className="text-[32px] text-action"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            SOLO COMPLETE
          </h1>
          <p className="text-[18px] text-correct font-bold">
            +{sessionXp} XP earned this run
          </p>
          <p className="text-[14px] text-muted">
            Total XP: {profile?.totalXp ?? 0} · Tier: {profile?.tier ?? 'Bronze'}
          </p>
          <div className="flex gap-3 mt-4">
            <button type="button" className="btn btn-main" onClick={handlePlayAgain}>
              Play again
            </button>
            <button type="button" className="btn" onClick={() => navigate('/play?mode=solo')}>
              Back to Play Lobby
            </button>
          </div>
        </div>
      </div>
    );
  }

  const q = snapshot.question;
  const isMcq = q.type === 'MCQ';

  return (
    <div className="max-w-[1200px] mx-auto px-4 py-6 flex flex-col gap-4">
      <header className="card px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px]">
            {GAME_MODE_CONFIG[(snapshot.mode as GameMode) ?? 'MIX']?.shortLabel ?? snapshot.mode}
          </span>
          <span className="text-[14px] font-bold text-muted">
            SOLO {snapshot.position + 1}/{snapshot.totalQuestions}
          </span>
          <span
            className="text-[24px] sm:text-[28px] leading-none text-info"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            QUICK PLAY
          </span>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-[14px] font-bold text-correct tabular-nums">
            Run XP: +{sessionXp}
          </span>
          <button type="button" className="btn py-1.5 px-3 text-[13px]" onClick={() => navigate('/play?mode=solo')}>
            Exit
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 card p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between text-[14px] text-muted">
            <span>{q.topic}</span>
            <span>{q.type} · {q.difficulty}</span>
          </div>

          <p className="text-[18px] leading-[1.6] text-ink max-w-[70ch]">{q.prompt}</p>

          {q.visibleTests.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="text-[14px] font-bold text-muted uppercase">Sample tests</div>
              {q.visibleTests.map((t, i) => (
                <div key={i} className="p-3 bg-raised/60 border border-line/50 rounded-[2px] text-[14px]">
                  <div className="text-muted">Input: <span className="text-ink">{t.input}</span></div>
                  <div className="text-muted">Expected: <span className="text-correct">{t.expectedOutput}</span></div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-auto pt-4 border-t border-line/40 text-[13px] text-muted">
            Reward: {q.type === 'MCQ' ? '+10 XP' : q.type === 'DEBUG' ? '+20 XP' : '+25 XP'} (first solve per question)
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col gap-4">
          {isMcq && q.options ? (
            <div className="card p-6 flex flex-col gap-3">
              {q.options.map((opt) => {
                const selected = selectedOption === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(result)}
                    onClick={() => setSelectedOption(opt.id)}
                    className={`w-full min-h-[48px] px-4 py-3 text-left border rounded-[2px] flex items-center gap-3 ${
                      selected ? 'border-info bg-raised text-ink' : 'border-line bg-surface text-ink hover:bg-raised/60'
                    }`}
                  >
                    <span className="font-bold text-info">{opt.id}.</span>
                    <span>{opt.text}</span>
                  </button>
                );
              })}
            </div>
          ) : activeCodeBlock ? (
            <CodeEditor
              resetKey={`${q.id}:${editorLang}`}
              language={editorLang}
              onLanguageChange={setEditorLang}
              prefix={activeCodeBlock.prefix}
              value={codeDraft}
              suffix={activeCodeBlock.suffix}
              support={activeCodeBlock.support}
              onChange={setCodeDraft}
              disabled={submitting || result?.verdict === 'ACCEPTED'}
            />
          ) : null}

          <div className="card p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex-1 min-w-0">
              {error && <p className="text-[14px] text-wrong">{error}</p>}
              {!error && submitting && <p className="text-[14px] text-info">Running tests...</p>}
              {!error && !submitting && result && (
                <div className="flex flex-col gap-1">
                  <p className={`text-[15px] font-bold ${result.verdict === 'ACCEPTED' ? 'text-correct' : 'text-wrong'}`}>
                    {result.verdict === 'ACCEPTED'
                      ? `✓ Accepted${result.xpAwarded > 0 ? ` (+${result.xpAwarded} XP)` : ' (XP already claimed)'}`
                      : `✗ ${result.verdict}`}
                  </p>
                  {result.message && <p className="text-[13px] text-muted">{result.message}</p>}
                  {result.explanation && result.verdict === 'ACCEPTED' && (
                    <p className="text-[13px] text-ink mt-1">{result.explanation}</p>
                  )}
                </div>
              )}
              {!error && !submitting && !result && (
                <p className="text-[14px] text-muted">Solve to earn XP and climb tiers.</p>
              )}
            </div>

            <div className="flex gap-2 w-full sm:w-auto">
              {(!result || (!isMcq && result.verdict !== 'ACCEPTED')) && (
                <button
                  type="button"
                  className="btn btn-main flex-1 sm:flex-initial"
                  disabled={submitting || (isMcq ? !selectedOption : !codeDraft.trim())}
                  onClick={handleSubmit}
                >
                  {submitting ? 'Running...' : 'SUBMIT'}
                </button>
              )}
              {result && (
                <button type="button" className="btn flex-1 sm:flex-initial border-info text-info" onClick={handleNext}>
                  {snapshot.position + 1 >= snapshot.totalQuestions ? 'Finish' : 'Next →'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
