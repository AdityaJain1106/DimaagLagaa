import { describe, expect, it } from 'vitest';
import {
  CreateRoomRequestSchema,
  GAME_MODE_CONFIG,
  PublicQuestionSchema,
  RoomCodeSchema,
  UsernameSchema,
} from './contracts';
import {
  computeWinnerXpAward,
  getTierForXp,
  rankStandings,
  scoreRound,
} from './scoring';

describe('scoreRound', () => {
  it('awards base 100 + speed bonus when all active participants are correct (180s doc example)', () => {
    const out = scoreRound({
      roundTimeSec: 180,
      participants: [
        { userId: 'u1', left: false, disconnectedSecAtClose: null, correct: true, solveMs: 45_000 },
        { userId: 'u2', left: false, disconnectedSecAtClose: null, correct: true, solveMs: 90_000 },
        { userId: 'u3', left: false, disconnectedSecAtClose: null, correct: true, solveMs: 135_000 },
      ],
    });

    expect(out.voided).toBe(false);
    expect(out.speedBonusAwarded).toBe(true);
    expect(out.speedBonusReason).toBeNull();
    expect(out.firstCorrectUserId).toBe('u1');
    expect(out.results.map((r) => r.totalPoints)).toEqual([137, 125, 112]);
  });

  it('gives 0 speed bonus to everyone if any active participant is wrong', () => {
    const out = scoreRound({
      roundTimeSec: 180,
      participants: [
        { userId: 'u1', left: false, disconnectedSecAtClose: null, correct: true, solveMs: 45_000 },
        { userId: 'u2', left: false, disconnectedSecAtClose: null, correct: true, solveMs: 90_000 },
        { userId: 'u3', left: false, disconnectedSecAtClose: null, correct: false, solveMs: null },
      ],
    });

    expect(out.speedBonusAwarded).toBe(false);
    expect(out.speedBonusReason).toBe('No speed bonus: not everyone solved it.');
    expect(out.results.map((r) => r.totalPoints)).toEqual([100, 100, 0]);
  });

  it('ignores players who left or disconnected >= 60s when checking all-active-correct', () => {
    const out = scoreRound({
      roundTimeSec: 100,
      participants: [
        { userId: 'u1', left: false, disconnectedSecAtClose: 10, correct: true, solveMs: 20_000 },
        { userId: 'u2', left: false, disconnectedSecAtClose: 60, correct: false, solveMs: null },
        { userId: 'u3', left: true, disconnectedSecAtClose: null, correct: false, solveMs: null },
      ],
    });

    expect(out.speedBonusAwarded).toBe(true);
    expect(out.results[0]?.totalPoints).toBe(140); // 100 + floor(50 * 0.8)
    expect(out.results[1]?.totalPoints).toBe(0);
    expect(out.results[2]?.totalPoints).toBe(0);
  });

  it('does NOT ignore a player disconnected < 60s', () => {
    const out = scoreRound({
      roundTimeSec: 100,
      participants: [
        { userId: 'u1', left: false, disconnectedSecAtClose: null, correct: true, solveMs: 20_000 },
        { userId: 'u2', left: false, disconnectedSecAtClose: 59, correct: false, solveMs: null },
      ],
    });

    expect(out.speedBonusAwarded).toBe(false);
    expect(out.results[0]?.totalPoints).toBe(100);
  });

  it('awards 0 points to everyone when round is voided', () => {
    const out = scoreRound({
      roundTimeSec: 180,
      voided: true,
      participants: [
        { userId: 'u1', left: false, disconnectedSecAtClose: null, correct: true, solveMs: 10_000 },
        { userId: 'u2', left: false, disconnectedSecAtClose: null, correct: true, solveMs: 20_000 },
      ],
    });

    expect(out.voided).toBe(true);
    expect(out.speedBonusAwarded).toBe(false);
    expect(out.firstCorrectUserId).toBeNull();
    expect(out.results.every((r) => r.totalPoints === 0)).toBe(true);
  });
});

