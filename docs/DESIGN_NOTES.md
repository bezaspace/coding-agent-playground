# Design Notes

## Project

Terminal-native coding agent with sandboxed tools, lifecycle hooks, trace logging, and patch-based evaluation.

## Motivation

Most coding-agent demos focus on the model. I wanted to poke at the less glamorous parts: bounded tool output, sandbox isolation, lifecycle hooks, budget stops, and whether a generated patch can be verified without trusting the agent's final message.

## Highlights

- TypeScript/Bun agent harness.
- Kilo Gateway model client using an OpenAI-compatible API.
- Daytona-backed sandbox execution.
- Guardrail hooks for destructive commands and network access.
- Per-run traces, tool-call logs, final patches, and dry-run PR bodies.
- 30 local SWE-style tasks with 30/30 verified pass@1.

## Links To Inspect

- Architecture and write-up: [`PROJECT_REPORT.md`](PROJECT_REPORT.md)
- Eval report: [`EVAL_REPORT.md`](EVAL_REPORT.md)
- Raw eval results: [`../artifacts/eval/results.jsonl`](../artifacts/eval/results.jsonl)
- Trace bundles: [`../artifacts/traces`](../artifacts/traces)

## Caveat

This is a local holdout evaluation. A more serious comparison would run this harness and an existing open-source coding-agent baseline on the same external task set.
