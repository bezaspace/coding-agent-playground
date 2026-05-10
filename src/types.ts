export type TodoStatus = "pending" | "in_progress" | "done" | "failed";

export interface TodoItem {
  id: number;
  title: string;
  status: TodoStatus;
  notes?: string;
}

export interface PlanState {
  goal: string;
  items: TodoItem[];
}

export type ToolName =
  | "read_file"
  | "edit_file"
  | "ripgrep"
  | "tree_sitter_symbols"
  | "run_shell"
  | "git";

export interface ToolCall {
  tool: ToolName;
  args: Record<string, unknown>;
}

export interface ToolResult {
  ok: boolean;
  tool: ToolName;
  args: Record<string, unknown>;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
  error?: string;
  truncated: boolean;
  tokenEstimate: number;
  durationMs: number;
}

export interface AgentStep {
  plan: TodoItem[];
  action: ToolCall | null;
  final?: {
    summary: string;
    prTitle?: string;
    prBody?: string;
  } | null;
}

export interface BudgetSnapshot {
  turnsUsed: number;
  tokensUsed: number;
  requestsUsed: number;
  dollarsUsed: number;
  maxTurns: number;
  maxTokens: number;
  maxRequests: number;
  maxDollars: number;
  wallClockMs: number;
}

export interface RunConfig {
  repo: string;
  task: string;
  model: string;
  dryRunPr: boolean;
  sandbox: "daytona" | "local";
  maxTurns: number;
  maxTokens: number;
  maxRequests: number;
  maxDollars: number;
  wallClockMs: number;
  runId?: string;
}

export interface RunState {
  runId: string;
  startedAt: string;
  endedAt?: string;
  repo: string;
  task: string;
  model: string;
  plan: PlanState;
  observations: ToolResult[];
  budget: BudgetSnapshot;
  status: "running" | "complete" | "stopped" | "failed";
  stopReason?: string;
}

export type HookEvent =
  | "SessionStart"
  | "SessionEnd"
  | "UserPromptSubmit"
  | "PreToolUse"
  | "PostToolUse"
  | "Notification"
  | "PreCompact"
  | "Stop";

export interface HookPayload {
  event?: HookEvent;
  runId?: string;
  tool?: ToolName;
  args?: Record<string, unknown>;
  result?: ToolResult;
  reason?: string;
  blocked?: boolean;
  message?: string;
  [key: string]: unknown;
}
