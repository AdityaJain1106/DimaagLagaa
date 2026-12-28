import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MatrixLoader } from '@/components/MatrixLoader';
import { isBackendConfigured } from '@/lib/api';
import { isFirebaseConfigured, signInWithGoogle } from '@/lib/auth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuthStore } from './authStore';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
  '';

const CODE_ROUNDS_ENABLED = import.meta.env.VITE_CODE_ROUNDS_ENABLED !== 'false';

const PIXEL_DUST = [
  { top: '8%', left: '10%', size: 3, color: 'bg-info', delay: '0s', duration: '5.5s' },
  { top: '14%', left: '78%', size: 4, color: 'bg-action', delay: '0.8s', duration: '6.8s' },
  { top: '22%', left: '24%', size: 2, color: 'bg-line', delay: '1.4s', duration: '5.2s' },
  { top: '28%', left: '88%', size: 3, color: 'bg-info', delay: '0.4s', duration: '7.1s' },
  { top: '38%', left: '6%', size: 3, color: 'bg-action', delay: '2.1s', duration: '6.2s' },
  { top: '44%', left: '92%', size: 2, color: 'bg-line', delay: '1.1s', duration: '5.9s' },
  { top: '52%', left: '16%', size: 4, color: 'bg-info', delay: '2.6s', duration: '7.4s' },
  { top: '58%', left: '82%', size: 3, color: 'bg-line', delay: '0.6s', duration: '6.0s' },
  { top: '66%', left: '32%', size: 2, color: 'bg-action', delay: '1.9s', duration: '5.4s' },
  { top: '72%', left: '68%', size: 3, color: 'bg-info', delay: '0.3s', duration: '6.6s' },
  { top: '80%', left: '12%', size: 3, color: 'bg-line', delay: '1.5s', duration: '5.8s' },
  { top: '86%', left: '86%', size: 4, color: 'bg-action', delay: '2.3s', duration: '7.0s' },
  { top: '18%', left: '52%', size: 2, color: 'bg-info', delay: '1.7s', duration: '6.3s' },
  { top: '74%', left: '48%', size: 2, color: 'bg-line', delay: '0.9s', duration: '5.7s' },
] as const;

const MODE_SHOWCASE = [
  {
    id: 'MIX',
    title: 'MIX',
    rounds: '7 Rounds',
    subtitle: 'The full arena experience.',
    badge: '2 MCQ · 3 Debug · 2 Partial',
    description: 'Balanced rounds testing concepts, bug hunting, and live algorithm fixes.',
    accent: 'text-action border-action/60',
    hoverGlow: 'hover:border-action hover:shadow-[0_0_20px_rgba(255,190,11,0.22)]',
    requiresCode: true,
  },
  {
    id: 'MCQ_ONLY',
    title: 'MCQ ONLY',
    rounds: '10 Rounds',
    subtitle: 'Rapid fire sprint.',
    badge: '10 MCQs · 45s each',
    description: 'Pure concepts and output prediction at high speed against the clock.',
    accent: 'text-info border-info/60',
    hoverGlow: 'hover:border-info hover:shadow-[0_0_20px_rgba(77,238,234,0.24)]',
    requiresCode: false,
  },
  {
    id: 'CODE_ONLY',
    title: 'CODE ONLY',
    rounds: '5 Rounds',
    subtitle: 'Pure implementation with live judge.',
    badge: '3 Debug · 2 Partial',
    description: 'Hands-on coding rounds with real execution in Java, C++, or Python.',
    accent: 'text-correct border-correct/60',
    hoverGlow: 'hover:border-correct hover:shadow-[0_0_20px_rgba(61,220,151,0.22)]',
    requiresCode: true,
  },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Pick a Mode',
    body: 'Choose Mix (7Q), MCQ (10Q), or Code (5Q) in Arena or Solo.',
  },
  {
    step: '02',
    title: 'Compete Live',
    body: 'Answer MCQs or submit code against the server clock.',
  },
  {
    step: '03',
    title: 'Earn XP & Climb',
    body: 'Fastest accurate solutions take the win and leaderboard spots.',
  },
] as const;

