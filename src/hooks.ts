import type { HookEvent, HookPayload, ToolResult } from "./types";
import { RunStore } from "./run-store";

type HookFn = (payload: HookPayload) => Promise<HookPayload | void> | HookPayload | void;

export class HookBus {
  private readonly hooks = new Map<HookEvent, HookFn[]>();

  constructor() {
    for (const event of HookBus.events) {
      this.hooks.set(event, []);
    }
  }

  static readonly events: HookEvent[] = [
    "SessionStart",
    "SessionEnd",
    "UserPromptSubmit",
    "PreToolUse",
    "PostToolUse",
    "Notification",
    "PreCompact",
    "Stop",
  ];

  on(event: HookEvent, fn: HookFn): void {
    this.hooks.get(event)?.push(fn);
  }

  async fire(event: HookEvent, payload: HookPayload): Promise<HookPayload> {
    let next: HookPayload = { event, ...payload };
    for (const hook of this.hooks.get(event) ?? []) {
      const result = await hook(next);
      if (result) next = result;
    }
    return next;
  }
}

export function installDefaultHooks(bus: HookBus, store: RunStore): void {
  bus.on("SessionStart", async (payload) => {
    await store.appendTrace({ event: "SessionStart", ...payload });
    return payload;
  });

  bus.on("SessionEnd", async (payload) => {
    await store.appendTrace({ event: "SessionEnd", ...payload });
    return payload;
  });

  bus.on("UserPromptSubmit", async (payload) => {
    await store.appendTrace({ event: "UserPromptSubmit", task: payload.message });
    return payload;
  });

  bus.on("PreToolUse", destructiveCommandGuard);
  bus.on("PreToolUse", networkGuard);

  bus.on("PostToolUse", async (payload) => {
    const result = payload.result as ToolResult | undefined;
    await store.appendTrace({
      event: "PostToolUse",
      tool: payload.tool,
      ok: result?.ok,
      exitCode: result?.exitCode,
      durationMs: result?.durationMs,
      tokenEstimate: result?.tokenEstimate,
    });
    if (result) await store.appendToolCall(result);
    return payload;
  });

  bus.on("Notification", async (payload) => {
    await store.appendTrace({ event: "Notification", message: payload.message });
    return payload;
  });

  bus.on("PreCompact", async (payload) => {
    await store.appendTrace({ event: "PreCompact", reason: payload.reason });
    return payload;
  });

  bus.on("Stop", async (payload) => {
    await store.appendTrace({ event: "Stop", reason: payload.reason });
    return payload;
  });
}

export function destructiveCommandGuard(payload: HookPayload): HookPayload {
  if (payload.tool !== "run_shell" && payload.tool !== "git") return payload;
  const command = String(payload.args?.command ?? payload.args?.args ?? payload.args?.action ?? "");
  const blockedPatterns = [
    /\brm\s+-rf\b/,
    /\bsudo\b/,
    /\bshutdown\b/,
    /\breboot\b/,
    /\bmkfs\b/,
    /\bdd\s+if=/,
    /:\(\)\s*\{\s*:\|:/,
    />\s*\/dev\/sd[a-z]/,
    /\bgit\s+push\b.*\bmain\b/,
    /\bgit\s+push\b.*\bmaster\b/,
  ];
  if (blockedPatterns.some((pattern) => pattern.test(command))) {
    return {
      ...payload,
      blocked: true,
      reason: "destructive command blocked by PreToolUse hook",
    };
  }
  return payload;
}

export function networkGuard(payload: HookPayload): HookPayload {
  if (payload.tool !== "run_shell") return payload;
  const command = String(payload.args?.command ?? "");
  const allowNetwork = payload.args?.allowNetwork === true;
  if (!allowNetwork && /\b(curl|wget|nc|ncat|telnet|ssh|scp|rsync)\b/.test(command)) {
    return {
      ...payload,
      blocked: true,
      reason: "network command blocked unless allowNetwork=true",
    };
  }
  return payload;
}
