import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { appendFile, cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join, relative } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { defaultRunConfig } from "../config";
import { runAgent } from "../agent/loop";

interface EvalTask {
  id?: string;
  repo: string;
  task: string;
  verify?: string;
  category?: string;
  expected?: string;
}

export async function runEval(options: { suite: string; sandbox: "daytona" | "local"; outDir?: string }): Promise<void> {
  const outDir = options.outDir ?? ".agent/eval";
  await mkdir(outDir, { recursive: true });
  const output = join(outDir, "results.jsonl");
  const rl = createInterface({ input: createReadStream(options.suite), crlfDelay: Infinity });

  for await (const line of rl) {
    if (!line.trim()) continue;
    const task = JSON.parse(line) as EvalTask;
    const started = Date.now();
    const result = await runAgent(defaultRunConfig({ repo: task.repo, task: task.task, sandbox: options.sandbox, dryRunPr: true }));
    const verification = task.verify
      ? await verifyPatch({
          repo: task.repo,
          patchPath: join(result.runDir, "final.patch"),
          command: task.verify,
        })
      : { passed: result.state.status === "complete", output: "no verifier configured" };
    await appendFile(
      output,
      `${JSON.stringify({
        id: task.id,
        repo: task.repo,
        category: task.category,
        task: task.task,
        status: result.state.status,
        stopReason: result.state.stopReason,
        passed: result.state.status === "complete" && verification.passed,
        verifyCommand: task.verify,
        verifyOutput: verification.output,
        runDir: relative(process.cwd(), result.runDir),
        durationMs: Date.now() - started,
        budget: result.state.budget,
        baseline: null,
      })}\n`,
    );
  }

  console.log(`Wrote eval results to ${output}`);
}

async function verifyPatch(input: { repo: string; patchPath: string; command: string }): Promise<{ passed: boolean; output: string }> {
  const patch = await readFile(input.patchPath, "utf8").catch(() => "");
  if (!patch.trim()) return { passed: false, output: "empty final.patch" };

  const temp = await mkdtemp(join(tmpdir(), "agent-eval-verify-"));
  try {
    await cp(input.repo, temp, {
      recursive: true,
      filter: (src) => !src.includes("/.git/") && !src.includes("/.agent/"),
    });
    const apply = await runShell("git init >/dev/null && git apply --whitespace=nowarn -", temp, patch);
    if (apply.exitCode !== 0) return { passed: false, output: `git apply failed\n${apply.output}` };

    const verify = await runShell(input.command, temp);
    return { passed: verify.exitCode === 0, output: verify.output.slice(0, 4000) };
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

async function runShell(command: string, cwd: string, stdin = ""): Promise<{ exitCode: number; output: string }> {
  return new Promise((resolveRun) => {
    const child = spawn(command, { cwd, shell: true, stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.on("close", (code) => {
      resolveRun({ exitCode: code ?? 0, output });
    });
    child.stdin.end(stdin);
  });
}