function useRevealOnScroll<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;

    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.14 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  return { ref, visible };
}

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

  const modesReveal = useRevealOnScroll<HTMLElement>();
  const stepsReveal = useRevealOnScroll<HTMLElement>();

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
      <MatrixLoader />

      {/* Ambient Floating Pixel Dust */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {PIXEL_DUST.map((dot, idx) => (
          <div
            key={idx}
            className={`absolute rounded-[1px] ${dot.color} landing-dust`}
            style={{
              top: dot.top,
              left: dot.left,
              width: `${dot.size}px`,
              height: `${dot.size}px`,
              animationDelay: dot.delay,
              animationDuration: dot.duration,
            }}
          />
        ))}
      </div>

      <main className="max-w-[1000px] mx-auto px-4 py-10 sm:py-12 flex flex-col gap-12 relative z-10">
        {/* Hero Card */}
        <section className="card relative overflow-hidden p-6 sm:p-10 flex flex-col gap-6">
          {/* Subtle Retro Grid Shimmer Behind Hero */}
          <div className="pointer-events-none absolute inset-0 landing-grid-bg" aria-hidden="true" />

          <div className="relative z-10 flex flex-col gap-6">
            <div className="h-1 w-full bg-line/40 flex">
              <div className="w-1/4 bg-action" />
              <div className="w-1/4 bg-info" />
              <div className="w-1/4 bg-correct" />
              <div className="w-1/4 bg-wrong" />
            </div>

            <div
              className="flex flex-wrap items-center gap-2 text-[12px] font-bold landing-reveal"
              style={{ animationDelay: '60ms' }}
            >
              <span className="px-2.5 py-1 rounded-[2px] border border-info text-info bg-raised">
                3 Game Modes
              </span>
              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[2px] border border-correct text-correct bg-surface">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-correct opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-correct" />
                </span>
                Real-Time Battles
              </span>
              <span className="px-2.5 py-1 rounded-[2px] border border-action text-action bg-surface">
                Java · C++ · Python
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <h1
                className="text-[32px] sm:text-[48px] leading-tight tracking-wide text-ink w-fit landing-reveal landing-title-hover"
                style={{ fontFamily: 'var(--font-display)', animationDelay: '140ms' }}
              >
                DIMAAGLAGAA
              </h1>
              <p
                className="text-[18px] sm:text-[20px] text-ink max-w-[60ch] leading-[1.5] landing-reveal"
                style={{ animationDelay: '220ms' }}
              >
                Code fast. Debug sharp. Outplay your lobby.
                <span className="landing-cursor ml-1" aria-hidden="true">
                  _
                </span>
              </p>
            </div>

            {errMsg && (
              <div className="p-4 border border-wrong bg-raised text-wrong text-[14px] rounded-[4px]">
                {errMsg}
              </div>
            )}

            <div
              className="flex flex-wrap items-center gap-4 landing-reveal"
              style={{ animationDelay: '300ms' }}
            >
              {profile ? (
                <button
                  type="button"
                  className="btn btn-main landing-cta-breathe active:translate-y-0.5"
                  onClick={() => navigate('/arena')}
                >
                  Play Now ({profile.username})
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-main landing-cta-breathe active:translate-y-0.5"
                  disabled={busy || !isFirebaseConfigured}
                  onClick={handleGoogleSignIn}
                >
                  {busy ? 'Signing in...' : 'Sign in / Play Now'}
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

            <p
              className="text-[14px] text-muted landing-reveal"
              style={{ animationDelay: '360ms' }}
            >
              Sign in with any verified Google account. No password setup required.
            </p>
          </div>
        </section>

        {/* Game Mode Showcase */}
        <section ref={modesReveal.ref} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-[20px] font-bold text-ink">3 Ways to Battle</h2>
            <p className="text-[14px] text-muted">
              Pick your format before creating a 2–8 player lobby or launching Solo Quick Play.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {MODE_SHOWCASE.map((mode, idx) => {
              const disabled = mode.requiresCode && !CODE_ROUNDS_ENABLED;
              return (
                <div
                  key={mode.id}
                  className={`card landing-shine-card p-5 flex flex-col justify-between gap-4 transition-all duration-300 ${
                    modesReveal.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
                  } ${
                    disabled
                      ? 'opacity-55 border-line/50'
                      : `hover:bg-raised/70 hover:-translate-y-1 ${mode.hoverGlow}`
                  }`}
                  style={{ transitionDelay: `${idx * 90}ms` }}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[18px] font-bold text-ink">{mode.title}</span>
                          <span className="text-[12px] font-bold px-2 py-0.5 rounded-[2px] border border-line text-muted bg-surface">
                            {mode.rounds}
                          </span>
                        </div>
                        <p className="text-[13px] font-bold text-action mt-1">{mode.subtitle}</p>
                      </div>

                      {disabled && (
                        <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-[2px] border border-wrong text-wrong bg-surface shrink-0">
                          Disabled
                        </span>
                      )}
                    </div>

                    <div
                      className={`inline-flex w-fit items-center px-2.5 py-1 rounded-[2px] border bg-surface text-[12px] font-bold ${mode.accent}`}
                    >
                      {mode.badge}
                    </div>
                  </div>

                  <p className="text-[14px] text-muted leading-[1.5]">{mode.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section ref={stepsReveal.ref} className="flex flex-col gap-4">
          <h2 className="text-[20px] font-bold text-ink">How It Works</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {HOW_IT_WORKS_STEPS.map((item, idx) => (
              <div
                key={item.step}
                className={`card p-5 flex items-start gap-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-info/60 hover:bg-raised/60 ${
                  stepsReveal.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
                }`}
                style={{ transitionDelay: `${idx * 90}ms` }}
              >
                <span className="text-[14px] font-bold text-action px-2 py-0.5 rounded-[2px] border border-action/60 bg-raised shrink-0">
                  {item.step}
                </span>
                <div className="flex flex-col gap-1">
                  <div className="text-[16px] font-bold text-ink">{item.title}</div>
                  <p className="text-[14px] text-muted leading-[1.5]">{item.body}</p>
                </div>
              </div>
            ))}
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
