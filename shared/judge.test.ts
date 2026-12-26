import { describe, expect, it } from 'vitest';
import { buildSource, evaluateJudgeOutput } from '../supabase/functions/_shared/buildSource';

describe('buildSource & evaluateJudgeOutput', () => {
  it('wraps prefix, playerCode, suffix, support, and nonce-replaced probe', () => {
    const src = buildSource(
      { prefix: 'class Solution {\n', suffix: '\n}', support: 'class Helper {}' },
      '  int x = 1;',
      'class Main { String n = "__NONCE__"; }',
      'abc123'
    );
    expect(src).toContain('class Solution {\n  int x = 1;\n}');
    expect(src).toContain('class Helper {}');
    expect(src).toContain('String n = "abc123";');
  });

  it('checks verdict order: INTERNAL_ERROR -> COMPILE_ERROR -> TIME_LIMIT -> RUNTIME_ERROR -> WRONG_ANSWER -> ACCEPTED', () => {
    const tests = [
      { name: 'vis', hidden: false, expectedOutput: '2' },
      { name: 'hid', hidden: true, expectedOutput: '3' },
    ];

    expect(
      evaluateJudgeOutput(
        { stdout: '', stderr: '', timedOut: true, compileFailed: true, internalError: true },
        tests,
        'n1'
      ).verdict
    ).toBe('INTERNAL_ERROR');

    expect(
      evaluateJudgeOutput(
        { stdout: '', stderr: 'Main.java:3: error: ...', timedOut: true, compileFailed: true },
        tests,
        'n1'
      ).verdict
    ).toBe('COMPILE_ERROR');

    expect(
      evaluateJudgeOutput(
        { stdout: '', stderr: '', timedOut: true, compileFailed: false },
        tests,
        'n1'
      ).verdict
    ).toBe('TIME_LIMIT');

    expect(
      evaluateJudgeOutput(
        { stdout: 'n1|0|2\nn1|1|!NullPointerException', stderr: '', timedOut: false, compileFailed: false },
        tests,
        'n1'
      ).verdict
    ).toBe('RUNTIME_ERROR');

    const wrong = evaluateJudgeOutput(
      { stdout: 'n1|0|2\nn1|1|999', stderr: '', timedOut: false, compileFailed: false },
      tests,
      'n1'
    );
    expect(wrong.verdict).toBe('WRONG_ANSWER');
    // Hidden test must NOT expose expectedOutput or actualOutput
    expect(wrong.testResults[1]?.hidden).toBe(true);
    expect(wrong.testResults[1]?.expectedOutput).toBeUndefined();
    expect(wrong.testResults[1]?.actualOutput).toBeUndefined();

    const accepted = evaluateJudgeOutput(
      { stdout: 'n1|0|2\nn1|1|3', stderr: '', timedOut: false, compileFailed: false },
      tests,
      'n1'
    );
    expect(accepted.verdict).toBe('ACCEPTED');
    expect(accepted.testResults.every((t) => t.passed)).toBe(true);
  });
});
