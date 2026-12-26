export function computeServerOffset(serverNow: number): number {
  return serverNow - Date.now();
}

export function getRemainingMs(phaseEndsAt: number | null, serverOffset: number): number {
  if (phaseEndsAt === null) return 0;
  return Math.max(0, phaseEndsAt - (Date.now() + serverOffset));
}

export function formatTimer(remainingMs: number): { text: string; urgent: boolean; expired: boolean } {
  if (remainingMs <= 0) {
    return { text: "Time's up", urgent: false, expired: true };
  }
  const totalSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return {
    text: `${mins}:${secs.toString().padStart(2, '0')}`,
    urgent: totalSec <= 10,
    expired: false,
  };
}
