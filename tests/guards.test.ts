import { expect, test } from "bun:test";
import { destructiveCommandGuard, networkGuard } from "../src/hooks";
import { assertSafeRelativePath } from "../src/tools/guards";

test("path guard rejects escapes", () => {
  expect(assertSafeRelativePath("src/index.ts")).toBe("src/index.ts");
  expect(() => assertSafeRelativePath("../secret")).toThrow("escapes");
  expect(() => assertSafeRelativePath("/etc/passwd")).toThrow("relative");
});

test("destructive command hook blocks rm -rf", () => {
  const payload = destructiveCommandGuard({
    tool: "run_shell",
    args: { command: "rm -rf /" },
  });
  expect(payload.blocked).toBe(true);
});

test("network hook blocks curl unless explicitly allowed", () => {
  expect(
    networkGuard({
      tool: "run_shell",
      args: { command: "curl https://example.com" },
    }).blocked,
  ).toBe(true);

  expect(
    networkGuard({
      tool: "run_shell",
      args: { command: "curl https://example.com", allowNetwork: true },
    }).blocked,
  ).toBeUndefined();
});
