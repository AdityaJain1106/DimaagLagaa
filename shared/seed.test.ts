import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PublicQuestionSchema, ROUND_CONFIG } from './contracts';

describe('supabase/seed/questions.json', () => {
  const seedPath = path.resolve(process.cwd(), 'supabase/seed/questions.json');
  const raw = JSON.parse(fs.readFileSync(seedPath, 'utf-8')) as {
    sets: Array<{
      setNumber: number;
      status: string;
      questions: Array<Record<string, unknown>>;
    }>;
  };

  it('contains 10 published sets with 70 questions in frozen round order', () => {
    expect(raw.sets).toHaveLength(10);
    let total = 0;

    for (let sIdx = 0; sIdx < raw.sets.length; sIdx++) {
      const s = raw.sets[sIdx]!;
      expect(s.setNumber).toBe(sIdx + 1);
      expect(s.status).toBe('PUBLISHED');
      expect(s.questions).toHaveLength(7);

      for (let rIdx = 0; rIdx < 7; rIdx++) {
        const q = s.questions[rIdx]!;
        const cfg = ROUND_CONFIG[rIdx]!;
        expect(q.roundNumber).toBe(cfg.roundNumber);
        expect(q.type).toBe(cfg.type);
        expect(q.timeLimitSec).toBe(cfg.timeLimitSec);

        // Validate public DTO stripping
        const dto = PublicQuestionSchema.parse({
          ...q,
          id: '11111111-1111-4111-8111-111111111111',
          options: q.options ?? null,
          code: q.code ? (q.code as Record<string, unknown>).JAVA : null,
          visibleTests: q.visibleTests ?? [],
        });
        expect('secret' in dto).toBe(false);
        expect('correctOptionId' in dto).toBe(false);

        if (cfg.type === 'MCQ') {
          expect(Array.isArray(q.options)).toBe(true);
          expect(typeof q.correctOptionId).toBe('string');
        } else {
          const sec = q.secret as { probe: string; tests: unknown[]; referenceSolution: string };
          expect(sec.probe).toContain('__NONCE__');
          expect(sec.tests.length).toBeGreaterThan(0);
          expect(sec.referenceSolution.length).toBeGreaterThan(0);
        }
        total++;
      }
    }

    expect(total).toBe(70);
  });
});
