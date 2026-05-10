import type { HookBus } from "../hooks";
import type { SandboxBackend } from "../sandbox/interface";
import type { ToolCall, ToolName, ToolResult } from "../types";
import { truncateForObservation } from "../truncate";
import { assertSafeRelativePath, numberArg, shellQuote, stringArg } from "./guards";

export const TOOL_DESCRIPTIONS: Record<ToolName, string> = {
  read_file: "Read a UTF-8 file from the sandbox worktree. Args: path, optional startLine, endLine.",
  edit_file: "Replace exact text in a sandbox file. Args: path, oldText, newText.",
  ripgrep: "Search with ripgrep inside the sandbox worktree. Args: pattern, optional glob.",
  tree_sitter_symbols: "List likely symbols in source files using fast language-aware regexes. Args: optional path.",
  run_shell: "Run a shell command in the sandbox worktree. Args: command, optional timeoutSec, allowNetwork.",
  git: "Run safe git actions in the sandbox. Args: action=status|diff|branch|create_branch|commit, optional message/name.",
};

export class ToolDispatcher {
  constructor(
    private readonly sandbox: SandboxBackend,
    private readonly hooks: HookBus,
    private readonly maxObservationTokens = 4096,
  ) {}

  async dispatch(call: ToolCall): Promise<ToolResult> {
    const started = Date.now();
    const pre = await this.hooks.fire("PreToolUse", { tool: call.tool, args: call.args });
    if (pre.blocked) {
      const result = this.result(call, started, {
        ok: false,
        exitCode: 126,
        stderr: String(pre.reason ?? "blocked by hook"),
      });
      await this.hooks.fire("PostToolUse", { tool: call.tool, args: call.args, result });
      return result;
    }

    let raw: { ok: boolean; exitCode?: number; stdout?: string; stderr?: string; error?: string };
    try {
      raw = await this.run(call);
    } catch (error) {
      raw = { ok: false, exitCode: 1, stderr: error instanceof Error ? error.message : String(error) };
    }
    const result = this.result(call, started, raw);
    await this.hooks.fire("PostToolUse", { tool: call.tool, args: call.args, result });
    return result;
  }

  private async run(call: ToolCall): Promise<{ ok: boolean; exitCode?: number; stdout?: string; stderr?: string; error?: string }> {
    switch (call.tool) {
      case "read_file":
        return this.readFile(call.args);
      case "edit_file":
        return this.editFile(call.args);
      case "ripgrep":
        return this.ripgrep(call.args);
      case "tree_sitter_symbols":
        return this.symbols(call.args);
      case "run_shell":
        return this.runShell(call.args);
      case "git":
        return this.git(call.args);
      default:
        return { ok: false, stderr: `unknown tool ${(call as ToolCall).tool}` };
    }
  }

  private async readFile(args: Record<string, unknown>) {
    const path = assertSafeRelativePath(args.path);
    const start = numberArg(args, "startLine", 1);
    const end = numberArg(args, "endLine", 500);
    const command = `python3 - <<'PY'\nfrom pathlib import Path\np = Path(${JSON.stringify(path)})\ntext = p.read_text(encoding='utf-8', errors='replace').splitlines()\nstart = max(1, ${start})\nend = min(len(text), ${end})\nfor i in range(start, end + 1):\n    print(f\"{i}: {text[i-1]}\")\nPY`;
    const exec = await this.sandbox.exec(command);
    return { ok: exec.exitCode === 0, exitCode: exec.exitCode, stdout: exec.stdout, stderr: exec.stderr };
  }

  private async editFile(args: Record<string, unknown>) {
    const path = assertSafeRelativePath(args.path);
    const oldText = stringArg(args, "oldText");
    const newText = stringArg(args, "newText");
    if (!oldText) throw new Error("edit_file requires oldText");
    const command = `python3 - <<'PY'\nfrom pathlib import Path\np = Path(${JSON.stringify(path)})\ntext = p.read_text(encoding='utf-8')\nold = ${JSON.stringify(oldText)}\nnew = ${JSON.stringify(newText)}\nif old not in text:\n    raise SystemExit('oldText not found')\np.write_text(text.replace(old, new, 1), encoding='utf-8')\nprint('edited', p)\nPY`;
    const exec = await this.sandbox.exec(command);
    return { ok: exec.exitCode === 0, exitCode: exec.exitCode, stdout: exec.stdout, stderr: exec.stderr };
  }

