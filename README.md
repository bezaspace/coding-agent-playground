# Free Terminal-Native Coding Agent Workbench

A weekend-style exploration of what it takes to build a small coding agent around the model rather than just call a model API: a Bun/TypeScript harness, a sandboxed tool loop, safety hooks, budget accounting, and traceable patch outputs.

## Result Snapshot

- 30/30 pass@1 on the included free local SWE-style holdout suite
- 144 agent turns across the suite
- 222,988 estimated tokens
- $0.0000 recorded model cost using `stepfun/step-3.5-flash:free`
- 30 exported trace bundles in `artifacts/traces`
- Full report: [`docs/EVAL_REPORT.md`](docs/EVAL_REPORT.md)
- Project write-up: [`docs/PROJECT_REPORT.md`](docs/PROJECT_REPORT.md)

> This is a small local holdout suite, not a public benchmark claim. The next natural step would be comparing the same harness against a known open-source coding-agent baseline.

Built to use free defaults:

- Kilo Gateway OpenAI-compatible endpoint
- `stepfun/step-3.5-flash:free`
- Daytona sandbox execution for real runs
- dry-run PR artifacts by default
- local JSONL traces under `.agent/runs/<run_id>/`

## Setup

```bash
bun install
python3 -m pip install --user -r requirements.txt
cp .env.example .env
```

Set `DAYTONA_API_KEY` for real sandbox runs. `KILO_API_KEY` is optional for free models, but preferred because anonymous free-model access is rate-limited.

## Commands

```bash
bun run agent doctor
bun run agent run /path/to/repo "Fix the failing test" --dry-run-pr
bun run agent mcp serve --port 3333 --repo /path/to/repo --sandbox local
bun run agent eval --suite ./suite.jsonl --sandbox local
```

Real runs default to Daytona:

```bash
bun run agent run /path/to/repo "Implement the issue" --dry-run-pr --sandbox daytona
```

Real PR creation is intentionally opt-in:

```bash
GITHUB_TOKEN=... bun run agent run https://github.com/owner/repo.git "Fix the issue" --real-pr --sandbox daytona
```

The agent refuses to open a PR from `main` or `master`. It creates an `agent/<run_id>` branch inside the sandbox, pushes that branch, then calls the GitHub Pulls API.

For offline development and tests, use `--sandbox local`. The local backend copies the repo into a temporary directory and still applies the same path and hook guards.

## Artifacts

Each run writes:

- `.agent/runs/<run_id>/state.json`
- `.agent/runs/<run_id>/trace.jsonl`
- `.agent/runs/<run_id>/tool-calls.jsonl`
- `.agent/runs/<run_id>/pr-dry-run.md`
- `.agent/runs/<run_id>/final.patch`

The committed eval artifacts include:

- `artifacts/eval/results.jsonl`
- `artifacts/traces/<task_id>/state.json`
- `artifacts/traces/<task_id>/trace.jsonl`
- `artifacts/traces/<task_id>/tool-calls.jsonl`
- `artifacts/traces/<task_id>/final.patch`
- `artifacts/traces/<task_id>/pr-dry-run.md`

## Safety Defaults

- shell and git commands pass through `PreToolUse`
- `rm -rf`, `sudo`, reboot/shutdown, fork-bomb patterns, and pushes to `main`/`master` are blocked
- `curl`, `wget`, `ssh`, `scp`, `rsync`, and similar network commands require `allowNetwork=true`
- file tools reject absolute paths and `..` traversal
- no real PR is opened unless `GITHUB_TOKEN` exists and `--real-pr` is used
