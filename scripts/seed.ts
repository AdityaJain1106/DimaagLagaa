import fs from 'node:fs';
import path from 'node:path';

interface SeedFile {
  sets: Array<{
    setNumber: number;
    version: number;
    title: string;
    status: string;
    questions: Array<{
      roundNumber: number;
      questionKey: string;
      type: 'MCQ' | 'DEBUG' | 'PARTIAL';
      difficulty: 'EASY' | 'MEDIUM' | 'HARD';
      topic: string;
      prompt: string;
      timeLimitSec: number;
      options?: Array<{ id: string; text: string }>;
      correctOptionId?: string;
      explanation?: string;
      code?: Record<string, unknown>;
      visibleTests?: Array<Record<string, unknown>>;
      secret?: {
        tests: Array<Record<string, unknown>>;
        limits: { timeMs: number; memoryMb: number };
        probe: string;
        referenceSolution: string;
        code?: Record<string, { probe: string; referenceSolution: string }>;
        explanation: string;
        noBug: boolean;
      };
    }>;
  }>;
}

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf-8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvFile(path.resolve(process.cwd(), 'supabase/.env'));
  loadEnvFile(path.resolve(process.cwd(), '.env'));

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (checked process.env, supabase/.env, and .env)');
    process.exit(1);
  }

  const seedPath = path.resolve(process.cwd(), 'supabase/seed/questions.json');
  const raw = fs.readFileSync(seedPath, 'utf-8');
  const data = JSON.parse(raw) as SeedFile;

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${serviceRoleKey}`,
    apikey: serviceRoleKey,
    'Content-Profile': 'app',
    'Accept-Profile': 'app',
    Prefer: 'resolution=merge-duplicates,return=representation',
  };

  let setCount = 0;
  let qCount = 0;
  let secretCount = 0;

  for (const s of data.sets) {
    const setRes = await fetch(`${supabaseUrl}/rest/v1/question_sets?on_conflict=set_number,version`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        set_number: s.setNumber,
        version: s.version,
        title: s.title,
        status: s.status,
      }),
    });
    if (!setRes.ok) {
      throw new Error(`Failed to upsert set ${s.setNumber}: ${await setRes.text()}`);
    }
    const [insertedSet] = (await setRes.json()) as Array<{ id: string }>;
    setCount++;

    for (const q of s.questions) {
      const qRes = await fetch(`${supabaseUrl}/rest/v1/questions?on_conflict=question_key`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          set_id: insertedSet!.id,
          round_number: q.roundNumber,
          question_key: q.questionKey,
          type: q.type,
          difficulty: q.difficulty,
          topic: q.topic,
          prompt: q.prompt,
          time_limit_sec: q.timeLimitSec,
          options: q.options ?? null,
          code: q.code ?? null,
          visible_tests: q.visibleTests ?? [],
        }),
      });
      if (!qRes.ok) {
        throw new Error(`Failed to upsert question ${q.questionKey}: ${await qRes.text()}`);
      }
      const [insertedQ] = (await qRes.json()) as Array<{ id: string }>;
      qCount++;

      const secretPayload =
        q.type === 'MCQ'
          ? {
              question_id: insertedQ!.id,
              evaluation: { correctOptionId: q.correctOptionId },
              code: null,
              explanation: q.explanation ?? null,
              no_bug: false,
            }
          : {
              question_id: insertedQ!.id,
              evaluation: {
                tests: q.secret?.tests ?? [],
                limits: q.secret?.limits ?? { timeMs: 6000, memoryMb: 512 },
              },
              code: {
                JAVA: {
                  probe: q.secret?.probe ?? '',
                  referenceSolution: q.secret?.referenceSolution ?? '',
                },
                ...(q.secret?.code ?? {}),
              },
              explanation: q.secret?.explanation ?? null,
              no_bug: q.secret?.noBug ?? false,
            };

      const secRes = await fetch(`${supabaseUrl}/rest/v1/question_secrets?on_conflict=question_id`, {
        method: 'POST',
        headers,
        body: JSON.stringify(secretPayload),
      });
      if (!secRes.ok) {
        throw new Error(`Failed to upsert secret ${q.questionKey}: ${await secRes.text()}`);
      }
      secretCount++;
    }
  }

  console.log(`Seeded ${setCount} sets, ${qCount} questions, ${secretCount} secrets.`);

  const weeklyPath = path.resolve(process.cwd(), 'supabase/seed/weekly.json');
  if (fs.existsSync(weeklyPath)) {
    const weeklyData = JSON.parse(fs.readFileSync(weeklyPath, 'utf-8')) as {
      weekKey: string;
      challenges: Array<Record<string, unknown>>;
    };
    let wCount = 0;
    for (const ch of weeklyData.challenges) {
      const wRes = await fetch(`${supabaseUrl}/rest/v1/weekly_challenges?on_conflict=slug`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          week_key: weeklyData.weekKey,
          slug: ch.slug,
          problem_number: ch.problemNumber,
          title: ch.title,
          topic: ch.topic,
          difficulty: ch.difficulty,
          xp_reward: ch.xpReward,
          prompt: ch.prompt,
          visible_tests: ch.visibleTests,
          starter_by_lang: ch.starterByLang,
          secret_by_lang: ch.secretByLang,
        }),
      });
      if (!wRes.ok) {
        throw new Error(`Failed to upsert weekly challenge ${ch.slug}: ${await wRes.text()}`);
      }
      wCount++;
    }
    console.log(`Seeded ${wCount} weekly challenges.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
