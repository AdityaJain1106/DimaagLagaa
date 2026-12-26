import type {
  MatchSnapshot,
  PublicQuestion,
  RoomSnapshot,
  Standing,
  UserProfile,
} from './contracts';

export const FIXTURE_USERS: UserProfile[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    username: 'aditya_j',
    avatar: null,
    email: 'aditya.jain2023@vitbhopal.ac.in',
    name: 'Aditya Jain',
    role: 'USER',
    selectedLanguage: 'JAVA',
    totalXp: 1650,
    tier: 'Gold',
    streak: 4,
    lastActiveDay: '2026-12-26',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    username: 'priya_dev',
    avatar: null,
    email: 'priya.sharma2023@vitbhopal.ac.in',
    name: 'Priya Sharma',
    role: 'USER',
    selectedLanguage: 'JAVA',
    totalXp: 620,
    tier: 'Silver',
    streak: 2,
    lastActiveDay: '2026-12-26',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    username: 'rohan_k',
    avatar: null,
    email: 'rohan.kumar2023@vitbhopal.ac.in',
    name: 'Rohan Kumar',
    role: 'USER',
    selectedLanguage: 'JAVA',
    totalXp: 350,
    tier: 'Bronze',
    streak: 1,
    lastActiveDay: '2026-12-25',
  },
];

export const FIXTURE_ROOM: RoomSnapshot = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  roomCode: 'K7M4XP',
  name: 'Java Arena #1',
  hostId: FIXTURE_USERS[0]!.id,
  visibility: 'PRIVATE',
  maxPlayers: 8,
  status: 'WAITING',
  expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
  activeMatchId: null,
  players: [
    {
      id: FIXTURE_USERS[0]!.id,
      username: FIXTURE_USERS[0]!.username,
      avatar: null,
      ready: true,
      isHost: true,
      connected: true,
      joinedAt: new Date(Date.now() - 120_000).toISOString(),
    },
    {
      id: FIXTURE_USERS[1]!.id,
      username: FIXTURE_USERS[1]!.username,
      avatar: null,
      ready: true,
      isHost: false,
      connected: true,
      joinedAt: new Date(Date.now() - 90_000).toISOString(),
    },
    {
      id: FIXTURE_USERS[2]!.id,
      username: FIXTURE_USERS[2]!.username,
      avatar: null,
      ready: false,
      isHost: false,
      connected: true,
      joinedAt: new Date(Date.now() - 30_000).toISOString(),
    },
  ],
};

export const FIXTURE_MCQ_QUESTION: PublicQuestion = {
  id: 'q1111111-1111-4111-8111-111111111111',
  questionKey: 'S01R1',
  roundNumber: 1,
  type: 'MCQ',
  difficulty: 'EASY',
  topic: 'Java Strings',
  prompt: 'What is the output of: System.out.println("Java" + 10 + 20);',
  timeLimitSec: 45,
  options: [
    { id: 'A', text: 'Java30' },
    { id: 'B', text: 'Java1020' },
    { id: 'C', text: 'Compile error' },
    { id: 'D', text: '30Java' },
  ],
  code: null,
  visibleTests: [],
};

export const FIXTURE_DEBUG_QUESTION: PublicQuestion = {
  id: 'q3333333-3333-4333-8333-333333333333',
  questionKey: 'S01R3',
  roundNumber: 3,
  type: 'DEBUG',
  difficulty: 'MEDIUM',
  topic: 'Arrays',
  prompt: 'Fix countEvens(int[] nums) so it returns the count of even numbers in the array.',
  timeLimitSec: 150,
  options: null,
  code: {
    prefix: 'class Solution {\n',
    starterCode:
      '    public static int countEvens(int[] nums) {\n        int count = 0;\n        for (int n : nums) {\n            if (n % 2 == 1) count++;\n        }\n        return count;\n    }',
    suffix: '\n}',
    support: '',
  },
  visibleTests: [
    { name: 'mixed', input: '[1, 2, 4, 7]', expectedOutput: '2' },
    { name: 'more evens', input: '[2, 4, 6, 7]', expectedOutput: '3' },
  ],
};

export const FIXTURE_PARTIAL_QUESTION: PublicQuestion = {
  id: 'q6666666-6666-4666-8666-666666666666',
  questionKey: 'S01R6',
  roundNumber: 6,
  type: 'PARTIAL',
  difficulty: 'HARD',
  topic: 'Two Pointers',
  prompt: 'Complete twoSumSorted(int[] nums, int target) to return 1-based indices [i, j] or [-1, -1].',
  timeLimitSec: 180,
  options: null,
  code: {
    prefix: 'import java.util.*;\n\nclass Solution {\n    public static int[] twoSumSorted(int[] nums, int target) {\n        int l = 0, r = nums.length - 1;\n',
    starterCode: '        // Write your loop here\n        return new int[]{-1, -1};',
    suffix: '\n    }\n}',
    support: '',
  },
  visibleTests: [
    { name: 'basic', input: 'nums=[2,7,11,15], target=9', expectedOutput: '[1, 2]' },
    { name: 'none', input: 'nums=[1,2,3], target=10', expectedOutput: '[-1, -1]' },
  ],
};

const now = Date.now();