describe('rankStandings', () => {
  const base = { avatar: null };

  it('breaks ties by score -> correctCount -> totalSolveMs -> firstCorrectCount -> userId', () => {
    const ranked = rankStandings([
      { ...base, id: 'u-b', username: 'b', score: 200, correctCount: 2, totalSolveMs: 50_000, firstCorrectCount: 1 },
      { ...base, id: 'u-a', username: 'a', score: 200, correctCount: 2, totalSolveMs: 50_000, firstCorrectCount: 1 },
      { ...base, id: 'u-fast', username: 'fast', score: 200, correctCount: 2, totalSolveMs: 40_000, firstCorrectCount: 0 },
      { ...base, id: 'u-more', username: 'more', score: 200, correctCount: 3, totalSolveMs: 90_000, firstCorrectCount: 0 },
      { ...base, id: 'u-top', username: 'top', score: 300, correctCount: 2, totalSolveMs: 90_000, firstCorrectCount: 0 },
      { ...base, id: 'u-first', username: 'first', score: 200, correctCount: 2, totalSolveMs: 50_000, firstCorrectCount: 2 },
    ]);

    expect(ranked.map((r) => r.id)).toEqual([
      'u-top',   // highest score
      'u-more',  // same score 200, highest correctCount 3
      'u-fast',  // same correctCount 2, lowest totalSolveMs 40_000
      'u-first', // same totalSolveMs 50_000, highest firstCorrectCount 2
      'u-a',     // all equal, userId 'u-a' < 'u-b'
      'u-b',
    ]);
    expect(ranked.map((r) => r.position)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('XP & Tiers', () => {
  it('computes rank tiers correctly', () => {
    expect(getTierForXp(0)).toBe('Bronze');
    expect(getTierForXp(499)).toBe('Bronze');
    expect(getTierForXp(500)).toBe('Silver');
    expect(getTierForXp(1500)).toBe('Gold');
    expect(getTierForXp(3000)).toBe('Platinum');
    expect(getTierForXp(5000)).toBe('Diamond');
  });

  it('caps winner XP at 3 wins per day', () => {
    expect(computeWinnerXpAward(0)).toBe(50);
    expect(computeWinnerXpAward(2)).toBe(50);
    expect(computeWinnerXpAward(3)).toBe(0);
    expect(computeWinnerXpAward(5)).toBe(0);
  });
});

describe('Contracts validation', () => {
  it('rejects ambiguous characters I, O, 0, 1 in room codes', () => {
    expect(RoomCodeSchema.safeParse('K7M4XP').success).toBe(true);
    expect(RoomCodeSchema.safeParse('k7m4xp').success).toBe(true);
    expect(RoomCodeSchema.safeParse('K7M4I1').success).toBe(false);
    expect(RoomCodeSchema.safeParse('K7M4O0').success).toBe(false);
  });

  it('validates usernames', () => {
    expect(UsernameSchema.safeParse('aditya_j').success).toBe(true);
    expect(UsernameSchema.safeParse('ab').success).toBe(false);
    expect(UsernameSchema.safeParse('Aditya').success).toBe(false);
  });

  it('strips secret fields from PublicQuestionSchema', () => {
    const parsed = PublicQuestionSchema.parse({
      id: '11111111-1111-4111-8111-111111111111',
      questionKey: 'S01R1',
      roundNumber: 1,
      type: 'MCQ',
      difficulty: 'EASY',
      topic: 'Basics',
      prompt: 'Test?',
      timeLimitSec: 45,
      options: [{ id: 'A', text: 'Yes' }],
      code: null,
      visibleTests: [],
      correctOptionId: 'A',
      referenceSolution: 'secret',
      probe: 'secret',
      noBug: true,
    });

    expect('correctOptionId' in parsed).toBe(false);
    expect('referenceSolution' in parsed).toBe(false);
    expect('probe' in parsed).toBe(false);
    expect('noBug' in parsed).toBe(false);
  });

  it('defines MIX (7), MCQ_ONLY (10), and CODE_ONLY (5) game mode configs', () => {
    expect(GAME_MODE_CONFIG.MIX.totalRounds).toBe(7);
    expect(GAME_MODE_CONFIG.MCQ_ONLY.totalRounds).toBe(10);
    expect(GAME_MODE_CONFIG.CODE_ONLY.totalRounds).toBe(5);

    expect(CreateRoomRequestSchema.parse({}).mode).toBe('MIX');
    expect(CreateRoomRequestSchema.parse({ mode: 'MCQ_ONLY' }).mode).toBe('MCQ_ONLY');
    expect(CreateRoomRequestSchema.safeParse({ mode: 'INVALID' }).success).toBe(false);
    expect(CreateRoomRequestSchema.safeParse({ mode: 'MIX', extra: 1 }).success).toBe(false);
  });

  it('scores and ranks MCQ_ONLY (10 rounds) and CODE_ONLY (5 rounds) cleanly', () => {
    const mcqRound = scoreRound({
      roundTimeSec: 45,
      participants: [
        { userId: 'u1', left: false, disconnectedSecAtClose: null, correct: true, solveMs: 15_000 },
        { userId: 'u2', left: false, disconnectedSecAtClose: null, correct: true, solveMs: 30_000 },
      ],
    });
    expect(mcqRound.speedBonusAwarded).toBe(true);
    expect(mcqRound.results.map((r) => r.totalPoints)).toEqual([133, 116]);

    const rankedCodeOnly = rankStandings([
      { id: 'u1', username: 'p1', avatar: null, score: 540, correctCount: 5, totalSolveMs: 220_000, firstCorrectCount: 3 },
      { id: 'u2', username: 'p2', avatar: null, score: 540, correctCount: 5, totalSolveMs: 250_000, firstCorrectCount: 2 },
    ]);
    expect(rankedCodeOnly.map((r) => r.id)).toEqual(['u1', 'u2']);
  });
});
