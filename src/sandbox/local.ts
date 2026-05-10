import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { spawn } from "node:child_process";
import type { SandboxBackend, SandboxExecResult } from "./interface";

export class LocalSandbox implements SandboxBackend {
  readonly id = `local-${Date.now().toString(36)}`;
  workdir = "";
  private root = "";

  async start(repo: string): Promise<void> {
    this.root = await mkdtemp(join(tmpdir(), "agent-local-"));
    this.workdir = join(this.root, basename(resolve(repo)) || "repo");
    await mkdir(this.workdir, { recursive: true });
    await cp(resolve(repo), this.workdir, {
      recursive: true,
      filter: (src) => !src.includes(`${resolve(repo)}/.git/`) && !src.includes(`${resolve(repo)}/.agent/`),
    });
    await this.exec("git init >/dev/null 2>&1 || true");
    await this.exec("git add . >/dev/null 2>&1 && git commit -m 'sandbox base' >/dev/null 2>&1 || true");
  }

  async exec(command: string, options: { cwd?: string; env?: Record<string, string>; timeoutSec?: number } = {}): Promise<SandboxExecResult> {
    const cwd = options.cwd ? join(this.workdir, options.cwd) : this.workdir;
    return new Promise((resolveExec) => {
      const child = spawn(command, {
        cwd,
        shell: true,
        env: { ...process.env, ...options.env },
        timeout: (options.timeoutSec ?? 30) * 1000,
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk) => {
        stdout += chunk.toString();
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });
      child.on("close", (code, signal) => {
        resolveExec({
          exitCode: signal ? 124 : code ?? 0,
          stdout,
          stderr: signal ? `${stderr}\nterminated by ${signal}` : stderr,
        });
      });
      child.on("error", (error) => {
        resolveExec({ exitCode: 1, stdout, stderr: error.message });
      });
    });
  }

  async cleanup(): Promise<void> {
    if (this.root) await rm(this.root, { recursive: true, force: true });
  }
}
