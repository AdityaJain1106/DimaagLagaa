import { z } from 'zod';

// ============================================================================
// Frozen Game Constants
// ============================================================================

export const TOTAL_ROUNDS = 7;
export const MIN_ROOM_PLAYERS = 2;
export const MAX_ROOM_PLAYERS = 8;
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excludes I, O, 0, 1
export const ROOM_EXPIRY_MS = 2 * 60 * 60 * 1000; // 2 hours

export const COUNTDOWN_SEC = 5;
export const ROUND_SETTLING_SEC = 15;
export const ROUND_REVIEW_SEC = 10;
export const DISCONNECT_GRACE_SEC = 60;
export const ABANDON_EMPTY_SEC = 60;

export const MCQ_MAX_ATTEMPTS = 1;
export const CODE_MAX_ATTEMPTS = 3;
export const MAX_CODE_LENGTH = 8000;

export const BASE_CORRECT_POINTS = 100;
export const MAX_SPEED_BONUS = 50;
export const MATCH_WIN_XP = 50;
export const MAX_DAILY_XP_WINS = 3;

export const ROUND_CONFIG = [
  { roundNumber: 1, type: 'MCQ', timeLimitSec: 45, name: 'Warm-up' },
  { roundNumber: 2, type: 'MCQ', timeLimitSec: 45, name: 'Brain Teaser' },
  { roundNumber: 3, type: 'DEBUG', timeLimitSec: 150, name: 'Bug Hunter' },
  { roundNumber: 4, type: 'DEBUG', timeLimitSec: 180, name: 'Logic Breaker' },
  { roundNumber: 5, type: 'DEBUG', timeLimitSec: 180, name: 'Algorithm Rush' },
  { roundNumber: 6, type: 'PARTIAL', timeLimitSec: 180, name: 'The Challenger' },
  { roundNumber: 7, type: 'PARTIAL', timeLimitSec: 240, name: 'Final Boss' },
] as const;

export const RANK_TIERS = [
  { name: 'Diamond', minXp: 5000 },
  { name: 'Platinum', minXp: 3000 },
  { name: 'Gold', minXp: 1500 },
  { name: 'Silver', minXp: 500 },
  { name: 'Bronze', minXp: 0 },
] as const;

export type RankTier = (typeof RANK_TIERS)[number]['name'];

// ============================================================================
// Enums & Primitives
// ============================================================================

export const LanguageSchema = z.enum(['JAVA', 'CPP', 'PYTHON']);
export type Language = z.infer<typeof LanguageSchema>;

export const GameModeSchema = z.enum(['MIX', 'MCQ_ONLY', 'CODE_ONLY']);
export type GameMode = z.infer<typeof GameModeSchema>;

export const RoomFormatSchema = z.enum(['STANDARD', 'CHAMPIONSHIP']);
export type RoomFormat = z.infer<typeof RoomFormatSchema>;

export const ChampionshipStatusSchema = z.enum(['ACTIVE', 'QUALIFIED', 'ELIMINATED', 'CHAMPION']);
export type ChampionshipStatus = z.infer<typeof ChampionshipStatusSchema>;

export const ChampionshipStageSchema = z.enum(['QF', 'SF', 'FINAL']);
export type ChampionshipStage = z.infer<typeof ChampionshipStageSchema>;

export const CHAMPIONSHIP_WIN_XP = 100;
export const CHAMPIONSHIP_RUNNER_UP_XP = 40;
export const CHAMPIONSHIP_MCQ_COOLDOWN_MS = 5000;

export const GAME_MODE_CONFIG: Record<
  GameMode,
  {
    mode: GameMode;
    label: string;
    shortLabel: string;
    totalRounds: 5 | 7 | 10;
    description: string;
  }
> = {
  MIX: {
    mode: 'MIX',
    label: 'MIX · 7Q',
    shortLabel: 'MIX',
    totalRounds: 7,
    description: '2 MCQ · 3 Debug · 2 Partial (1 full set)',
  },
  MCQ_ONLY: {
    mode: 'MCQ_ONLY',
    label: 'MCQ · 10Q',
    shortLabel: 'MCQ ONLY',
    totalRounds: 10,
    description: '10 rapid-fire MCQs across sets (45s each)',
  },
  CODE_ONLY: {
    mode: 'CODE_ONLY',
    label: 'CODE · 5Q',
    shortLabel: 'CODE ONLY',
    totalRounds: 5,
    description: '3 Debug · 2 Partial Code across sets',
  },
};

export const QuestionTypeSchema = z.enum(['MCQ', 'DEBUG', 'PARTIAL']);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const DifficultySchema = z.enum(['EASY', 'MEDIUM', 'HARD']);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const RoomVisibilitySchema = z.enum(['PRIVATE']);
export type RoomVisibility = z.infer<typeof RoomVisibilitySchema>;

