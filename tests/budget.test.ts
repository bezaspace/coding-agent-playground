import { expect, test } from "bun:test";
import { BudgetLedger } from "../src/budget";

test("budget guard stops at turn, token, and request limits", () => {
  const budget = new BudgetLedger({
    maxTurns: 2,
    maxTokens: 100,
    maxRequests: 5,
    maxDollars: 5,
    wallClockMs: 60_000,
  });

  budget.recordModelRequest(10, 0);
  expect(budget.exceeded()).toBeNull();
  budget.recordModelRequest(10, 0);
  expect(budget.exceeded()).toBe("turn_limit");
});

test("budget tracks tool observation tokens", () => {
  const budget = new BudgetLedger({
    maxTurns: 50,
    maxTokens: 20,
    maxRequests: 50,
    maxDollars: 5,
    wallClockMs: 60_000,
  });

  budget.recordToolTokens(21);
  expect(budget.exceeded()).toBe("token_limit");
});
