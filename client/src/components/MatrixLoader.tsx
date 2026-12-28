import { useCallback, useEffect, useRef, useState } from 'react';

const PHASE_1_END_MS = 2800; // Flying Code Storm: 0.0s - 2.8s
const PHASE_2_END_MS = 4500; // Vertical Alignment / Seam Lock: 2.8s - 4.5s
const GATE_OPEN_DURATION_MS = 1400; // Gate Opens: 4.5s - 5.9s (~6.0s max total)

const TOKEN_COUNT = 130;
const SPARK_COUNT = 40;
const CODE_TOKENS = [
  '0',
  '1',
  '{ }',
  '=>',
  'public',
  'class',
  'int',
  'return',
  'while',
  '0xFF',
  '==',
  'main()',
] as const;

type IntroPhase = 'STORM' | 'ALIGN' | 'GATE_OPEN';

interface FlyingToken {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  text: string;
  hueMix: number;
}

interface SeamSpark {
  y: number;
  vy: number;
  offsetX: number;
  alpha: number;
  size: number;
}

function randomToken(): string {
  return CODE_TOKENS[Math.floor(Math.random() * CODE_TOKENS.length)]!;
}

function createToken(width: number, height: number): FlyingToken {
  const angle = Math.random() * Math.PI * 2;
  const speed = 2.6 + Math.random() * 5.4;
  const x = (Math.random() - 0.5) * width;
  const y = (Math.random() - 0.5) * height;
  return {
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed * 0.65,
    z: 0.35 + Math.random() * 1.45,
    vz: (Math.random() - 0.5) * 0.018,
    text: randomToken(),
    hueMix: Math.random(),
  };
}

function createSpark(height: number): SeamSpark {
  return {
    y: Math.random() * height,
    vy: (Math.random() - 0.5) * 2.6,
    offsetX: (Math.random() - 0.5) * 16,
    alpha: 0.4 + Math.random() * 0.6,
    size: 1.5 + Math.random() * 2.5,
  };
}

