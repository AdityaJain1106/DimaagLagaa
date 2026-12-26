import { useEffect, useState } from 'react';
import { formatTimer, getRemainingMs } from '@/lib/clock';

interface TimerDisplayProps {
  phaseEndsAt: number | null;
  serverOffset: number;
}

export function TimerDisplay({ phaseEndsAt, serverOffset }: TimerDisplayProps) {
  const [remainingMs, setRemainingMs] = useState(() =>
    getRemainingMs(phaseEndsAt, serverOffset)
  );

  useEffect(() => {
    setRemainingMs(getRemainingMs(phaseEndsAt, serverOffset));
    if (phaseEndsAt === null) return;

    const id = window.setInterval(() => {
      setRemainingMs(getRemainingMs(phaseEndsAt, serverOffset));
    }, 200);

    return () => window.clearInterval(id);
  }, [phaseEndsAt, serverOffset]);

  if (phaseEndsAt === null) return null;

  const { text, urgent, expired } = formatTimer(remainingMs);

  return (
    <div
      className={`text-[32px] font-bold leading-none tabular-nums ${
        expired ? 'text-muted' : urgent ? 'timer-urgent' : 'text-ink'
      }`}
      aria-live="off"
    >
      {text}
    </div>
  );
}
