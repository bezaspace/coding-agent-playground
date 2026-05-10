export interface SandboxExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface SandboxBackend {
  readonly id: string;
  readonly workdir: string;
  start(repo: string): Promise<void>;
  exec(command: string, options?: { cwd?: string; env?: Record<string, string>; timeoutSec?: number }): Promise<SandboxExecResult>;
  upload?(source: string, destination: string): Promise<void>;
  cleanup(): Promise<void>;
}
