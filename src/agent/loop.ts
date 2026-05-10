import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { BudgetLedger } from "../budget";
import { HookBus, installDefaultHooks } from "../hooks";
import { KiloClient, type ChatMessage } from "../model/kilo";
import { DaytonaSandbox } from "../sandbox/daytona";
import { LocalSandbox } from "../sandbox/local";
import type { SandboxBackend } from "../sandbox/interface";
import { ToolDispatcher } from "../tools/dispatcher";
import type { PlanState, RunConfig, RunState, ToolResult } from "../types";
import { RunStore } from "../run-store";
import { observationPrompt, systemPrompt, userPrompt } from "./prompt";
import { openPullRequestFromSandbox } from "../github/pr";

export interface AgentRunResult {
  state: RunState;
  runDir: string;
}

export async function runAgent(config: RunConfig): Promise<AgentRunResult> {
  const runId = config.runId ?? randomUUID();
  const store = new RunStore(runId);
  await store.init();

  const budget = new BudgetLedger(config);
  const hooks = new HookBus();
  installDefaultHooks(hooks, store);

  const sandbox = createSandbox(config.sandbox);
  const plan: PlanState = { goal: config.task, items: [] };
  const observations: ToolResult[] = [];
  const state: RunState = {
    runId,
    startedAt: new Date().toISOString(),
    repo: config.repo,
    task: config.task,
    model: config.model,
    plan,
    observations,
    budget: budget.snapshot(),
    status: "running",
  };

  await store.writeState(state);
  await hooks.fire("SessionStart", { runId, repo: config.repo, task: config.task, model: config.model });

  let stopping = false;
  const cleanup = async () => {
    if (stopping) return;
    stopping = true;
    await sandbox.cleanup();
  };
  process.once("SIGINT", () => {
    void hooks.fire("Stop", { runId, reason: "cancelled" }).finally(cleanup).finally(() => process.exit(130));
  });

  try {
    await sandbox.start(config.repo);
    await sandbox.exec(`git checkout -B agent/${runId.slice(0, 8)}`, { timeoutSec: 60 });
    const dispatcher = new ToolDispatcher(sandbox, hooks);
    const client = new KiloClient({ model: config.model, apiKey: process.env.KILO_API_KEY });
    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt() },
      { role: "user", content: userPrompt(config.task) },
    ];
    await hooks.fire("UserPromptSubmit", { runId, message: config.task });

    while (true) {
      const stopReason = budget.exceeded();
      if (stopReason) {
        state.status = "stopped";
        state.stopReason = stopReason;
        await hooks.fire("Stop", { runId, reason: stopReason });
        break;
      }

      if (budget.shouldCompact()) {
        await hooks.fire("PreCompact", { runId, reason: "token_threshold" });
        compactMessages(messages);
      }

      const modelResult = await client.nextStep(messages);
      budget.recordModelRequest(modelResult.tokens, modelResult.dollars);
      plan.items = modelResult.step.plan;
      messages.push({ role: "assistant", content: modelResult.rawContent });

      if (modelResult.step.action) {
        const result = await dispatcher.dispatch(modelResult.step.action);
        budget.recordToolTokens(result.tokenEstimate);
        observations.push(result);
        messages.push({ role: "tool", content: JSON.stringify(result) });
        messages.push({ role: "user", content: observationPrompt(plan, observations) });
      } else {
        await writePrArtifacts({
          store,
          sandbox,
          dryRunPr: config.dryRunPr,
          prTitle: modelResult.step.final?.prTitle,
          prBody: modelResult.step.final?.prBody,
          summary: modelResult.step.final?.summary,
        });
        state.status = "complete";
        state.stopReason = "complete";
        await hooks.fire("Stop", { runId, reason: "complete" });
        break;
      }

      state.budget = budget.snapshot();
      await store.writeState(state);
    }
  } catch (error) {
    state.status = "failed";
    state.stopReason = error instanceof Error ? error.message : String(error);
    await hooks.fire("Stop", { runId, reason: state.stopReason });
  } finally {
    state.endedAt = new Date().toISOString();
    state.budget = budget.snapshot();
    await store.writeState(state);
    await hooks.fire("SessionEnd", { runId, status: state.status, reason: state.stopReason, budget: state.budget });
    await cleanup();
  }

  return { state, runDir: store.runDir };
}

function createSandbox(kind: "daytona" | "local"): SandboxBackend {
  return kind === "local" ? new LocalSandbox() : new DaytonaSandbox();
}

function compactMessages(messages: ChatMessage[]): void {
  if (messages.length <= 8) return;
  const kept = messages.slice(0, 2).concat(messages.slice(-6));
  const removed = messages.length - kept.length;
  messages.splice(0, messages.length, ...kept);
  messages.splice(2, 0, {
    role: "user",
    content: `Prior context compacted. ${removed} older messages were summarized away; rely on current plan and recent observations.`,
  });
}

async function writePrArtifacts(
  input: {
    store: RunStore;
    sandbox: SandboxBackend;
    dryRunPr: boolean;
    prTitle?: string;
    prBody?: string;
    summary?: string;
  },
): Promise<void> {
  const store = input.store;
  const sandbox = input.sandbox;
  const prTitle = input.prTitle || "Agent changes";
  const prBody = input.prBody || "Dry-run PR generated by the terminal-native coding agent.";
  const summary = input.summary || "Agent run completed.";
  const diff = await sandbox.exec("git diff -- .", { timeoutSec: 60 });
  const status = await sandbox.exec("git status --short --branch", { timeoutSec: 30 });
  const patch = diff.stdout || "";
  await store.writeArtifact("final.patch", patch);
  await store.writeArtifact(
    "pr-dry-run.md",
    [
      `# ${prTitle}`,
      "",
      summary,
      "",
      "## Status",
      "",
      "```",
      status.stdout.trim(),
      "```",
      "",
      "## Diff",
      "",
      "```diff",
      patch.trim(),
      "```",
      "",
      `Artifacts directory: ${join(store.runDir)}`,
    ].join("\n"),
  );

  if (!input.dryRunPr) {
    const token = process.env.GITHUB_TOKEN;
    if (!token) throw new Error("GITHUB_TOKEN is required for real PR creation");
    const pr = await openPullRequestFromSandbox({ sandbox, title: prTitle, body: prBody, token });
    await store.writeArtifact("pr-real.json", `${JSON.stringify(pr, null, 2)}\n`);
  }
}