  private async ripgrep(args: Record<string, unknown>) {
    const pattern = stringArg(args, "pattern");
    if (!pattern) throw new Error("ripgrep requires pattern");
    const glob = args.glob ? ` -g ${shellQuote(String(args.glob))}` : "";
    const exec = await this.sandbox.exec(`rg --line-number --hidden --glob '!.git'${glob} ${shellQuote(pattern)} .`, {
      timeoutSec: numberArg(args, "timeoutSec", 20),
    });
    return { ok: exec.exitCode === 0 || exec.exitCode === 1, exitCode: exec.exitCode, stdout: exec.stdout, stderr: exec.stderr };
  }

  private async symbols(args: Record<string, unknown>) {
    const root = args.path ? assertSafeRelativePath(args.path) : ".";
    const command = [
      "rg --line-number --hidden --glob '!.git'",
      "--glob '*.{ts,tsx,js,jsx,py,go,rs,java,kt,rb,php,cs}'",
      shellQuote("^(export\\s+)?(async\\s+)?(function|class|interface|type|const|let|var)\\s+[A-Za-z_]|^\\s*(def|class)\\s+[A-Za-z_]|^\\s*(pub\\s+)?(fn|struct|enum|trait)\\s+[A-Za-z_]"),
      shellQuote(root),
    ].join(" ");
    const exec = await this.sandbox.exec(command, { timeoutSec: numberArg(args, "timeoutSec", 20) });
    return { ok: exec.exitCode === 0 || exec.exitCode === 1, exitCode: exec.exitCode, stdout: exec.stdout, stderr: exec.stderr };
  }

  private async runShell(args: Record<string, unknown>) {
    const command = stringArg(args, "command");
    if (!command) throw new Error("run_shell requires command");
    const exec = await this.sandbox.exec(command, {
      timeoutSec: numberArg(args, "timeoutSec", 30),
      env: typeof args.env === "object" && args.env ? (args.env as Record<string, string>) : undefined,
    });
    return { ok: exec.exitCode === 0, exitCode: exec.exitCode, stdout: exec.stdout, stderr: exec.stderr };
  }

  private async git(args: Record<string, unknown>) {
    const action = stringArg(args, "action", "status");
    const command = this.gitCommand(action, args);
    const exec = await this.sandbox.exec(command, { timeoutSec: numberArg(args, "timeoutSec", 60) });
    return { ok: exec.exitCode === 0, exitCode: exec.exitCode, stdout: exec.stdout, stderr: exec.stderr };
  }

  private gitCommand(action: string, args: Record<string, unknown>): string {
    switch (action) {
      case "status":
        return "git status --short --branch";
      case "diff":
        return "git diff -- .";
      case "branch":
        return "git branch --show-current";
      case "create_branch": {
        const name = stringArg(args, "name", `agent/${Date.now().toString(36)}`);
        if (name === "main" || name === "master") throw new Error("refuse to create or switch to main/master");
        return `git checkout -B ${shellQuote(name)}`;
      }
      case "commit": {
        const message = stringArg(args, "message", "agent changes");
        return `git add . && git commit -m ${shellQuote(message)}`;
      }
      default:
        throw new Error(`unsupported git action: ${action}`);
    }
  }

  private result(
    call: ToolCall,
    started: number,
    raw: { ok: boolean; exitCode?: number; stdout?: string; stderr?: string; error?: string },
  ): ToolResult {
    const stdout = truncateForObservation(raw.stdout ?? "", this.maxObservationTokens);
    const stderr = truncateForObservation(raw.stderr ?? raw.error ?? "", Math.max(512, Math.floor(this.maxObservationTokens / 4)));
    return {
      ok: raw.ok,
      tool: call.tool,
      args: call.args,
      exitCode: raw.exitCode,
      stdout: stdout.text,
      stderr: stderr.text,
      error: raw.error,
      truncated: stdout.truncated || stderr.truncated,
      tokenEstimate: stdout.tokenEstimate + stderr.tokenEstimate,
      durationMs: Date.now() - started,
    };
  }
}
