import path from "node:path";

export function assertSafeRelativePath(input: unknown, label = "path"): string {
  if (typeof input !== "string" || input.length === 0) {
    throw new Error(`${label} must be a non-empty string`);
  }
  if (input.startsWith("/") || input.startsWith("~")) {
    throw new Error(`${label} must be relative to the sandbox worktree`);
  }
  const normalized = path.posix.normalize(input.replaceAll("\\", "/"));
  if (normalized === "." || normalized.startsWith("../") || normalized.includes("/../")) {
    throw new Error(`${label} escapes sandbox worktree`);
  }
  return normalized;
}

export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

export function stringArg(args: Record<string, unknown>, key: string, fallback = ""): string {
  const value = args[key];
  if (value === undefined || value === null) return fallback;
  return String(value);
}

export function numberArg(args: Record<string, unknown>, key: string, fallback: number): number {
  const value = Number(args[key]);
  return Number.isFinite(value) ? value : fallback;
}
