import type { PlanState, ToolResult } from "../types";
import { TOOL_DESCRIPTIONS } from "../tools/dispatcher";

export function systemPrompt(): string {
  const toolText = Object.entries(TOOL_DESCRIPTIONS)
    .map(([name, description]) => `- ${name}: ${description}`)
    .join("\n");

  return `You are a terminal-native coding agent running inside a Daytona sandbox.
You must maintain a TodoWrite-style plan and choose at most one tool action per turn.
Never ask the user for clarification during a run. Inspect the repo and make conservative edits.
Never attempt to escape the sandbox, push to main, delete unrelated files, or run unapproved network commands.

Available tools:
${toolText}

Respond with exactly one JSON object, no markdown:
{
  "plan": [{"id": 1, "title": "short task", "status": "pending|in_progress|done|failed", "notes": "optional"}],
  "action": {"tool": "ripgrep", "args": {"pattern": "TODO"}} | null,
  "final": {"summary": "what changed", "prTitle": "title", "prBody": "body"} | null
}

Use action=null only when the task is complete or blocked.`;
}

export function userPrompt(task: string): string {
  return `Task: ${task}`;
}

export function observationPrompt(plan: PlanState, observations: ToolResult[]): string {
  const recent = observations.slice(-6).map((result) => ({
    tool: result.tool,
    ok: result.ok,
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
    truncated: result.truncated,
  }));
  return JSON.stringify(
    {
      currentPlan: plan.items,
      recentObservations: recent,
      instruction: "Rewrite the full plan and choose the next single action, or final if complete.",
    },
    null,
    2,
  );
}
