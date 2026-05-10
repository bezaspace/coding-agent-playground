import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import type { SandboxBackend, SandboxExecResult } from "./interface";

interface BridgeResponse {
  ok: boolean;
  id?: string;
  result?: string;
  exitCode?: number;
  error?: string;
}

export class DaytonaSandbox implements SandboxBackend {
  id = "";
  workdir = "/home/daytona/workspace/repo";

  private readonly bridge = resolve(process.cwd(), "scripts/daytona_bridge.py");

  async start(repo: string): Promise<void> {
    if (!process.env.DAYTONA_API_KEY) {
      throw new Error("DAYTONA_API_KEY is required for Daytona sandbox runs. Use --sandbox local for offline tests.");
    }
    const created = await this.bridgeCall({ op: "create" });
    if (!created.id) throw new Error("Daytona bridge did not return a sandbox id");
    this.id = created.id;

    if (/^https?:\/\//.test(repo) || repo.endsWith(".git")) {
      await this.exec(`mkdir -p ${shellQuote(this.workdir)} && git clone ${shellQuote(repo)} ${shellQuote(this.workdir)}`, {
        cwd: "/",
        timeoutSec: 300,
      });
      return;
    }

    const temp = await mkdtemp(join(tmpdir(), "agent-repo-"));
    const archive = join(temp, "repo.tgz");
    await runLocal(`tar --exclude=.git --exclude=.agent -czf ${shellQuote(archive)} -C ${shellQuote(resolve(repo))} .`);
    await this.bridgeCall({ op: "upload", id: this.id, source: archive, destination: "/tmp/repo.tgz" });
    await this.exec(`mkdir -p ${shellQuote(this.workdir)} && tar -xzf /tmp/repo.tgz -C ${shellQuote(this.workdir)}`, {
      cwd: "/",
      timeoutSec: 300,
    });
    await this.exec("git init >/dev/null 2>&1 || true && git config user.name 'Coding Agent' && git config user.email 'coding-agent@example.com' && git add . >/dev/null 2>&1 && git commit -m 'sandbox base' >/dev/null 2>&1 || true", { timeoutSec: 60 });
  }

  async exec(command: string, options: { cwd?: string; env?: Record<string, string>; timeoutSec?: number } = {}): Promise<SandboxExecResult> {
    const response = await this.bridgeCall({
      op: "exec",
      id: this.id,
      command,
      cwd: this.resolveCwd(options.cwd),
      env: options.env ?? {},
      timeout: options.timeoutSec ?? 30,
    });
    return {
      exitCode: response.exitCode ?? (response.ok ? 0 : 1),
      stdout: response.result ?? "",
      stderr: response.ok ? "" : response.error ?? "",
    };
  }

  async cleanup(): Promise<void> {
    if (!this.id) return;
    await this.bridgeCall({ op: "delete", id: this.id }).catch(() => undefined);
  }

  private async bridgeCall(payload: Record<string, unknown>): Promise<BridgeResponse> {
    return new Promise((resolveCall, reject) => {
      const child = spawn("python3", [this.bridge], {
        stdio: ["pipe", "pipe", "pipe"],
        env: process.env,
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk) => {
        stdout += chunk.toString();
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });
      child.on("close", (code) => {
        if (code !== 0) {
          reject(new Error(stderr || stdout || `Daytona bridge exited ${code}`));
          return;
        }
        try {
          const parsed = JSON.parse(stdout) as BridgeResponse;
          if (!parsed.ok) reject(new Error(parsed.error || "Daytona bridge failed"));
          else resolveCall(parsed);
        } catch (error) {
          reject(error);
        }
      });
      child.stdin.end(JSON.stringify(payload));
    });
  }

  private resolveCwd(cwd: string | undefined): string {
    if (!cwd) return this.workdir;
    if (cwd.startsWith("/")) return cwd;
    return `${this.workdir}/${cwd}`;
  }
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

async function runLocal(command: string): Promise<void> {
  await new Promise<void>((resolveRun, reject) => {
    const child = spawn(command, { shell: true, stdio: "ignore" });
    child.on("close", (code) => (code === 0 ? resolveRun() : reject(new Error(`local command failed: ${command}`))));
  });
}
