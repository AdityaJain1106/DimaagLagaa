export interface JudgeLimits {
  timeMs: number;
  memoryMb: number;
}

export interface JudgeOutput {
  stdout: string;
  stderr: string;
  timedOut: boolean;
  compileFailed: boolean;
}

export interface JudgeAdapter {
  run(source: string, limits: JudgeLimits): Promise<JudgeOutput>;
}