export const RoomStatusSchema = z.enum(['WAITING', 'IN_MATCH', 'CLOSED']);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

export const MatchPhaseSchema = z.enum([
  'COUNTDOWN',
  'ROUND_ACTIVE',
  'ROUND_SETTLING',
  'ROUND_REVIEW',
  'MATCH_COMPLETE',
  'ABANDONED',
]);
export type MatchPhase = z.infer<typeof MatchPhaseSchema>;

export const VerdictSchema = z.enum([
  'PENDING',
  'INTERNAL_ERROR',
  'COMPILE_ERROR',
  'TIME_LIMIT',
  'RUNTIME_ERROR',
  'WRONG_ANSWER',
  'ACCEPTED',
]);
export type Verdict = z.infer<typeof VerdictSchema>;

export const PlayerRoundStatusSchema = z.enum(['SOLVING', 'SUBMITTED']);
export type PlayerRoundStatus = z.infer<typeof PlayerRoundStatusSchema>;

export const LeaderboardPeriodSchema = z.enum(['all', 'week', 'month']);
export type LeaderboardPeriod = z.infer<typeof LeaderboardPeriodSchema>;

export const ErrorCodeSchema = z.enum([
  'UNAUTHORIZED',
  'FORBIDDEN',
  'DOMAIN_NOT_ALLOWED',
  'NOT_FOUND',
  'VALIDATION_ERROR',
  'CONFLICT',
  'ROOM_FULL',
  'ROOM_EXPIRED',
  'NOT_READY',
  'ROUND_CLOSED',
  'ATTEMPTS_EXHAUSTED',
  'PENDING_SUBMISSION',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(ROOM_CODE_LENGTH)
  .regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/, 'Invalid room code');

export const UsernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(20)
  .regex(/^[a-z0-9_]+$/, 'Username must be 3-20 lowercase letters, numbers, or underscores');

// ============================================================================
// User & Profile Contracts
// ============================================================================

export const UserSummarySchema = z.object({
  id: z.string().uuid(),
  username: z.string(),
  avatar: z.string().nullable(),
});
export type UserSummary = z.infer<typeof UserSummarySchema>;

export const UserProfileSchema = UserSummarySchema.extend({
  email: z.string().email(),
  name: z.string(),
  role: z.enum(['USER', 'ADMIN']),
  selectedLanguage: LanguageSchema,
  totalXp: z.number().int().nonnegative(),
  tier: z.enum(['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond']),
  streak: z.number().int().nonnegative(),
  lastActiveDay: z.string().nullable(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const UpdateProfileRequestSchema = z.object({
  username: UsernameSchema.optional(),
  selectedLanguage: LanguageSchema.optional(),
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;

// ============================================================================
// Question Contracts (Strict Public vs Secret separation)
// ============================================================================

export const McqOptionSchema = z.object({
  id: z.string(),
  text: z.string(),
});
export type McqOption = z.infer<typeof McqOptionSchema>;

export const PublicCodeBlockSchema = z.object({
  prefix: z.string(),
  starterCode: z.string(),
  suffix: z.string(),
  support: z.string().default(''),
});
export type PublicCodeBlock = z.infer<typeof PublicCodeBlockSchema>;

export const VisibleTestCaseSchema = z.object({
  name: z.string().optional(),
  input: z.string(),
  expectedOutput: z.string(),
});
export type VisibleTestCase = z.infer<typeof VisibleTestCaseSchema>;

export const PublicQuestionSchema = z.object({
  id: z.string().uuid(),
  questionKey: z.string(),
  roundNumber: z.number().int().min(1).max(10),
  type: QuestionTypeSchema,
  difficulty: DifficultySchema,
  topic: z.string(),
  prompt: z.string(),
  timeLimitSec: z.number().int().positive(),
  options: z.array(McqOptionSchema).nullable(),
  code: PublicCodeBlockSchema.nullable(),
  codeByLang: z.record(LanguageSchema, PublicCodeBlockSchema).optional(),
  visibleTests: z.array(VisibleTestCaseSchema).default([]),
});
export type PublicQuestion = z.infer<typeof PublicQuestionSchema>;

// ============================================================================
// Room & Lobby Contracts
// ============================================================================

export const RoomPlayerSchema = UserSummarySchema.extend({
  ready: z.boolean(),
  isHost: z.boolean(),
  connected: z.boolean(),
  joinedAt: z.string(),
});
export type RoomPlayer = z.infer<typeof RoomPlayerSchema>;

export const RoomSnapshotSchema = z.object({
  id: z.string().uuid(),
  roomCode: RoomCodeSchema,
  name: z.string(),
  hostId: z.string().uuid(),
  visibility: RoomVisibilitySchema,
  maxPlayers: z.number().int().min(MIN_ROOM_PLAYERS).max(MAX_ROOM_PLAYERS),
  format: RoomFormatSchema.default('STANDARD'),
  mode: GameModeSchema.default('MIX'),
  status: RoomStatusSchema,
  expiresAt: z.string(),
  activeMatchId: z.string().uuid().nullable(),
  players: z.array(RoomPlayerSchema),
});
export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;

export const CreateRoomRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(40).default('Battle Room'),
    maxPlayers: z.number().int().min(MIN_ROOM_PLAYERS).max(MAX_ROOM_PLAYERS).default(8),
    format: RoomFormatSchema.default('STANDARD'),
    mode: GameModeSchema.default('MIX'),
  })
  .strict();
export type CreateRoomRequest = z.infer<typeof CreateRoomRequestSchema>;

export const JoinRoomRequestSchema = z.object({
  roomCode: RoomCodeSchema,
});
export type JoinRoomRequest = z.infer<typeof JoinRoomRequestSchema>;

export const ReadyRoomRequestSchema = z.object({
  roomCode: RoomCodeSchema,
  ready: z.boolean(),
});
export type ReadyRoomRequest = z.infer<typeof ReadyRoomRequestSchema>;

// ============================================================================
// Submission & Match Contracts
// ============================================================================

export const TestCaseResultSchema = z.object({
  index: z.number().int().nonnegative(),
  name: z.string().optional(),
  passed: z.boolean(),
  hidden: z.boolean().default(false),
  actualOutput: z.string().optional(),
  expectedOutput: z.string().optional(),
  error: z.string().optional(),
});
export type TestCaseResult = z.infer<typeof TestCaseResultSchema>;

export const MySubmissionSchema = z.object({
  id: z.string().uuid(),
  attemptNumber: z.number().int().min(1),
  attemptsRemaining: z.number().int().min(0),
  verdict: VerdictSchema,
  solveMs: z.number().int().nonnegative().nullable(),
  message: z.string().nullable(),
  testResults: z.array(TestCaseResultSchema).default([]),
  cooldownUntil: z.number().int().nullable().optional(),
});
export type MySubmission = z.infer<typeof MySubmissionSchema>;

export const CreateSubmissionRequestSchema = z.object({
  matchId: z.string().uuid(),
  roundNumber: z.number().int().min(1).max(10),
  language: LanguageSchema,
  answer: z.string().max(MAX_CODE_LENGTH),
  clientRequestId: z.string().uuid(),
});
export type CreateSubmissionRequest = z.infer<typeof CreateSubmissionRequestSchema>;

export const RoundResultSchema = z.object({
  userId: z.string().uuid(),
  correct: z.boolean(),
  solveMs: z.number().int().nonnegative().nullable(),
  basePoints: z.number().int().nonnegative(),
  speedBonus: z.number().int().nonnegative(),
  totalPoints: z.number().int().nonnegative(),
});
export type RoundResult = z.infer<typeof RoundResultSchema>;

export const RoundReviewDataSchema = z.object({
  roundNumber: z.number().int().min(1).max(10),
  voided: z.boolean(),
  speedBonusAwarded: z.boolean(),
  speedBonusReason: z.string().nullable(),
  myResult: RoundResultSchema.nullable(),
  correctOptionId: z.string().nullable(),
  referenceSolution: z.string().nullable(),
  explanation: z.string().nullable(),
});
export type RoundReviewData = z.infer<typeof RoundReviewDataSchema>;

export const StandingSchema = UserSummarySchema.extend({
  position: z.number().int().positive(),
  score: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  totalSolveMs: z.number().int().nonnegative(),
  firstCorrectCount: z.number().int().nonnegative(),
  xpEarned: z.number().int().nonnegative().optional(),
});
export type Standing = z.infer<typeof StandingSchema>;

export const MatchParticipantSnapshotSchema = UserSummarySchema.extend({
  connected: z.boolean(),
  left: z.boolean().default(false),
  status: PlayerRoundStatusSchema,
  score: z.number().int().nonnegative(),
  championshipStatus: ChampionshipStatusSchema.optional(),
  eliminatedRound: z.number().int().nullable().optional(),
  qualifiedRound: z.number().int().nullable().optional(),
});
export type MatchParticipantSnapshot = z.infer<typeof MatchParticipantSnapshotSchema>;

export const ChampionshipBracketEntrySchema = UserSummarySchema.extend({
  status: ChampionshipStatusSchema,
  eliminatedRound: z.number().int().nullable(),
  qualifiedRound: z.number().int().nullable(),
});
export type ChampionshipBracketEntry = z.infer<typeof ChampionshipBracketEntrySchema>;

export const ChampionshipStateSchema = z.object({
  stage: ChampionshipStageSchema,
  spotsTotal: z.number().int().positive(),
  qualifiedCount: z.number().int().nonnegative(),
  spotsRemaining: z.number().int().nonnegative(),
  mcqCooldownUntil: z.number().int().nullable(),
  suddenDeath: z.boolean(),
  bracket: z.array(ChampionshipBracketEntrySchema),
});
export type ChampionshipState = z.infer<typeof ChampionshipStateSchema>;

export const MatchSnapshotSchema = z.object({
  matchId: z.string().uuid(),
  roomCode: RoomCodeSchema,
  format: RoomFormatSchema.default('STANDARD'),
  mode: GameModeSchema.default('MIX'),
  phase: MatchPhaseSchema,
  roundNumber: z.number().int().min(1).max(10),
  totalRounds: z
    .number()
    .int()
    .refine((n) => n === 2 || n === 3 || n === 5 || n === 7 || n === 10)
    .default(TOTAL_ROUNDS),
  serverNow: z.number().int(),
  phaseEndsAt: z.number().int().nullable(),
  participants: z.array(MatchParticipantSnapshotSchema),
  question: PublicQuestionSchema.nullable(),
  me: MySubmissionSchema.nullable(),
  lastResult: RoundReviewDataSchema.nullable(),
  standings: z.array(StandingSchema).nullable(),
  championship: ChampionshipStateSchema.nullable().optional(),
});
export type MatchSnapshot = z.infer<typeof MatchSnapshotSchema>;

// ============================================================================
// Leaderboard Contracts
// ============================================================================

export const LeaderboardRowSchema = UserSummarySchema.extend({
  rank: z.number().int().positive(),
  xp: z.number().int().nonnegative(),
  tier: z.enum(['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond']),
  wins: z.number().int().nonnegative(),
});
export type LeaderboardRow = z.infer<typeof LeaderboardRowSchema>;

export const LeaderboardResponseSchema = z.object({
  period: LeaderboardPeriodSchema,
  rows: z.array(LeaderboardRowSchema),
  callerRow: LeaderboardRowSchema.nullable(),
});
export type LeaderboardResponse = z.infer<typeof LeaderboardResponseSchema>;

export const ActivityBreakdownSchema = z.object({
  solo: z.number().int().nonnegative(),
  arena: z.number().int().nonnegative(),
  championship: z.number().int().nonnegative(),
  boss: z.number().int().nonnegative(),
});
export type ActivityBreakdown = z.infer<typeof ActivityBreakdownSchema>;

export const ActivityDaySchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  count: z.number().int().nonnegative(),
  breakdown: ActivityBreakdownSchema,
});
export type ActivityDay = z.infer<typeof ActivityDaySchema>;

export const ActivityHeatmapSchema = z.object({
  days: z.array(ActivityDaySchema),
  currentStreak: z.number().int().nonnegative(),
  longestStreak: z.number().int().nonnegative(),
  activeDays: z.number().int().nonnegative(),
  totalActivities: z.number().int().nonnegative(),
});
export type ActivityHeatmap = z.infer<typeof ActivityHeatmapSchema>;

// ============================================================================
// Realtime Event Payloads
// ============================================================================

export const SubmissionStatusEventSchema = z.object({
  userId: z.string().uuid(),
  status: PlayerRoundStatusSchema,
});
export type SubmissionStatusEvent = z.infer<typeof SubmissionStatusEventSchema>;

export const SubmissionResultEventSchema = MySubmissionSchema.extend({
  roundNumber: z.number().int().min(1).max(10),
});
export type SubmissionResultEvent = z.infer<typeof SubmissionResultEventSchema>;

export const SoloSessionSchema = z.object({
  sessionId: z.string().uuid(),
  mode: GameModeSchema,
  position: z.number().int().nonnegative(),
  totalQuestions: z.number().int().refine((n) => n === 5 || n === 7 || n === 10),
  completed: z.boolean(),
  question: PublicQuestionSchema.nullable(),
});
export type SoloSession = z.infer<typeof SoloSessionSchema>;

export const MatchErrorEventSchema = z.object({
  code: ErrorCodeSchema,
  message: z.string(),
});
export type MatchErrorEvent = z.infer<typeof MatchErrorEventSchema>;

// ============================================================================
// API Envelope Helpers
// ============================================================================

export interface ApiSuccess<T> {
  data: T;
  requestId: string;
}

export interface ApiError {
  error: {
    code: ErrorCode;
    message: string;
  };
  requestId: string;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;
