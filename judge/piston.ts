import type { JudgeAdapter, JudgeLimits, JudgeOutput } from './adapter';

export class PistonJudgeAdapter implements JudgeAdapter {
  constructor(
    private readonly baseUrl: string,
    private readonly javaVersion = '15.0.2'
  ) {}

  async run(source: string, limits: JudgeLimits): Promise<JudgeOutput> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/api/v2/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language: 'java',
        version: this.javaVersion,
        files: [{ name: 'Main.java', content: source }],
        compile_timeout: 10_000,
        run_timeout: limits.timeMs,
        compile_memory_limit: limits.memoryMb * 1024 * 1024,
        run_memory_limit: limits.memoryMb * 1024 * 1024,
      }),
    });

    if (!res.ok) {
      throw new Error(`Piston HTTP ${res.status}`);
    }

    const data = await res.json();
    if (data.compile && data.compile.code !== 0) {
      return {
        stdout: data.compile.stdout ?? '',
        stderr: data.compile.stderr ?? data.compile.output ?? 'Compilation failed',
        timedOut: false,
        compileFailed: true,
      };
    }

    if (!data.run) {
      throw new Error('Piston response missing run result');
    }

    const timedOut =
      data.run.signal === 'SIGKILL' ||
      String(data.run.stderr ?? '').toLowerCase().includes('timed out');

    return {
      stdout: data.run.stdout ?? '',
      stderr: data.run.stderr ?? '',
      timedOut,
      compileFailed: false,
    };
  }
}
