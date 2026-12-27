import type { JudgeRunResult } from './buildSource.ts';

export type SupportedLang = 'JAVA' | 'CPP' | 'PYTHON';

const GODBOLT_COMPILERS: Record<SupportedLang, string> = {
  JAVA: 'java2102',
  CPP: 'g142',
  PYTHON: 'python312',
};

const WANDBOX_COMPILERS: Record<SupportedLang, string> = {
  JAVA: 'openjdk-jdk-21+35',
  CPP: 'gcc-head',
  PYTHON: 'cpython-3.13.18',
};

function sanitizeJavaForSingleFile(source: string): string {
  return source
    .replace(/\bpublic\s+class\s+Main\b/g, 'class Main')
    .replace(/\bpublic\s+class\s+Codec\b/g, 'class Codec')
    .replace(/\bpublic\s+class\s+Solution\b/g, 'class Solution');
}

export async function runGodbolt(source: string, lang: SupportedLang): Promise<JudgeRunResult> {
  const code = lang === 'JAVA' ? sanitizeJavaForSingleFile(source) : source;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(
      `https://godbolt.org/api/compiler/${GODBOLT_COMPILERS[lang]}/compile`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          source: code,
          options: {
            compilerOptions: { executorRequest: true },
            filters: { execute: true },
          },
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      return { stdout: '', stderr: '', timedOut: false, compileFailed: false, internalError: true };
    }

    const data = await res.json();
    const buildCode = Number(data.buildResult?.code ?? 0);
    if (buildCode !== 0) {
      const buildErr = Array.isArray(data.buildResult?.stderr)
        ? data.buildResult.stderr.map((x: { text?: string }) => x.text ?? '').join('\n')
        : '';
      return {
        stdout: '',
        stderr: buildErr.slice(0, 16_000) || 'Compilation failed',
        timedOut: false,
        compileFailed: true,
      };
    }

    if (data.timedOut) {
      return { stdout: '', stderr: 'Time Limit Exceeded', timedOut: true, compileFailed: false };
    }

    const stdout = Array.isArray(data.stdout)
      ? data.stdout.map((x: { text?: string }) => x.text ?? '').join('\n').slice(0, 64_000)
      : '';
    const stderr = Array.isArray(data.stderr)
      ? data.stderr.map((x: { text?: string }) => x.text ?? '').join('\n').slice(0, 16_000)
      : '';

    return {
      stdout,
      stderr,
      timedOut: false,
      compileFailed: false,
    };
  } catch {
    return { stdout: '', stderr: '', timedOut: false, compileFailed: false, internalError: true };
  } finally {
    clearTimeout(timer);
  }
}

export async function runWandbox(source: string, lang: SupportedLang): Promise<JudgeRunResult> {
  const code = lang === 'JAVA' ? sanitizeJavaForSingleFile(source) : source;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);

  try {
    const res = await fetch('https://wandbox.org/api/compile.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compiler: WANDBOX_COMPILERS[lang],
        code,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { stdout: '', stderr: '', timedOut: false, compileFailed: false, internalError: true };
    }

    const data = await res.json();
    const compilerError = String(data.compiler_error ?? '').slice(0, 16_000);
    if (compilerError) {
      return { stdout: '', stderr: compilerError, timedOut: false, compileFailed: true };
    }

    const signal = String(data.signal ?? '');
    return {
      stdout: String(data.program_output ?? '').slice(0, 64_000),
      stderr: String(data.program_error ?? '').slice(0, 16_000),
      timedOut: signal === 'SIGKILL' || sigIsTimeout(signal),
      compileFailed: false,
    };
  } catch {
    return { stdout: '', stderr: '', timedOut: false, compileFailed: false, internalError: true };
  } finally {
    clearTimeout(timer);
  }
}

function sigIsTimeout(sig: string): boolean {
  return sig === 'SIGKILL' || sig === 'SIGXCPU';
}

export async function executeWithFallback(
  source: string,
  lang: SupportedLang
): Promise<JudgeRunResult> {
  const primary = await runGodbolt(source, lang);
  if (!primary.internalError) return primary;
  return await runWandbox(source, lang);
}
