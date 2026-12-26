import type { JudgeAdapter, JudgeLimits, JudgeOutput } from './adapter';

const JUDGE0_LANG_IDS: Record<string, number> = {
  JAVA: 62,
  CPP: 54,
  PYTHON: 71,
};

export class Judge0Adapter implements JudgeAdapter {
  constructor(
    private readonly baseUrl = 'https://ce.judge0.com',
    private readonly language: 'JAVA' | 'CPP' | 'PYTHON' = 'JAVA',
    private readonly apiKey?: string
  ) {}

  async run(source: string, limits: JudgeLimits): Promise<JudgeOutput> {
    const languageId = JUDGE0_LANG_IDS[this.language] ?? 62;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiKey) {
      headers['X-RapidAPI-Key'] = this.apiKey;
    }

    const res = await fetch(
      `${this.baseUrl.replace(/\/$/, '')}/submissions?base64_encoded=false&wait=true`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          source_code: source,
          language_id: languageId,
          cpu_time_limit: Math.max(1, Math.ceil(limits.timeMs / 1000)),
          wall_time_limit: Math.max(2, Math.ceil(limits.timeMs / 1000) + 2),
          memory_limit: limits.memoryMb * 1024,
        }),
      }
    );

    if (!res.ok) {
      throw new Error(`Judge0 HTTP ${res.status}`);
    }

    const data = await res.json();
    const statusId = Number(data.status?.id ?? 0);

    if (statusId === 6) {
      return {
        stdout: '',
        stderr: data.compile_output ?? data.stderr ?? 'Compilation failed',
        timedOut: false,
        compileFailed: true,
      };
    }

    if (statusId === 5) {
      return {
        stdout: data.stdout ?? '',
        stderr: data.stderr ?? 'Time Limit Exceeded',
        timedOut: true,
        compileFailed: false,
      };
    }

    if (statusId === 13 || statusId === 14) {
      throw new Error(data.status?.description ?? 'Judge0 internal error');
    }

    return {
      stdout: data.stdout ?? '',
      stderr: data.stderr ?? '',
      timedOut: false,
      compileFailed: false,
    };
  }
}
