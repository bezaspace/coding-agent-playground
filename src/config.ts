import type { RunConfig } from "./types";

export const KILO_BASE_URL = "https://api.kilo.ai/api/gateway";
export const DEFAULT_MODEL = "stepfun/step-3.5-flash:free";

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function floatEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function defaultRunConfig(input: {
  repo: string;
  task: string;
  dryRunPr?: boolean;
  sandbox?: "daytona" | "local";
  runId?: string;
}): RunConfig {
  return {
    repo: input.repo,
    task: input.task,
    dryRunPr: input.dryRunPr ?? true,
    sandbox: input.sandbox ?? "daytona",
    model: process.env.AGENT_MODEL || DEFAULT_MODEL,
    maxTurns: intEnv("AGENT_MAX_TURNS", 50),
    maxTokens: intEnv("AGENT_MAX_TOKENS", 200_000),
    maxRequests: intEnv("AGENT_MAX_REQUESTS", 80),
    maxDollars: floatEnv("AGENT_MAX_DOLLARS", 5),
    wallClockMs: intEnv("AGENT_WALL_CLOCK_MS", 30 * 60 * 1000),
    runId: input.runId,
  };
}
