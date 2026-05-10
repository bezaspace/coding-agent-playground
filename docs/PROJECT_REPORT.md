# Terminal-Native Coding Agent Workbench

## What This Project Shows

This project implements the core shape of a modern coding agent: a CLI/TUI harness, a persistent plan state, tool dispatch, sandboxed execution, safety hooks, budget accounting, dry-run PR generation, and eval traces.

The point is not just “call an LLM.” The interesting engineering is around the loop: keeping tool output bounded, preventing destructive actions, recording every turn, and proving the final patch with a verifier.

## Architecture

```mermaid
flowchart TD
  CLI["Bun CLI / Ink summary"] --> Loop["Plan / Act / Observe loop"]
  Loop --> Model["Kilo Gateway<br/>stepfun/step-3.5-flash:free"]
  Loop --> Hooks["Hook bus<br/>PreToolUse, PostToolUse, Stop, PreCompact"]
  Hooks --> Tools["Tool dispatcher<br/>read, edit, rg, symbols, shell, git"]
  Tools --> Sandbox["Daytona sandbox"]
  Loop --> Store["Run store<br/>state, trace, tool calls, patch, PR draft"]
  Store --> Eval["Eval runner<br/>apply patch + verify command"]
```

## Implemented Features

- Bun + TypeScript command harness with `agent run`, `agent eval`, and `agent mcp serve`.
- Kilo Gateway model client using OpenAI-compatible chat completions.
- Daytona sandbox backend through the Python SDK.
- Six sandboxed tools: `read_file`, `edit_file`, `ripgrep`, `tree_sitter_symbols`, `run_shell`, and `git`.
- Eight hook events with default destructive-command, network, tracing, and accounting hooks.
- Budget controls for turns, tokens, requests, dollars, and wall-clock time.
- Dry-run PR artifacts by default, plus opt-in real PR mode.
- 30-task local eval suite with patch-based verification.

## Evaluation Result

The included free holdout suite contains 30 deterministic repository-edit tasks across JavaScript, Python, and documentation edits. Each task runs in a fresh Daytona sandbox, emits traces, writes a patch, applies that patch to a fresh copy, and runs a verifier command.

Current result:

- pass@1: 30/30
- total turns: 144
- total estimated tokens: 222,988
- total model cost: $0.0000
- model: `stepfun/step-3.5-flash:free`
- sandbox: Daytona

See [`EVAL_REPORT.md`](EVAL_REPORT.md) and [`../artifacts/eval/results.jsonl`](../artifacts/eval/results.jsonl).

## Safety Story

The agent is designed to avoid the common footguns in coding agents:

- Tool calls run in a sandbox, not directly on the host repo.
- File paths must be relative to the sandbox worktree.
- Dangerous shell patterns such as `rm -rf`, `sudo`, reboot/shutdown, and main-branch pushes are blocked.
- Network commands such as `curl`, `wget`, `ssh`, and `scp` require explicit allowlisting.
- Runs stop at configured turn, token, request, dollar, or wall-clock limits.

## Scope

This project does not claim public benchmark performance. The included evaluation is a compact local holdout designed to exercise the harness, sandbox, trace logging, patch generation, and verification flow. A useful next step would be comparing the same runner against an existing open-source coding-agent baseline on a shared task set.
