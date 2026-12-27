import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isBackendConfigured } from '@/lib/api';
import { isFirebaseConfigured, signInWithGoogle } from '@/lib/auth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuthStore } from './authStore';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
  '';

export function LandingPage() {
  usePageTitle();
  const navigate = useNavigate();
  const { profile, error: storeError, enterFixturePreview } = useAuthStore();
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [contact, setContact] = useState('');
  const [category, setCategory] = useState<'BUG' | 'JUDGE' | 'QUESTION' | 'OTHER'>('BUG');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setLocalError(null);
    try {
      await signInWithGoogle();
      navigate('/arena');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contact.trim() || feedbackMsg.trim().length < 5) {
      setFeedbackStatus({ ok: false, text: 'Enter your contact email/name and at least 5 characters.' });
      return;
    }

    setSendingFeedback(true);
    setFeedbackStatus(null);
    try {
      if (isBackendConfigured) {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/feedback`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({
            contact: contact.trim(),
            category,
            message: feedbackMsg.trim(),
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || (json && 'error' in json)) {
          throw new Error(json?.error?.message ?? 'Failed to send report');
        }
      }
      setContact('');
      setFeedbackMsg('');
      setFeedbackStatus({ ok: true, text: 'Thanks! Your report has been logged.' });
    } catch (err) {
      setFeedbackStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not submit feedback',
      });
    } finally {
      setSendingFeedback(false);
    }
  };

  const errMsg = localError ?? storeError;

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Sparse pixel stars */}
      <div className="pointer-events-none fixed inset-0 opacity-40" aria-hidden="true">
        <div className="absolute top-[10%] left-[12%] w-1 h-1 bg-info" />
        <div className="absolute top-[18%] right-[15%] w-1 h-1 bg-action" />
        <div className="absolute top-[55%] left-[8%] w-1 h-1 bg-correct" />
        <div className="absolute bottom-[18%] right-[12%] w-1 h-1 bg-wrong" />
        <div className="absolute bottom-[12%] left-[25%] w-1 h-1 bg-ink" />
      </div>

      <main className="max-w-[960px] mx-auto px-4 py-12 flex flex-col gap-12 relative z-10">
        {/* Hero Card */}
        <section className="card p-6 sm:p-10 flex flex-col gap-6">
          <div className="h-1 w-full bg-line/40 flex">
            <div className="w-1/4 bg-action" />
            <div className="w-1/4 bg-info" />
            <div className="w-1/4 bg-correct" />
            <div className="w-1/4 bg-wrong" />
          </div>

          <div className="flex flex-col gap-3">
            <h1
              className="text-[32px] sm:text-[48px] leading-tight tracking-wide text-ink"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              DIMAAGLAGAA
            </h1>
            <p className="text-[18px] text-ink max-w-[65ch] leading-[1.6]">
              A real-time, 7-round coding battle arena. Race 2–8 players through MCQs, live bug hunts,
              and partial-code challenges in Java, C++, or Python — or grind Solo Quick Play to climb ranks.
            </p>
          </div>

          {errMsg && (
            <div className="p-4 border border-wrong bg-raised text-wrong text-[14px] rounded-[4px]">
              {errMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4">
            {profile ? (
              <button
                type="button"
                className="btn btn-main"
                onClick={() => navigate('/arena')}
              >
                Enter Arena ({profile.username})
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-main"
                disabled={busy || !isFirebaseConfigured}
                onClick={handleGoogleSignIn}
              >
                {busy ? 'Signing in...' : 'Sign in / Sign up with Google'}
              </button>
            )}

            {!isBackendConfigured && !profile && (
              <button
                type="button"
                className="btn text-[14px]"
                onClick={() => {
                  enterFixturePreview();
                  navigate('/arena');
                }}
              >
                Preview UI with Local Fixtures
              </button>
            )}
          </div>

          <p className="text-[14px] text-muted">
            Sign in with any verified Google account. No password setup required.
          </p>
        </section>

        {/* How It Works */}
        <section className="flex flex-col gap-4">
          <h2 className="text-[20px] font-bold text-ink">How a 7-Round Battle Works</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-5 flex flex-col gap-2">
              <div className="text-[14px] font-bold text-info">ROUNDS 1–2 · MCQ</div>
              <div className="text-[16px] font-bold">45s Rapid Fire</div>
              <p className="text-[14px] text-muted leading-[1.5]">
                1 attempt per round. Answers stay hidden until everyone locks in.
              </p>
            </div>
            <div className="card p-5 flex flex-col gap-2">
              <div className="text-[14px] font-bold text-action">ROUNDS 3–5 · DEBUG</div>
              <div className="text-[16px] font-bold">150–180s Bug Hunt</div>
              <p className="text-[14px] text-muted leading-[1.5]">
                Spot and fix the bug in real code. Up to 3 judged attempts per round.
              </p>
            </div>
            <div className="card p-5 flex flex-col gap-2">
              <div className="text-[14px] font-bold text-wrong">ROUNDS 6–7 · PARTIAL</div>
              <div className="text-[16px] font-bold">180–240s Final Boss</div>
              <p className="text-[14px] text-muted leading-[1.5]">
                Complete the core algorithm inside locked starter code.
              </p>
            </div>
            <div className="card p-5 flex flex-col gap-2">
              <div className="text-[14px] font-bold text-correct">XP & RANKS</div>
              <div className="text-[16px] font-bold">Climb Tiers</div>
              <p className="text-[14px] text-muted leading-[1.5]">
                Earn +50 XP for arena wins and +10/+20/+25 XP in Solo Quick Play.
              </p>
            </div>
          </div>
        </section>

        {/* Contact Us / Report Error */}
        <section className="card p-6 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-[20px] font-bold text-ink">Contact Us / Report an Error</h2>
            <p className="text-[14px] text-muted">
              Found a judge bug, broken question, or UI issue? Send it directly to the developer.
            </p>
          </div>

          <form onSubmit={handleFeedback} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-bold text-muted uppercase">Your Email or Name</label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="you@example.com"
                className="px-3 py-2 bg-surface border border-line rounded-[2px] text-ink text-[14px]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-bold text-muted uppercase">Issue Type</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'BUG' | 'JUDGE' | 'QUESTION' | 'OTHER')}
                className="px-3 py-2 bg-surface border border-line rounded-[2px] text-ink text-[14px]"
              >
                <option value="BUG">App / UI Bug</option>
                <option value="JUDGE">Code Judge Error</option>
                <option value="QUESTION">Question / Test Case Issue</option>
                <option value="OTHER">General Feedback</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex flex-col gap-1">
              <label className="text-[13px] font-bold text-muted uppercase">Details</label>
              <textarea
                rows={3}
                value={feedbackMsg}
                onChange={(e) => setFeedbackMsg(e.target.value)}
                placeholder="Describe what happened, which round/language, or share feedback..."
                className="px-3 py-2 bg-surface border border-line rounded-[2px] text-ink text-[14px]"
              />
            </div>

            {feedbackStatus && (
              <div
                className={`sm:col-span-2 text-[14px] font-bold ${
                  feedbackStatus.ok ? 'text-correct' : 'text-wrong'
                }`}
              >
                {feedbackStatus.text}
              </div>
            )}

            <div className="sm:col-span-2">
              <button type="submit" className="btn" disabled={sendingFeedback}>
                {sendingFeedback ? 'Sending...' : 'Send Report'}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
