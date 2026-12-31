import { z } from 'https://esm.sh/zod@3.24.1';

const CONTROL_OR_ZW_RE = /[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/;

export const LanguageEnum = z.enum(['JAVA', 'CPP', 'PYTHON']);
export const GameModeEnum = z.enum(['MIX', 'MCQ_ONLY', 'CODE_ONLY']);
export const RoomFormatEnum = z.enum(['STANDARD', 'CHAMPIONSHIP']);
export const RoomCodeStr = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/, 'Invalid room code');

export const PatchMeSchema = z
  .object({
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_]{3,20}$/, 'Username must be 3-20 lowercase letters, numbers, or underscores')
      .optional(),
    selectedLanguage: LanguageEnum.optional(),
  })
  .strict();

export const CreateRoomSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .refine((v) => !CONTROL_OR_ZW_RE.test(v), 'Invalid characters in room name')
      .default('Battle Room'),
    maxPlayers: z.number().int().min(2).max(8).default(8),
    format: RoomFormatEnum.default('STANDARD'),
    mode: GameModeEnum.default('MIX'),
  })
  .strict();

export const SoloStartSchema = z
  .object({
    mode: GameModeEnum.default('MIX'),
  })
  .strict();

export const RoomCodeBodySchema = z
  .object({
    roomCode: RoomCodeStr,
  })
  .strict();

export const ReadyRoomSchema = z
  .object({
    roomCode: RoomCodeStr,
    ready: z.boolean(),
  })
  .strict();

export const UpdateRoomModeSchema = z
  .object({
    roomCode: RoomCodeStr,
    mode: GameModeEnum,
  })
  .strict();

export const UpdateRoomFormatSchema = z
  .object({
    roomCode: RoomCodeStr,
    format: RoomFormatEnum,
  })
  .strict();

export const CreateSubmissionSchema = z
  .object({
    matchId: z.string().uuid(),
    roundNumber: z.number().int().min(1).max(10),
    language: LanguageEnum,
    answer: z.string().min(1).max(8000),
    clientRequestId: z.string().uuid(),
  })
  .strict();

export const SoloSubmitSchema = z
  .object({
    language: LanguageEnum,
    answer: z.string().min(1).max(8000),
    clientRequestId: z.string().uuid(),
  })
  .strict();

export const WeeklySubmitSchema = z
  .object({
    language: LanguageEnum,
    answer: z.string().min(1).max(12000),
  })
  .strict();

export const FeedbackSchema = z
  .object({
    contact: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .refine((v) => !CONTROL_OR_ZW_RE.test(v), 'Invalid characters'),
    category: z.enum(['BUG', 'JUDGE', 'QUESTION', 'OTHER']),
    message: z
      .string()
      .trim()
      .min(5)
      .max(2000)
      .refine((v) => !CONTROL_OR_ZW_RE.test(v.replace(/[\r\n\t]/g, '')), 'Invalid characters'),
  })
  .strict();
