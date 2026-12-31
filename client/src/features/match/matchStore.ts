import { create } from 'zustand';
import type {
  MatchSnapshot,
  MySubmission,
  PlayerRoundStatus,
  SubmissionResultEvent,
} from '@shared/contracts';
import { computeServerOffset } from '@/lib/clock';

interface MatchState {
  snapshot: MatchSnapshot | null;
  serverOffset: number;
  offline: boolean;
  setSnapshot: (snap: MatchSnapshot) => void;
  setOffline: (offline: boolean) => void;
  applyPlayerStatus: (userId: string, status: PlayerRoundStatus) => void;
  applySubmissionResult: (result: SubmissionResultEvent) => void;
  clear: () => void;
}

export const useMatchStore = create<MatchState>((set, get) => ({
  snapshot: null,
  serverOffset: 0,
  offline: false,

  setSnapshot: (snap) => {
    set({
      snapshot: snap,
      serverOffset: computeServerOffset(snap.serverNow),
    });
  },

  setOffline: (offline) => set({ offline }),

  applyPlayerStatus: (userId, status) => {
    const cur = get().snapshot;
    if (!cur) return;
    set({
      snapshot: {
        ...cur,
        participants: cur.participants.map((p) =>
          p.id === userId ? { ...p, status } : p
        ),
      },
    });
  },

  applySubmissionResult: (result) => {
    const cur = get().snapshot;
    if (!cur || cur.roundNumber !== result.roundNumber) return;
    const me: MySubmission = {
      id: result.id,
      attemptNumber: result.attemptNumber,
      attemptsRemaining: result.attemptsRemaining,
      verdict: result.verdict,
      solveMs: result.solveMs,
      message: result.message,
      testResults: result.testResults,
      cooldownUntil: result.cooldownUntil ?? null,
    };
    set({
      snapshot: {
        ...cur,
        me,
      },
    });
  },

  clear: () => set({ snapshot: null, serverOffset: 0, offline: false }),
}));