export function MatrixLoader() {
  const [shouldRender, setShouldRender] = useState(true);
  const [phase, setPhase] = useState<IntroPhase>('STORM');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gateTriggeredRef = useRef(false);
  const unmountTimerRef = useRef<number | null>(null);

  const finishUnmount = useCallback(() => {
    if (unmountTimerRef.current !== null) {
      window.clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
    setShouldRender(false);
  }, []);

  const triggerGateOpen = useCallback(() => {
    if (gateTriggeredRef.current) return;
    gateTriggeredRef.current = true;
    setPhase('GATE_OPEN');
    if (unmountTimerRef.current !== null) {
      window.clearTimeout(unmountTimerRef.current);
    }
    // Fallback unmount right when gate slide finishes (~6.0s max)
    unmountTimerRef.current = window.setTimeout(finishUnmount, GATE_OPEN_DURATION_MS + 40);
  }, [finishUnmount]);

  useEffect(() => {
    if (!shouldRender) return;

    let effectDisposed = false;
    gateTriggeredRef.current = false;
    setPhase('STORM');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        triggerGateOpen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      const t = window.setTimeout(triggerGateOpen, PHASE_2_END_MS);
      return () => {
        effectDisposed = true;
        window.clearTimeout(t);
        window.removeEventListener('keydown', handleKeyDown);
        if (unmountTimerRef.current !== null) {
          window.clearTimeout(unmountTimerRef.current);
          unmountTimerRef.current = null;
        }
      };
    }

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const tokens: FlyingToken[] = Array.from({ length: TOKEN_COUNT }, () =>
      createToken(width, height)
    );
    const sparks: SeamSpark[] = Array.from({ length: SPARK_COUNT }, () => createSpark(height));

    const startTime = performance.now();
    let rafId = 0;
    let currentPhase: IntroPhase = 'STORM';

    const renderFrame = (now: number) => {
      if (effectDisposed || gateTriggeredRef.current) return;

      const elapsed = now - startTime;
      if (elapsed >= PHASE_2_END_MS) {
        triggerGateOpen();
        return;
      }

      if (elapsed >= PHASE_1_END_MS && currentPhase === 'STORM') {
        currentPhase = 'ALIGN';
        setPhase('ALIGN');
      }

      const cx = width / 2;
      const cy = height / 2;
      const alignProgress =
        elapsed <= PHASE_1_END_MS
          ? 0
          : Math.min(1, (elapsed - PHASE_1_END_MS) / (PHASE_2_END_MS - PHASE_1_END_MS));

      ctx.clearRect(0, 0, width, height);

      // Ambient electric-blue core glow
      const glowRadius = Math.max(width, height) * (0.36 - alignProgress * 0.14);
      const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(20, glowRadius));
      coreGrad.addColorStop(0, `rgba(125, 211, 252, ${0.18 + alignProgress * 0.22})`);
      coreGrad.addColorStop(0.4, `rgba(14, 165, 233, ${0.09 + alignProgress * 0.1})`);
      coreGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = coreGrad;
      ctx.fillRect(0, 0, width, height);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Smooth inward pull over 1.7s so tokens visibly converge to x = cx
      const pullStrength = alignProgress === 0 ? 0 : 0.03 + alignProgress * alignProgress * 0.16;

      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i]!;
        tok.prevX = tok.x;
        tok.prevY = tok.y;

        if (alignProgress === 0) {
          // Phase 1: Dynamic 3D flying code storm
          tok.x += tok.vx / tok.z;
          tok.y += tok.vy / tok.z;
          tok.z += tok.vz;

          if (tok.z < 0.32 || tok.z > 1.85) tok.vz *= -1;
          if (tok.x < -width * 0.65) tok.x = width * 0.65;
          if (tok.x > width * 0.65) tok.x = -width * 0.65;
          if (tok.y < -height * 0.6) tok.y = height * 0.6;
          if (tok.y > height * 0.6) tok.y = -height * 0.6;
        } else {
          // Phase 2: Decelerate and magnetically pull inward to x = 0 (center line)
          tok.vx *= 0.9;
          tok.vy *= 0.9;
          tok.x += (0 - tok.x) * pullStrength + tok.vx;
          tok.y += tok.vy * 0.45;
          tok.z += (1.0 - tok.z) * 0.08;
        }

        const scale = 1 / Math.max(0.35, tok.z);
        const sx = cx + tok.x;
        const sy = cy + tok.y;
        const px = cx + tok.prevX;
        const py = cy + tok.prevY;

        const tokenFadeOut = alignProgress > 0.82 ? 1 - (alignProgress - 0.82) / 0.18 : 1;
        const alpha = Math.max(0, Math.min(1, (0.3 + scale * 0.44) * tokenFadeOut));
        if (alpha <= 0.02) continue;

        // Motion trail
        ctx.strokeStyle =
          tok.hueMix > 0.68
            ? `rgba(125, 211, 252, ${alpha * 0.55})`
            : `rgba(14, 165, 233, ${alpha * 0.42})`;
        ctx.lineWidth = Math.max(1, scale * 1.4);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        // Code token glyph
        const fontSize = Math.max(11, Math.round(12 * scale));
        ctx.font = `700 ${fontSize}px "JetBrains Mono Variable", monospace`;
        if (scale > 1.15) {
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 10;
        } else {
          ctx.shadowBlur = 0;
        }

        if (tok.hueMix > 0.86) {
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        } else if (tok.hueMix > 0.45) {
          ctx.fillStyle = `rgba(125, 211, 252, ${alpha})`;
        } else {
          ctx.fillStyle = `rgba(56, 189, 248, ${alpha})`;
        }

        ctx.fillText(tok.text, sx, sy);
      }
      ctx.shadowBlur = 0;

      // Phase 2: Razor-sharp vertical glowing energy seam & spark particles
      if (alignProgress > 0) {
        const seamAlpha = Math.min(1, alignProgress * 1.35);
        const beamWidth = 2 + alignProgress * 3;

        // Outer cyan laser aura
        const beamGrad = ctx.createLinearGradient(cx - 28, 0, cx + 28, 0);
        beamGrad.addColorStop(0, 'rgba(14, 165, 233, 0)');
        beamGrad.addColorStop(0.5, `rgba(56, 189, 248, ${seamAlpha * 0.6})`);
        beamGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(cx - 28, 0, 56, height);

        // Razor-sharp white-cyan core line
        ctx.fillStyle = `rgba(255, 255, 255, ${seamAlpha})`;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 24;
        ctx.fillRect(cx - beamWidth / 2, 0, beamWidth, height);
        ctx.shadowBlur = 0;

        // Spark particles along the vertical seam
        for (let i = 0; i < sparks.length; i++) {
          const sp = sparks[i]!;
          sp.y += sp.vy;
          if (sp.y < 0) sp.y = height;
          if (sp.y > height) sp.y = 0;

          const xJitter = (Math.random() - 0.5) * 4;
          ctx.fillStyle = `rgba(224, 242, 254, ${sp.alpha * seamAlpha})`;
          ctx.fillRect(cx + sp.offsetX * (1 - alignProgress * 0.75) + xJitter, sp.y, sp.size, sp.size);
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      effectDisposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', handleKeyDown);
      if (unmountTimerRef.current !== null) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
    };
  }, [shouldRender, triggerGateOpen]);

  if (!shouldRender) return null;

  const isGateOpen = phase === 'GATE_OPEN';
  const isAlign = phase === 'ALIGN';

  return (
    <div
      className={`fixed inset-0 z-[9999] overflow-hidden ${
        isGateOpen ? 'pointer-events-none' : ''
      }`}
      role="status"
      aria-live="polite"
      aria-label="Loading DimaagLagaa Arena"
    >
      {/* Left Sliding Gate Panel */}
      <div
        className="absolute inset-y-0 left-0 w-1/2 bg-[#020617]"
        onTransitionEnd={(e) => {
          if (isGateOpen && e.propertyName === 'transform') {
            finishUnmount();
          }
        }}
        style={{
          transform: isGateOpen ? 'translateX(-100%)' : 'translateX(0)',
          transition: `transform ${GATE_OPEN_DURATION_MS}ms cubic-bezier(0.77, 0, 0.175, 1)`,
        }}
      >
        <div
          className="absolute inset-y-0 right-0 w-[2px] bg-[#7dd3fc]"
          style={{
            opacity: isGateOpen ? 0 : isAlign ? 1 : 0.25,
            boxShadow: isAlign || isGateOpen ? '0 0 22px #38bdf8, 0 0 10px #ffffff' : 'none',
            transition: `opacity ${Math.round(GATE_OPEN_DURATION_MS * 0.75)}ms ease-out`,
          }}
        />
      </div>

      {/* Right Sliding Gate Panel */}
      <div
        className="absolute inset-y-0 right-0 w-1/2 bg-[#020617]"
        style={{
          transform: isGateOpen ? 'translateX(100%)' : 'translateX(0)',
          transition: `transform ${GATE_OPEN_DURATION_MS}ms cubic-bezier(0.77, 0, 0.175, 1)`,
        }}
      >
        <div
          className="absolute inset-y-0 left-0 w-[2px] bg-[#7dd3fc]"
          style={{
            opacity: isGateOpen ? 0 : isAlign ? 1 : 0.25,
            boxShadow: isAlign || isGateOpen ? '0 0 22px #38bdf8, 0 0 10px #ffffff' : 'none',
            transition: `opacity ${Math.round(GATE_OPEN_DURATION_MS * 0.75)}ms ease-out`,
          }}
        />
      </div>

      {/* Flying Code & Vertical Seam Canvas */}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 block w-full h-full pointer-events-none transition-opacity duration-200 ${
          isGateOpen ? 'opacity-0' : 'opacity-100'
        }`}
        aria-hidden="true"
      />

      {/* Center Emblem & Status */}
      <div
        className={`absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center select-none pointer-events-none transition-opacity duration-200 ${
          isGateOpen ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          className={`text-[28px] sm:text-[44px] tracking-widest text-white ${
            phase === 'STORM' ? 'animate-pulse' : ''
          }`}
          style={{
            fontFamily: 'var(--font-display)',
            textShadow: isAlign
              ? '0 0 24px rgba(255, 255, 255, 0.95), 0 0 48px rgba(56, 189, 248, 0.95)'
              : '0 0 18px rgba(56, 189, 248, 0.85), 0 0 40px rgba(14, 165, 233, 0.5)',
          }}
        >
          DIMAAGLAGAA
        </div>

        <div
          className={`px-3 py-1 rounded-[2px] border text-[12px] sm:text-[13px] font-bold tracking-[0.22em] uppercase bg-[#020617]/90 ${
            isAlign
              ? 'border-[#ffffff] text-white shadow-[0_0_16px_rgba(56,189,248,0.85)]'
              : 'border-[#38bdf8]/60 text-[#38bdf8]'
          }`}
        >
          {isAlign ? 'ARENA READY' : 'COMPILING ARENA...'}
        </div>
      </div>

      {/* Skip Button */}
      {!isGateOpen && (
        <button
          type="button"
          onClick={triggerGateOpen}
          className="fixed bottom-6 right-6 z-20 px-4 py-2 text-[13px] font-bold tracking-widest uppercase rounded-[2px] border border-[#38bdf8]/70 bg-[#020617]/90 text-[#7dd3fc] hover:bg-[#0ea5e9]/25 hover:text-white shadow-[0_0_16px_rgba(14,165,233,0.35)] cursor-pointer"
        >
          Skip →
        </button>
      )}
    </div>
  );
}
