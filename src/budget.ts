import type { BudgetSnapshot } from "./types";

export class BudgetLedger {
  private readonly startedAt = Date.now();
  private turnsUsed = 0;
  private tokensUsed = 0;
  private requestsUsed = 0;
  private dollarsUsed = 0;

  constructor(
    private readonly limits: {
      maxTurns: number;
      maxTokens: number;
      maxRequests: number;
      maxDollars: number;
      wallClockMs: number;
    },
  ) {}

  recordModelRequest(tokens: number, dollars: number): void {
    this.turnsUsed += 1;
    this.requestsUsed += 1;
    this.tokensUsed += Math.max(0, tokens);
    this.dollarsUsed += Math.max(0, dollars);
  }

  recordToolTokens(tokens: number): void {
    this.tokensUsed += Math.max(0, tokens);
  }

  exceeded(): string | null {
    if (this.turnsUsed >= this.limits.maxTurns) return "turn_limit";
    if (this.tokensUsed >= this.limits.maxTokens) return "token_limit";
    if (this.requestsUsed >= this.limits.maxRequests) return "request_limit";
    if (this.dollarsUsed >= this.limits.maxDollars) return "dollar_limit";
    if (Date.now() - this.startedAt >= this.limits.wallClockMs) return "wall_clock_limit";
    return null;
  }

  shouldCompact(): boolean {
    return this.tokensUsed >= Math.floor(this.limits.maxTokens * 0.75);
  }

  snapshot(): BudgetSnapshot {
    return {
      turnsUsed: this.turnsUsed,
      tokensUsed: this.tokensUsed,
      requestsUsed: this.requestsUsed,
      dollarsUsed: this.dollarsUsed,
      maxTurns: this.limits.maxTurns,
      maxTokens: this.limits.maxTokens,
      maxRequests: this.limits.maxRequests,
      maxDollars: this.limits.maxDollars,
      wallClockMs: this.limits.wallClockMs,
    };
  }
}
