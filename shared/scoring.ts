import {
  BASE_CORRECT_POINTS,
  DISCONNECT_GRACE_SEC,
  MAX_DAILY_XP_WINS,
  MAX_SPEED_BONUS,
  MATCH_WIN_XP,
  RANK_TIERS,
  type RankTier,
  type RoundResult,
  type Standing,
  type UserSummary,
} from './contracts';

export interface ParticipantRoundInput {
  userId: string;
  /** Whether the player left the match before round close. */
  left: boolean;
  /** Seconds disconnected at round close, or null if connected. */
  disconnectedSecAtClose: number | null;
  /** Whether the player's final judged submission for this round was correct. */
  correct: boolean;
  /** Solve time in ms from round start to submission receipt, or null if not solved. */
  solveMs: number | null;
}

export interface ScoreRoundOutput {
  voided: boolean;
  speedBonusAwarded: boolean;
  speedBonusReason: string | null;
  results: RoundResult[];
  firstCorrectUserId: string | null;
}

/**
 * Pure round scoring engine (zero network/Supabase dependencies).
 *
 * Rules:
 * - If voided (e.g., an unjudged submission remained when settling ended), everyone gets 0.
 * - Base points: 100 for correct, 0 otherwise.
 * - Active participant: has NOT left AND has NOT been disconnected >= 60s at round close.
 * - Speed bonus: floor(50 * (1 - solveMs / roundTimeMs)) ONLY if EVERY active participant is correct.
 *   If there are 0 active participants or any active participant missed, nobody gets a speed bonus.
 * - First-correct user: among correct participants, lowest solveMs (tie-broken by userId).
 */
export function scoreRound(params: {
  participants: ParticipantRoundInput[];
  roundTimeSec: number;
  voided?: boolean;
}): ScoreRoundOutput {
  const { participants, roundTimeSec, voided = false } = params;
  const roundTimeMs = Math.max(1, roundTimeSec * 1000);

  if (voided) {
    return {
      voided: true,
      speedBonusAwarded: false,
      speedBonusReason: 'Round voided due to judge timeout.',
      results: participants.map((p) => ({
        userId: p.userId,
        correct: false,
        solveMs: p.solveMs,
        basePoints: 0,
        speedBonus: 0,
        totalPoints: 0,
      })),
      firstCorrectUserId: null,
    };
  }

  const activeParticipants = participants.filter(
    (p) => !p.left && (p.disconnectedSecAtClose === null || p.disconnectedSecAtClose < DISCONNECT_GRACE_SEC)
  );

  const allActiveCorrect =
    activeParticipants.length > 0 && activeParticipants.every((p) => p.correct);

  const speedBonusReason = allActiveCorrect
    ? null
    : activeParticipants.length === 0
      ? 'No speed bonus: no active players.'
      : 'No speed bonus: not everyone solved it.';

  // Determine first-correct solver (lowest solveMs, tie-break by userId)
  const correctSolvers = participants
    .filter((p) => p.correct && p.solveMs !== null)
    .sort((a, b) => {
      const diff = (a.solveMs ?? Infinity) - (b.solveMs ?? Infinity);
      if (diff !== 0) return diff;
      return a.userId.localeCompare(b.userId);
    });

  const firstCorrectUserId = correctSolvers[0]?.userId ?? null;

  const results: RoundResult[] = participants.map((p) => {
    if (!p.correct) {
      return {
        userId: p.userId,
        correct: false,
        solveMs: p.solveMs,
        basePoints: 0,
        speedBonus: 0,
        totalPoints: 0,
      };
    }

    const basePoints = BASE_CORRECT_POINTS;
    let speedBonus = 0;

    if (allActiveCorrect && p.solveMs !== null) {
      const clampedSolveMs = Math.max(0, Math.min(p.solveMs, roundTimeMs));
      const rawBonus = Math.floor(MAX_SPEED_BONUS * (1 - clampedSolveMs / roundTimeMs));
      speedBonus = Math.max(0, Math.min(MAX_SPEED_BONUS, rawBonus));
    }

    return {
      userId: p.userId,
      correct: true,
      solveMs: p.solveMs,
      basePoints,
      speedBonus,
      totalPoints: basePoints + speedBonus,
    };
  });

  return {
    voided: false,
    speedBonusAwarded: allActiveCorrect,
    speedBonusReason,
    results,
    firstCorrectUserId,
  };
}

export interface StandingInput extends UserSummary {
  score: number;
  correctCount: number;
  totalSolveMs: number;
  firstCorrectCount: number;
}

/**
 * Ranks match participants using frozen tie-breakers:
 * 1. Higher score
 * 2. More correct answers
 * 3. Lower total solving time
 * 4. More first-correct answers
 * 5. User ID (ascending)
 */
export function rankStandings(inputs: StandingInput[]): Standing[] {
  const sorted = [...inputs].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    if (a.totalSolveMs !== b.totalSolveMs) return a.totalSolveMs - b.totalSolveMs;
    if (b.firstCorrectCount !== a.firstCorrectCount) {
      return b.firstCorrectCount - a.firstCorrectCount;
    }
    return a.id.localeCompare(b.id);
  });

  return sorted.map((p, idx) => ({
    ...p,
    position: idx + 1,
  }));
}

/**
 * Computes rank tier from total XP.
 */
export function getTierForXp(xp: number): RankTier {
  for (const tier of RANK_TIERS) {
    if (xp >= tier.minXp) {
      return tier.name;
    }
  }
  return 'Bronze';
}

/**
 * Computes XP awarded to the match winner given how many win XP awards they already received today (IST).
 */
export function computeWinnerXpAward(winsAwardedToday: number): number {
  if (winsAwardedToday >= MAX_DAILY_XP_WINS) {
    return 0;
  }
  return MATCH_WIN_XP;
}
