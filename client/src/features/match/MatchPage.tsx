import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  GAME_MODE_CONFIG,
  ROUND_CONFIG,
  type Language,
  type MatchSnapshot,
  type SubmissionResultEvent,
  type SubmissionStatusEvent,
} from '@shared/contracts';
import {
  FIXTURE_MATCH_COMPLETE,
  FIXTURE_MATCH_DEBUG,
  FIXTURE_MATCH_MCQ,
  FIXTURE_MATCH_REVIEW,
} from '@shared/fixtures';
import { ChampionshipBracket } from '@/components/ChampionshipBracket';
import { CodeEditor } from '@/components/CodeEditor';
import { PixelAvatar } from '@/components/PixelAvatar';
import { PixelBackdrop } from '@/components/PixelBackdrop';
import { TimerDisplay } from '@/components/TimerDisplay';
import { useAuthStore } from '@/features/auth/authStore';
import { api, ApiRequestError, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';
import { subscribePrivateChannel } from '@/lib/supabase';
import { useMatchStore } from './matchStore';

function draftStorageKey(matchId: string, roundNumber: number, lang: Language): string {
  return `dimaag:draft:${matchId}:r${roundNumber}:${lang}`;
}

export function MatchPage() {
  const { id: matchId = '' } = useParams();
  const navigate = useNavigate();
  const { profile, fixtureMode } = useAuthStore();
  const {
    snapshot,
    serverOffset,
    offline,
    setSnapshot,
    setOffline,
    applyPlayerStatus,
    applySubmissionResult,
    clear,
  } = useMatchStore();

  const [selectedOption, setSelectedOption] = useState<string>('');
  const [editorLang, setEditorLang] = useState<Language>(profile?.selectedLanguage ?? 'JAVA');
  const [initialCode, setInitialCode] = useState<string>('');
  const latestCodeRef = useRef<string>('');
  const [submitting, setSubmitting] = useState(false);

  usePageTitle(
    snapshot
      ? snapshot.phase === 'MATCH_COMPLETE'
        ? 'Match Complete'
        : `Round ${snapshot.roundNumber}/${snapshot.totalRounds}`
      : 'Match'
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const pendingReqIdRef = useRef<string | null>(null);

  // Load initial snapshot & subscribe to Realtime
  useEffect(() => {
    if (fixtureMode || !isBackendConfigured) {
      setSnapshot(FIXTURE_MATCH_MCQ);
      return () => clear();
    }

    if (!matchId || !profile) return;

    let active = true;
    let consecutiveFailures = 0;
    const fetchSnapshot = async () => {
      try {
        const snap = await api.get<MatchSnapshot>(`/matches/${matchId}`);
        if (active) {
          consecutiveFailures = 0;
          setSnapshot(snap);
          setOffline(false);
        }
      } catch (err) {
        if (active) {
          const isNetworkOrGateway =
            !navigator.onLine ||
            !(err instanceof ApiRequestError) ||
            err.status >= 502;
          if (isNetworkOrGateway) {
            consecutiveFailures++;
            if (!navigator.onLine || consecutiveFailures >= 2) {
              setOffline(true);
            }
          }
        }
      }
    };

    const handleOnline = () => {
      void fetchSnapshot();
    };
    const handleOffline = () => {
      setOffline(true);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    void fetchSnapshot();

    const unsubPublic = subscribePrivateChannel(
      `match:${matchId}`,
      {
        'submission:status': (payload) => {
          const ev = payload as SubmissionStatusEvent;
          applyPlayerStatus(ev.userId, ev.status);
        },
      },
      (status) => {
        if (status === 'SUBSCRIBED') {
          setOffline(false);
          void fetchSnapshot();
        }
      }
    );

    const unsubPrivate = subscribePrivateChannel(`match:${matchId}:user:${profile.id}`, {
      'match:state': (payload) => {
        setSnapshot(payload as MatchSnapshot);
      },
      'submission:result': (payload) => {
        applySubmissionResult(payload as SubmissionResultEvent);
        setSubmitting(false);
        pendingReqIdRef.current = null;
      },
      'match:error': (payload) => {
        const err = payload as { message?: string };
        setSubmitError(err.message ?? 'Match error');
        setSubmitting(false);
      },
    });

    // Poll fallback for phase deadline transitions, early-lock advances, or offline recovery
    let lastSyncAt = Date.now();
    const pollId = window.setInterval(() => {
      const state = useMatchStore.getState();
      const cur = state.snapshot;
      const nowMs = Date.now();
      const overdue = Boolean(
        cur?.phaseEndsAt && nowMs + state.serverOffset >= cur.phaseEndsAt + 100
      );
      const iAmLocked = Boolean(
        cur?.me &&
          (cur.me.verdict === 'ACCEPTED' ||
            (cur.question?.type === 'MCQ' && cur.me.verdict !== 'INTERNAL_ERROR'))
      );
      const fastSyncPhase = Boolean(
        cur &&
          (cur.phase === 'COUNTDOWN' ||
            cur.phase === 'ROUND_SETTLING' ||
            cur.phase === 'ROUND_REVIEW' ||
            (cur.phase === 'ROUND_ACTIVE' && iAmLocked))
      );
      const syncIntervalMs = fastSyncPhase ? 1000 : 3000;
      const periodicSync =
        cur &&
        cur.phase !== 'MATCH_COMPLETE' &&
        cur.phase !== 'ABANDONED' &&
        nowMs - lastSyncAt >= syncIntervalMs;

      if (state.offline || overdue || periodicSync) {
        lastSyncAt = nowMs;
        void fetchSnapshot();
      }
    }, 500);

    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(pollId);
      unsubPublic();
      unsubPrivate();
      clear();
    };
  }, [
    matchId,
    profile,
    fixtureMode,
    setSnapshot,
    setOffline,
    applyPlayerStatus,
    applySubmissionResult,
    clear,
  ]);

  const activeCodeBlock = useMemo(() => {
    if (!snapshot?.question) return null;
    return snapshot.question.codeByLang?.[editorLang] ?? snapshot.question.code;
  }, [snapshot?.question, editorLang]);

  const editorResetKey = snapshot?.question
    ? `${snapshot.matchId}:${snapshot.roundNumber}:${snapshot.question.id}:${editorLang}`
    : '';

  const draftTimerRef = useRef<number | null>(null);
  const activeDraftKeyRef = useRef<string | null>(null);

  // Sync editor initial value ONLY when matchId / roundNumber / question.id / editorLang changes
  useEffect(() => {
    if (draftTimerRef.current !== null && activeDraftKeyRef.current) {
      window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
      window.sessionStorage.setItem(activeDraftKeyRef.current, latestCodeRef.current);
    }

    if (!snapshot?.question) return;
    const key = draftStorageKey(snapshot.matchId, snapshot.roundNumber, editorLang);
    activeDraftKeyRef.current = key;
    const saved = window.sessionStorage.getItem(key);
    const nextCode = saved !== null ? saved : (activeCodeBlock?.starterCode ?? '');
    latestCodeRef.current = nextCode;
    setInitialCode(nextCode);
    setSelectedOption('');
    setSubmitError(null);
    pendingReqIdRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorResetKey]);

  const handleCodeChange = (val: string) => {
    latestCodeRef.current = val;
    if (!snapshot) return;
    const key = draftStorageKey(snapshot.matchId, snapshot.roundNumber, editorLang);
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

  const roundMeta = useMemo(() => {
    if (snapshot?.format === 'CHAMPIONSHIP' && snapshot.championship) {
      const stage = snapshot.championship.stage;
      if (stage === 'QF') return { name: 'Quarterfinals' };
      if (stage === 'SF') return { name: 'Semifinals' };
      return { name: 'Grand Final' };
    }
    const mode = snapshot?.mode ?? 'MIX';
    const rNum = snapshot?.roundNumber ?? 1;
    const total = snapshot?.totalRounds ?? 7;
    if (rNum === total) {
      return { name: 'Final Boss' };
    }
    if (mode === 'MIX') {
      return ROUND_CONFIG.find((r) => r.roundNumber === rNum) ?? ROUND_CONFIG[0];
    }
    if (mode === 'MCQ_ONLY') {
      return { name: 'Rapid MCQ' };
    }
    return { name: snapshot?.question?.type === 'PARTIAL' ? 'Code Sprint' : 'Bug Hunter' };
  }, [
    snapshot?.format,
    snapshot?.championship,
    snapshot?.mode,
    snapshot?.roundNumber,
    snapshot?.totalRounds,
    snapshot?.question?.type,
  ]);

  const cooldownUntilMs = Math.max(
    snapshot?.championship?.mcqCooldownUntil ?? 0,
    snapshot?.me?.cooldownUntil ?? 0
  );
  const [cooldownLeftSec, setCooldownLeftSec] = useState(0);

  useEffect(() => {
    const update = () => {
      const rem = Math.max(0, Math.ceil((cooldownUntilMs - Date.now()) / 1000));
      setCooldownLeftSec(rem);
    };
    update();
    if (cooldownUntilMs <= Date.now()) return;
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [cooldownUntilMs]);

  const handleSubmit = async () => {
    if (!snapshot?.question || submitting) return;
    const answer = snapshot.question.type === 'MCQ' ? selectedOption : latestCodeRef.current;
    if (!answer) return;

    setSubmitting(true);
    setSubmitError(null);
    if (!pendingReqIdRef.current) {
      pendingReqIdRef.current = crypto.randomUUID();
    }

    try {
      if (fixtureMode || !isBackendConfigured) {
        applySubmissionResult({
          id: crypto.randomUUID(),
          attemptNumber: 1,
          attemptsRemaining: snapshot.question.type === 'MCQ' ? 0 : 2,
          verdict: 'ACCEPTED',
          solveMs: 12_000,
          message: snapshot.question.type === 'MCQ' ? 'Answer locked' : 'Accepted',
          testResults: [],
          roundNumber: snapshot.roundNumber,
        });
        pendingReqIdRef.current = null;
        return;
      }

      const res = await api.post<SubmissionResultEvent>('/submissions', {
        matchId: snapshot.matchId,
        roundNumber: snapshot.roundNumber,
        language: editorLang,
        answer,
        clientRequestId: pendingReqIdRef.current,
      });
      applySubmissionResult(res);
      pendingReqIdRef.current = null;
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (!snapshot) {
    return (
      <div className="max-w-[1100px] mx-auto px-4 py-12 text-muted">
        Loading match...
      </div>
    );
  }

  const meParticipant = snapshot.participants.find((p) => p.id === profile?.id);
  const mySub = snapshot.me;
  const isMcq = snapshot.question?.type === 'MCQ';
  const isChampionship = snapshot.format === 'CHAMPIONSHIP';
  const champ = snapshot.championship ?? null;
  const myChampStatus = meParticipant?.championshipStatus ?? 'ACTIVE';
  const isSpectatingChamp =
    isChampionship && (myChampStatus === 'ELIMINATED' || myChampStatus === 'QUALIFIED');

  const lockedOut = isChampionship
    ? snapshot.phase !== 'ROUND_ACTIVE' ||
      submitting ||
      myChampStatus !== 'ACTIVE' ||
      mySub?.verdict === 'PENDING' ||
      mySub?.verdict === 'ACCEPTED' ||
      (isMcq && cooldownLeftSec > 0) ||
      (!isMcq && mySub !== null && mySub.attemptsRemaining <= 0)
    : snapshot.phase !== 'ROUND_ACTIVE' ||
      submitting ||
      mySub?.verdict === 'PENDING' ||
      mySub?.verdict === 'ACCEPTED' ||
      (mySub !== null && mySub.attemptsRemaining <= 0) ||
      (isMcq && mySub !== null && mySub.verdict !== 'INTERNAL_ERROR');

  return (
    <div className="max-w-[1200px] mx-auto px-4 py-4 flex flex-col gap-4">
      {/* Fixture preview switcher */}
      {fixtureMode && (
        <div className="card p-2 flex flex-wrap items-center gap-2 text-[12px]">
          <span className="text-muted px-2">Fixture preview:</span>
          <button type="button" className="btn py-1 px-2 text-[12px]" onClick={() => setSnapshot(FIXTURE_MATCH_MCQ)}>
            R1 MCQ
          </button>
          <button type="button" className="btn py-1 px-2 text-[12px]" onClick={() => setSnapshot(FIXTURE_MATCH_DEBUG)}>
            R3 Debug
          </button>
          <button type="button" className="btn py-1 px-2 text-[12px]" onClick={() => setSnapshot(FIXTURE_MATCH_REVIEW)}>
            Review
          </button>
          <button type="button" className="btn py-1 px-2 text-[12px]" onClick={() => setSnapshot(FIXTURE_MATCH_COMPLETE)}>
            Final Result
          </button>
        </div>
      )}

      {/* Offline banner */}
      {offline && (
        <div className="card p-3 border-wrong bg-raised text-wrong text-[14px] font-bold">
          Reconnecting. The clock is still running
        </div>
      )}

      {/* Sticky Header */}
      <header className="sticky top-0 z-20 card px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          {isChampionship && (
            <span className="text-[12px] font-bold px-2 py-0.5 border border-action text-action rounded-[2px]">
              CHAMPIONSHIP
            </span>
          )}
          <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px]">
            {GAME_MODE_CONFIG[snapshot.mode ?? 'MIX'].shortLabel}
          </span>
          <span className="text-[14px] font-bold text-muted">
            ROUND {snapshot.roundNumber}/{snapshot.totalRounds}
          </span>
          {isChampionship && champ && (
            <span className="text-[12px] font-bold px-2 py-0.5 border border-correct text-correct rounded-[2px] tabular-nums">
              {champ.spotsRemaining} / {champ.spotsTotal} SPOTS LEFT
            </span>
          )}
          {isChampionship && champ?.suddenDeath && (
            <span className="text-[12px] font-bold px-2 py-0.5 border border-wrong text-wrong rounded-[2px]">
              SUDDEN DEATH
            </span>
          )}
          <span
            className={`text-[24px] sm:text-[32px] leading-none uppercase ${
              snapshot.roundNumber === snapshot.totalRounds ? 'text-wrong' : 'text-ink'
            }`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {roundMeta.name}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <TimerDisplay phaseEndsAt={snapshot.phaseEndsAt} serverOffset={serverOffset} />
          {!isChampionship && (
            <div className="text-[16px] font-bold text-info tabular-nums">
              You: {meParticipant?.score ?? 0}
            </div>
          )}
          {snapshot.phase !== 'MATCH_COMPLETE' && snapshot.phase !== 'ABANDONED' && (
            <button
              type="button"
              className="btn py-1.5 px-3 text-[13px]"
              onClick={async () => {
                if (!fixtureMode && isBackendConfigured) {
                  await api.post(`/matches/${snapshot.matchId}/leave`).catch(() => {});
                }
                navigate('/arena');
              }}
            >
              Leave
            </button>
          )}
        </div>
      </header>

      {/* COUNTDOWN */}
      {snapshot.phase === 'COUNTDOWN' && (
        <div className="card p-12 text-center flex flex-col items-center gap-4">
          <div
            className={`text-[36px] sm:text-[48px] ${
              snapshot.roundNumber === snapshot.totalRounds ? 'text-wrong' : 'text-action'
            }`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {roundMeta.name}
          </div>
          <p className="text-[18px] text-muted">Get ready. Round {snapshot.roundNumber} starts soon.</p>
        </div>
      )}

      {/* ROUND_SETTLING */}
      {snapshot.phase === 'ROUND_SETTLING' && (
        <div className="card p-12 text-center flex flex-col items-center gap-4">
          <div className="text-[20px] font-bold text-info">Settling round...</div>
          <p className="text-[14px] text-muted">Waiting for pending submissions to finish judging.</p>
        </div>
      )}

      {/* ROUND_ACTIVE: Championship Spectator / Qualified View */}
      {snapshot.phase === 'ROUND_ACTIVE' && isChampionship && isSpectatingChamp && champ && (
        <div className="flex flex-col gap-4">
          <div
            className={`card card-pixel p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
              myChampStatus === 'QUALIFIED' ? 'border-correct' : 'border-wrong'
            }`}
          >
            <div>
              <div
                className={`text-[20px] font-bold ${
                  myChampStatus === 'QUALIFIED' ? 'text-correct' : 'text-wrong'
                }`}
              >
                {myChampStatus === 'QUALIFIED'
                  ? '✓ QUALIFIED — ADVANCING TO NEXT ROUND'
                  : 'ELIMINATED — SPECTATOR MODE'}
              </div>
              <p className="text-[14px] text-muted mt-1">
                {myChampStatus === 'QUALIFIED'
                  ? 'You locked in a qualifying spot. Waiting for remaining spots to fill.'
                  : 'Watch the live bracket unfold while active players battle for the remaining spots.'}
              </p>
            </div>
            <div className="px-3 py-2 border border-info rounded-[2px] bg-raised text-info font-bold text-[14px] tabular-nums shrink-0">
              {champ.spotsRemaining} / {champ.spotsTotal} SPOTS LEFT
            </div>
          </div>

          <div className="card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {snapshot.participants.map((p) => {
              const st = p.championshipStatus ?? 'ACTIVE';
              return (
                <div
                  key={p.id}
                  className={`p-3 border rounded-[2px] flex items-center justify-between gap-2 ${
                    p.id === profile?.id ? 'border-info bg-raised' : 'border-line bg-surface'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <PixelAvatar seed={p.id} size={28} />
                    <span className="truncate font-bold text-[13px] text-ink">{p.username}</span>
                  </div>
                  <span
                    className={`text-[12px] font-bold shrink-0 ${
                      st === 'QUALIFIED'
                        ? 'text-correct'
                        : st === 'ELIMINATED'
                          ? 'text-wrong'
                          : 'text-muted'
                    }`}
                  >
                    {st === 'QUALIFIED' ? 'Qualified' : st === 'ELIMINATED' ? 'Eliminated' : 'Solving'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ROUND_ACTIVE */}
      {snapshot.phase === 'ROUND_ACTIVE' && snapshot.question && !isSpectatingChamp && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Prompt + Visible Tests + Attempts */}
          <div className="lg:col-span-5 card p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between text-[14px] text-muted">
              <span>{snapshot.question.topic}</span>
              <span>{snapshot.question.difficulty}</span>
            </div>

            <p className="text-[18px] leading-[1.6] text-ink max-w-[70ch]">
              {snapshot.question.prompt}
            </p>

            {snapshot.question.visibleTests.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="text-[14px] font-bold text-muted uppercase">Sample tests</div>
                {snapshot.question.visibleTests.map((t, i) => (
                  <div key={i} className="p-3 bg-raised/60 border border-line/50 rounded-[2px] text-[14px]">
                    <div className="text-muted">Input: <span className="text-ink">{t.input}</span></div>
                    <div className="text-muted">Expected: <span className="text-correct">{t.expectedOutput}</span></div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-auto pt-4 border-t border-line/40 text-[14px] text-muted">
              {isChampionship && isMcq ? (
                <span>
                  MCQ Cooldown:{' '}
                  <span className={`font-bold ${cooldownLeftSec > 0 ? 'text-wrong' : 'text-correct'}`}>
                    {cooldownLeftSec > 0 ? `${cooldownLeftSec}s` : 'Ready (5s on miss)'}
                  </span>
                </span>
              ) : (
                <>
                  Attempts left:{' '}
                  <span className="text-ink font-bold">
                    {mySub ? mySub.attemptsRemaining : isMcq ? 1 : 3}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right: MCQ Options or CodeMirror 6 + Submit + Verdict */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {isMcq && snapshot.question.options ? (
              <div className="card p-6 flex flex-col gap-3">
                {snapshot.question.options.map((opt) => {
                  const selected = selectedOption === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={lockedOut}
                      onClick={() => setSelectedOption(opt.id)}
                      className={`w-full min-h-[48px] px-4 py-3 text-left border rounded-[2px] flex items-center gap-3 transition-colors ${
                        selected
                          ? 'border-info bg-raised text-ink'
                          : 'border-line bg-surface text-ink hover:bg-raised/60'
                      } disabled:opacity-60`}
                    >
                      <span className="font-bold text-info">{opt.id}.</span>
                      <span>{opt.text}</span>
                    </button>
                  );
                })}
                {!isChampionship && mySub && mySub.verdict !== 'INTERNAL_ERROR' && (
                  <p className="text-[14px] text-info mt-2">
                    Answer locked. Result after the round
                  </p>
                )}
                {isChampionship && cooldownLeftSec > 0 && (
                  <p className="text-[14px] text-wrong font-bold mt-2">
                    Wrong answer — retry in {cooldownLeftSec}s
                  </p>
                )}
              </div>
            ) : activeCodeBlock ? (
              <CodeEditor
                resetKey={editorResetKey}
                language={editorLang}
                onLanguageChange={setEditorLang}
                prefix={activeCodeBlock.prefix}
                value={initialCode}
                suffix={activeCodeBlock.suffix}
                support={activeCodeBlock.support}
                onChange={handleCodeChange}
                disabled={lockedOut}
              />
            ) : null}

            {/* Verdict & Submit row */}
            <div className="card p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <VerdictBanner
                  sub={mySub}
                  submitting={submitting}
                  error={submitError}
                  isMcq={Boolean(isMcq)}
                  isChampionship={isChampionship}
                  cooldownLeftSec={cooldownLeftSec}
                />
              </div>

              <button
                type="button"
                className="btn btn-main shrink-0 w-full sm:w-auto"
                disabled={lockedOut || (isMcq && !selectedOption)}
                onClick={handleSubmit}
              >
                {submitting || mySub?.verdict === 'PENDING' ? (
                  <span className="flex items-center gap-2">
                    Running tests
                    <span className="pixel-loader inline-flex gap-1">
                      <span className="w-1.5 h-1.5 bg-surface inline-block" />
                      <span className="w-1.5 h-1.5 bg-surface inline-block" />
                      <span className="w-1.5 h-1.5 bg-surface inline-block" />
                    </span>
                  </span>
                ) : isChampionship && isMcq && cooldownLeftSec > 0 ? (
                  `WAIT ${cooldownLeftSec}S`
                ) : (
                  'SUBMIT'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ROUND_REVIEW: Championship Bracket Reveal */}
      {snapshot.phase === 'ROUND_REVIEW' && isChampionship && champ && (
        <div className="flex flex-col gap-4">
          <div className="card p-5 flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h2
                className="text-[24px] text-action leading-none"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                BRACKET UPDATE
              </h2>
              <p className="text-[14px] text-muted mt-1">
                Next round starts automatically in a few seconds.
              </p>
            </div>
            <span className="text-[13px] font-bold text-info">
              {champ.qualifiedCount} Qualified
            </span>
          </div>
          <ChampionshipBracket
            bracket={champ.bracket}
            currentRound={snapshot.roundNumber}
            totalRounds={snapshot.totalRounds}
            myId={profile?.id}
          />
        </div>
      )}

      {/* ROUND_REVIEW */}
      {snapshot.phase === 'ROUND_REVIEW' && !isChampionship && snapshot.lastResult && (
        <div className="flex flex-col gap-6">
          <div className="card p-6 flex flex-col gap-4">
            <div className="flex items-baseline justify-between flex-wrap gap-4">
              <div className="flex items-baseline gap-4 flex-wrap">
                <div
                  className={`text-[40px] font-bold tabular-nums ${
                    (snapshot.lastResult.myResult?.totalPoints ?? 0) > 0 ? 'text-correct' : 'text-wrong'
                  }`}
                >
                  +{snapshot.lastResult.myResult?.totalPoints ?? 0}
                </div>
                {snapshot.lastResult.myResult && (
                  <div className="text-[14px] text-muted tabular-nums">
                    Base: {snapshot.lastResult.myResult.basePoints} · Speed bonus: +
                    {snapshot.lastResult.myResult.speedBonus}
                  </div>
                )}
              </div>
              {snapshot.lastResult.speedBonusReason && (
                <div className="text-[14px] text-muted">{snapshot.lastResult.speedBonusReason}</div>
              )}
            </div>

            {snapshot.lastResult.correctOptionId && (
              <div className="text-[16px]">
                Correct answer: <span className="text-correct font-bold">{snapshot.lastResult.correctOptionId}</span>
              </div>
            )}

            {snapshot.lastResult.referenceSolution && (
              <pre className="p-4 bg-raised border border-line/60 rounded-[2px] text-[14px] overflow-x-auto text-correct">
                <code>{snapshot.lastResult.referenceSolution}</code>
              </pre>
            )}

            {snapshot.lastResult.explanation && (
              <p className="text-[16px] text-ink leading-[1.6]">{snapshot.lastResult.explanation}</p>
            )}
          </div>

          {snapshot.standings && (
            <div className="flex flex-col gap-2">
              <div className="text-[14px] font-bold text-muted uppercase tracking-wider">
                Scoreboard — Next round starts together
              </div>
              <StandingsTable standings={snapshot.standings} myId={profile?.id} />
            </div>
          )}
        </div>
      )}

      {/* MATCH_COMPLETE / ABANDONED */}
      {(snapshot.phase === 'MATCH_COMPLETE' || snapshot.phase === 'ABANDONED') && (
        <div className="flex flex-col gap-8">
          {snapshot.phase === 'MATCH_COMPLETE' && <PixelBackdrop />}
          <div className={`card p-8 text-center flex flex-col items-center gap-4 ${snapshot.phase === 'MATCH_COMPLETE' ? 'card-pixel-lg' : ''}`}>
            <div className="flex items-center gap-2 flex-wrap justify-center">
              {isChampionship && (
                <span className="text-[12px] font-bold px-2 py-0.5 border border-action text-action rounded-[2px]">
                  CHAMPIONSHIP
                </span>
              )}
              <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px]">
                {GAME_MODE_CONFIG[snapshot.mode ?? 'MIX'].label}
              </span>
            </div>
            <h2
              className="text-[32px] sm:text-[40px] text-action"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {snapshot.phase === 'ABANDONED'
                ? 'MATCH ABANDONED'
                : isChampionship
                  ? 'CHAMPIONSHIP COMPLETE'
                  : 'MATCH COMPLETE'}
            </h2>

            {isChampionship && champ ? (
              <div className="w-full mt-2">
                <ChampionshipBracket
                  bracket={champ.bracket}
                  currentRound={snapshot.roundNumber}
                  totalRounds={snapshot.totalRounds}
                  myId={profile?.id}
                />
              </div>
            ) : (
              snapshot.standings &&
              snapshot.standings.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-[700px] mt-4">
                  {snapshot.standings.slice(0, 3).map((s) => (
                    <div
                      key={s.id}
                      className={`card p-4 flex flex-col items-center gap-2 ${
                        s.position === 1 ? 'border-action' : ''
                      }`}
                    >
                      <div
                        className="text-[28px] text-action"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        #{s.position}
                      </div>
                      <PixelAvatar seed={s.id} size={48} />
                      <div className="font-bold text-ink">{s.username}</div>
                      <div className="text-[14px] text-info tabular-nums">{s.score} pts</div>
                      {s.xpEarned ? (
                        <div className="text-[14px] text-correct font-bold">+{s.xpEarned} XP</div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
              {snapshot.roomCode && (
                <button
                  type="button"
                  className="btn border-info text-info hover:bg-raised"
                  onClick={() => navigate(`/room/${snapshot.roomCode}`)}
                >
                  Return to Lobby
                </button>
              )}
              <button
                type="button"
                className="btn btn-main"
                onClick={() => navigate('/arena')}
              >
                Play again
              </button>
            </div>
            <button
              type="button"
              className="text-[13px] text-muted hover:text-info underline bg-transparent border-0 cursor-pointer"
              onClick={() => navigate('/arena')}
            >
              Back to Arena Home
            </button>
          </div>

          {!isChampionship && snapshot.standings && (
            <StandingsTable standings={snapshot.standings} myId={profile?.id} />
          )}
        </div>
      )}

      {/* Participant status bar */}
      {snapshot.phase === 'ROUND_ACTIVE' && (
        <footer className="card p-3 flex flex-wrap gap-4">
          {snapshot.participants.map((p) => {
            const cStatus = p.championshipStatus;
            const statusText = isChampionship
              ? cStatus === 'QUALIFIED'
                ? 'Qualified'
                : cStatus === 'ELIMINATED'
                  ? 'Eliminated'
                  : 'Solving'
              : p.status === 'SUBMITTED'
                ? 'Submitted'
                : 'Solving';
            const statusCls = isChampionship
              ? cStatus === 'QUALIFIED'
                ? 'text-correct font-bold'
                : cStatus === 'ELIMINATED'
                  ? 'text-wrong'
                  : 'text-muted'
              : p.status === 'SUBMITTED'
                ? 'text-info font-bold'
                : 'text-muted';
            return (
              <div key={p.id} className="flex items-center gap-2 text-[14px]">
                <PixelAvatar seed={p.id} size={24} />
                <span className={p.id === profile?.id ? 'text-info font-bold' : 'text-ink'}>
                  {p.username}
                </span>
                <span className={statusCls}>{statusText}</span>
              </div>
            );
          })}
        </footer>
      )}
    </div>
  );
}

function VerdictBanner({
  sub,
  submitting,
  error,
  isMcq,
  isChampionship,
  cooldownLeftSec,
}: {
  sub: MatchSnapshot['me'];
  submitting: boolean;
  error: string | null;
  isMcq: boolean;
  isChampionship: boolean;
  cooldownLeftSec: number;
}) {
  if (error) return <p className="text-[14px] text-wrong">{error}</p>;
  if (submitting || sub?.verdict === 'PENDING') {
    return <p className="text-[14px] text-info">Running tests...</p>;
  }
  if (!sub) return <p className="text-[14px] text-muted">Ready to submit.</p>;

  if (isMcq && sub.verdict !== 'INTERNAL_ERROR') {
    if (isChampionship) {
      if (sub.verdict === 'ACCEPTED') {
        return <p className="text-[16px] font-bold text-correct">✓ Qualified!</p>;
      }
      return (
        <p className="text-[14px] font-bold text-wrong">
          {cooldownLeftSec > 0 ? `✗ Wrong answer. Cooldown ${cooldownLeftSec}s` : '✗ Wrong answer. Ready to retry'}
        </p>
      );
    }
    return <p className="text-[14px] text-info">Answer locked. Result after the round</p>;
  }

  switch (sub.verdict) {
    case 'ACCEPTED':
      return <p className="text-[16px] font-bold text-correct">✓ Accepted</p>;
    case 'WRONG_ANSWER':
      return (
        <div className="flex flex-col gap-1">
          <p className="text-[14px] font-bold text-wrong">
            ✗ Wrong answer. {sub.attemptsRemaining} attempts left
          </p>
          {sub.message && <p className="text-[13px] text-muted">{sub.message}</p>}
        </div>
      );
    case 'COMPILE_ERROR':
      return (
        <div className="flex flex-col gap-2">
          <p className="text-[14px] font-bold text-wrong">Doesn't compile</p>
          {sub.message && (
            <pre className="p-2 bg-raised text-[12px] text-wrong overflow-x-auto rounded-[2px]">
              {sub.message}
            </pre>
          )}
        </div>
      );
    case 'RUNTIME_ERROR':
      return (
        <div className="flex flex-col gap-2">
          <p className="text-[14px] font-bold text-wrong">Your code crashed</p>
          {sub.message && (
            <pre className="p-2 bg-raised text-[12px] text-wrong overflow-x-auto rounded-[2px]">
              {sub.message}
            </pre>
          )}
        </div>
      );
    case 'TIME_LIMIT':
      return <p className="text-[14px] font-bold text-wrong">Too slow. Check for an endless loop</p>;
    case 'INTERNAL_ERROR':
      return <p className="text-[14px] text-muted">The judge failed. This attempt wasn't counted</p>;
    default:
      return null;
  }
}

function StandingsTable({
  standings,
  myId,
}: {
  standings: NonNullable<MatchSnapshot['standings']>;
  myId?: string;
}) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-left text-[14px]">
        <thead className="border-b border-line/60 text-muted">
          <tr>
            <th className="p-3">#</th>
            <th className="p-3">Player</th>
            <th className="p-3">Score</th>
            <th className="p-3">Correct</th>
            <th className="p-3">Solve time</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((s) => (
            <tr
              key={s.id}
              className={`border-b border-line/30 last:border-0 ${
                s.id === myId ? 'bg-raised text-info font-bold' : ''
              }`}
            >
              <td className="p-3 tabular-nums">{s.position}</td>
              <td className="p-3 flex items-center gap-2">
                <PixelAvatar seed={s.id} size={24} />
                <span>{s.username}</span>
              </td>
              <td className="p-3 tabular-nums">{s.score}</td>
              <td className="p-3 tabular-nums">{s.correctCount}</td>
              <td className="p-3 tabular-nums">{(s.totalSolveMs / 1000).toFixed(1)}s</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
