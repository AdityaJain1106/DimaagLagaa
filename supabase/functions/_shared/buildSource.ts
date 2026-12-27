export interface CodeQuestionParts {
  prefix: string;
  suffix: string;
  support?: string;
}

export interface SecretTest {
  name?: string;
  hidden?: boolean;
  expectedOutput: string;
}

export interface JudgeRunResult {
  stdout: string;
  stderr: string;
  timedOut: boolean;
  compileFailed: boolean;
  internalError?: boolean;
}

export type JudgeVerdict =
  | 'INTERNAL_ERROR'
  | 'COMPILE_ERROR'
  | 'TIME_LIMIT'
  | 'RUNTIME_ERROR'
  | 'WRONG_ANSWER'
  | 'ACCEPTED';

export interface NormalizedTestResult {
  index: number;
  name?: string;
  passed: boolean;
  hidden: boolean;
  actualOutput?: string;
  expectedOutput?: string;
  error?: string;
}

export interface GradedSubmission {
  verdict: JudgeVerdict;
  message: string | null;
  testResults: NormalizedTestResult[];
}

/**
 * Normalizes Python indentation so players aren't penalized for off-by-N base indentation
 * or tabs when editing inside a locked prefix/suffix block, while preserving relative nesting.
 */
export function normalizePythonIndentation(prefix: string, playerCode: string): string {
  const expanded = playerCode.replace(/\t/g, '    ');
  if (!prefix || !prefix.endsWith('\n')) {
    return expanded;
  }

  const prefixLines = prefix.split(/\r?\n/);
  let lastNonEmpty = '';
  for (let i = prefixLines.length - 1; i >= 0; i--) {
    if (prefixLines[i]!.trim().length > 0) {
      lastNonEmpty = prefixLines[i]!;
      break;
    }
  }
  if (!lastNonEmpty) return expanded;

  const baseIndent = lastNonEmpty.match(/^ */)?.[0].length ?? 0;
  const expectedIndent = lastNonEmpty.trimEnd().endsWith(':') ? baseIndent + 4 : baseIndent;

  const lines = expanded.split(/\r?\n/);
  let minIndent = Infinity;
  for (const line of lines) {
    if (line.trim().length === 0) continue;
    const indent = line.match(/^ */)?.[0].length ?? 0;
    if (indent < minIndent) minIndent = indent;
  }

  if (minIndent === Infinity || minIndent === expectedIndent) {
    return expanded;
  }

  const delta = expectedIndent - minIndent;
  return lines
    .map((line) => {
      if (line.trim().length === 0) return '';
      if (delta > 0) return ' '.repeat(delta) + line;
      return line.slice(Math.min(-delta, line.match(/^ */)?.[0].length ?? 0));
    })
    .join('\n');
}

/**
 * Wraps the player's editable code with locked prefix, suffix, support, and private probe.
 * Replaces __NONCE__ in the probe with the per-submission random nonce.
 */
export function buildSource(
  parts: CodeQuestionParts,
  playerCode: string,
  probe: string,
  nonce: string,
  language: 'JAVA' | 'CPP' | 'PYTHON' = 'JAVA'
): string {
  const normalizedCode =
    language === 'PYTHON'
      ? normalizePythonIndentation(parts.prefix, playerCode)
      : playerCode;
  const supportBlock = parts.support ? `\n${parts.support}\n` : '\n';
  const renderedProbe = probe.replaceAll('__NONCE__', nonce);
  return `${parts.prefix}${normalizedCode}${parts.suffix}${supportBlock}${renderedProbe}\n`;
}

/**
 * Evaluates judge output against private expected test results in strict verdict order:
 * INTERNAL_ERROR -> COMPILE_ERROR -> TIME_LIMIT -> RUNTIME_ERROR -> WRONG_ANSWER -> ACCEPTED
 */
export function evaluateJudgeOutput(
  run: JudgeRunResult,
  tests: SecretTest[],
  nonce: string
): GradedSubmission {
  if (run.internalError) {
    return {
      verdict: 'INTERNAL_ERROR',
      message: 'The judge failed. This attempt was not counted.',
      testResults: [],
    };
  }

  if (run.compileFailed || run.stderr.toLowerCase().includes('compilation failed')) {
    return {
      verdict: 'COMPILE_ERROR',
      message: run.stderr.trim().slice(0, 1500) || "Doesn't compile",
      testResults: [],
    };
  }

  if (run.timedOut) {
    return {
      verdict: 'TIME_LIMIT',
      message: 'Too slow. Check for an endless loop',
      testResults: [],
    };
  }

  const parsedValues = new Map<number, string>();
  const prefix = `${nonce}|`;
  for (const rawLine of run.stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith(prefix)) continue;
    const rest = line.slice(prefix.length);
    const sep = rest.indexOf('|');
    if (sep === -1) continue;
    const idx = Number.parseInt(rest.slice(0, sep), 10);
    if (!Number.isInteger(idx) || idx < 0) continue;
    parsedValues.set(idx, rest.slice(sep + 1));
  }

  const results: NormalizedTestResult[] = [];
  let hasRuntimeError = false;
  let hasWrongAnswer = false;

  for (let i = 0; i < tests.length; i++) {
    const test = tests[i]!;
    const hidden = Boolean(test.hidden);
    const actual = parsedValues.get(i);

    if (actual === undefined || actual.startsWith('!')) {
      hasRuntimeError = true;
      results.push({
        index: i,
        name: test.name,
        passed: false,
        hidden,
        ...(hidden
          ? {}
          : {
              error: actual?.startsWith('!') ? actual.slice(1) : 'Missing test output',
              expectedOutput: test.expectedOutput,
            }),
      });
      continue;
    }

    const passed = actual.trim() === test.expectedOutput.trim();
    if (!passed) hasWrongAnswer = true;

    results.push({
      index: i,
      name: test.name,
      passed,
      hidden,
      ...(hidden
        ? {}
        : {
            actualOutput: actual,
            expectedOutput: test.expectedOutput,
          }),
    });
  }

  if (hasRuntimeError) {
    return {
      verdict: 'RUNTIME_ERROR',
      message: run.stderr.trim().slice(0, 800) || 'Your code crashed',
      testResults: results,
    };
  }

  if (hasWrongAnswer) {
    const firstFail = results.find((r) => !r.passed);
    return {
      verdict: 'WRONG_ANSWER',
      message: firstFail && !firstFail.hidden
        ? `Failed on ${firstFail.name ?? `test ${firstFail.index + 1}`}`
        : 'Wrong answer on hidden test',
      testResults: results,
    };
  }

  return {
    verdict: 'ACCEPTED',
    message: 'Accepted',
    testResults: results,
  };
}
