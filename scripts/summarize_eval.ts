import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const input = process.argv[2] ?? "artifacts/eval/results.jsonl";
const output = process.argv[3] ?? "docs/EVAL_REPORT.md";

interface ResultRow {
  id: string;
  category?: string;
  task: string;
  status: string;
  passed: boolean;
  durationMs: number;
  runDir: string;
  budget: {
    turnsUsed: number;
    tokensUsed: number;
    requestsUsed: number;
    dollarsUsed: number;
  };
  verifyOutput?: string;
}

const rows = (await readFile(input, "utf8"))
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line) as ResultRow);

const passed = rows.filter((row) => row.passed).length;
const total = rows.length;
const totalTurns = rows.reduce((sum, row) => sum + row.budget.turnsUsed, 0);
const totalTokens = rows.reduce((sum, row) => sum + row.budget.tokensUsed, 0);
const totalRequests = rows.reduce((sum, row) => sum + row.budget.requestsUsed, 0);
const totalDollars = rows.reduce((sum, row) => sum + row.budget.dollarsUsed, 0);

const table = rows
  .map((row) => {
    const status = row.passed ? "PASS" : "FAIL";
    return `| ${row.id} | ${row.category ?? ""} | ${status} | ${row.budget.turnsUsed} | ${row.budget.tokensUsed} | ${row.durationMs} |`;
  })
  .join("\n");

const report = `# Evaluation Report

This report summarizes the fixed local SWE-style holdout suite for the terminal-native coding agent. The suite is intentionally small and free to run: 30 deterministic repository-edit tasks with per-task verification commands.

## Summary

- Tasks: ${total}
- pass@1: ${passed}/${total} (${total ? Math.round((passed / total) * 100) : 0}%)
- Total turns: ${totalTurns}
- Total estimated tokens: ${totalTokens}
- Total model cost: $${totalDollars.toFixed(4)}
- Total model requests: ${totalRequests}
- Baseline: not yet run; a comparison against an existing open-source coding-agent baseline would be the next step.

## Results

| Task | Category | Result | Turns | Tokens | Duration ms |
|---|---|---:|---:|---:|---:|
${table}

## Notes

- Every task ran through the same plan-act-observe loop and wrote a trace bundle under the run directory recorded in \`artifacts/eval/results.jsonl\`.
- Verification applies each agent-generated \`final.patch\` to a fresh copy of the fixture and runs the task-specific command.
- This local suite is a compact holdout for exercising the agent loop and trace pipeline; it is not a public benchmark claim.
`;

await mkdir(join(output, ".."), { recursive: true });
await writeFile(output, report);
console.log(`Wrote ${output}`);