export const FIXTURE_MATCH_MCQ: MatchSnapshot = {
  matchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  roomCode: 'K7M4XP',
  phase: 'ROUND_ACTIVE',
  roundNumber: 1,
  totalRounds: 7,
  serverNow: now,
  phaseEndsAt: now + 38_000,
  participants: [
    { id: FIXTURE_USERS[0]!.id, username: 'aditya_j', avatar: null, connected: true, left: false, status: 'SOLVING', score: 0 },
    { id: FIXTURE_USERS[1]!.id, username: 'priya_dev', avatar: null, connected: true, left: false, status: 'SUBMITTED', score: 0 },
    { id: FIXTURE_USERS[2]!.id, username: 'rohan_k', avatar: null, connected: true, left: false, status: 'SOLVING', score: 0 },
  ],
  question: FIXTURE_MCQ_QUESTION,
  me: null,
  lastResult: null,
  standings: null,
};

export const FIXTURE_MATCH_DEBUG: MatchSnapshot = {
  matchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  roomCode: 'K7M4XP',
  phase: 'ROUND_ACTIVE',
  roundNumber: 3,
  totalRounds: 7,
  serverNow: now,
  phaseEndsAt: now + 134_000,
  participants: [
    { id: FIXTURE_USERS[0]!.id, username: 'aditya_j', avatar: null, connected: true, left: false, status: 'SOLVING', score: 200 },
    { id: FIXTURE_USERS[1]!.id, username: 'priya_dev', avatar: null, connected: true, left: false, status: 'SUBMITTED', score: 200 },
    { id: FIXTURE_USERS[2]!.id, username: 'rohan_k', avatar: null, connected: true, left: false, status: 'SOLVING', score: 100 },
  ],
  question: FIXTURE_DEBUG_QUESTION,
  me: {
    id: 'sub-1',
    attemptNumber: 1,
    attemptsRemaining: 2,
    verdict: 'WRONG_ANSWER',
    solveMs: null,
    message: 'Failed on test case 1',
    testResults: [
      { index: 0, name: 'mixed', passed: false, hidden: false, actualOutput: '2', expectedOutput: '2' },
    ],
  },
  lastResult: null,
  standings: null,
};

export const FIXTURE_STANDINGS: Standing[] = [
  {
    id: FIXTURE_USERS[0]!.id,
    username: 'aditya_j',
    avatar: null,
    position: 1,
    score: 782,
    correctCount: 7,
    totalSolveMs: 142_000,
    firstCorrectCount: 4,
    xpEarned: 50,
  },
  {
    id: FIXTURE_USERS[1]!.id,
    username: 'priya_dev',
    avatar: null,
    position: 2,
    score: 650,
    correctCount: 6,
    totalSolveMs: 185_000,
    firstCorrectCount: 2,
    xpEarned: 0,
  },
  {
    id: FIXTURE_USERS[2]!.id,
    username: 'rohan_k',
    avatar: null,
    position: 3,
    score: 420,
    correctCount: 4,
    totalSolveMs: 210_000,
    firstCorrectCount: 1,
    xpEarned: 0,
  },
];

export const FIXTURE_MATCH_REVIEW: MatchSnapshot = {
  matchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  roomCode: 'K7M4XP',
  phase: 'ROUND_REVIEW',
  roundNumber: 3,
  totalRounds: 7,
  serverNow: now,
  phaseEndsAt: now + 10_000,
  participants: [
    { id: FIXTURE_USERS[0]!.id, username: 'aditya_j', avatar: null, connected: true, left: false, status: 'SUBMITTED', score: 337 },
    { id: FIXTURE_USERS[1]!.id, username: 'priya_dev', avatar: null, connected: true, left: false, status: 'SUBMITTED', score: 325 },
    { id: FIXTURE_USERS[2]!.id, username: 'rohan_k', avatar: null, connected: true, left: false, status: 'SUBMITTED', score: 212 },
  ],
  question: FIXTURE_DEBUG_QUESTION,
  me: null,
  lastResult: {
    roundNumber: 3,
    voided: false,
    speedBonusAwarded: true,
    speedBonusReason: null,
    myResult: {
      userId: FIXTURE_USERS[0]!.id,
      correct: true,
      solveMs: 39_000,
      basePoints: 100,
      speedBonus: 37,
      totalPoints: 137,
    },
    correctOptionId: null,
    referenceSolution: 'if (n % 2 == 0) count++;',
    explanation: 'Even numbers have remainder 0 when divided by 2, not 1 (which also misses negative odds).',
  },
  standings: FIXTURE_STANDINGS,
};

export const FIXTURE_MATCH_COMPLETE: MatchSnapshot = {
  matchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  roomCode: 'K7M4XP',
  phase: 'MATCH_COMPLETE',
  roundNumber: 7,
  totalRounds: 7,
  serverNow: now,
  phaseEndsAt: null,
  participants: [
    { id: FIXTURE_USERS[0]!.id, username: 'aditya_j', avatar: null, connected: true, left: false, status: 'SUBMITTED', score: 782 },
    { id: FIXTURE_USERS[1]!.id, username: 'priya_dev', avatar: null, connected: true, left: false, status: 'SUBMITTED', score: 650 },
    { id: FIXTURE_USERS[2]!.id, username: 'rohan_k', avatar: null, connected: true, left: false, status: 'SUBMITTED', score: 420 },
  ],
  question: null,
  me: null,
  lastResult: null,
  standings: FIXTURE_STANDINGS,
};
