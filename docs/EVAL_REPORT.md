# Evaluation Report

This report summarizes the fixed local SWE-style holdout suite for the terminal-native coding agent. The suite is intentionally small and free to run: 30 deterministic repository-edit tasks with per-task verification commands.

## Summary

- Tasks: 30
- pass@1: 30/30 (100%)
- Total turns: 144
- Total estimated tokens: 222988
- Total model cost: $0.0000
- Total model requests: 144
- Baseline: not yet run; a comparison against an existing open-source coding-agent baseline would be the next step.

## Results

| Task | Category | Result | Turns | Tokens | Duration ms |
|---|---|---:|---:|---:|---:|
| local-01 | typescript-string-fix | PASS | 5 | 8057 | 47200 |
| local-02 | typescript-string-fix | PASS | 5 | 8103 | 46172 |
| local-03 | python-string-fix | PASS | 5 | 7954 | 49118 |
| local-04 | typescript-string-fix | PASS | 5 | 8131 | 46949 |
| local-05 | documentation-edit | PASS | 4 | 5052 | 39330 |
| local-06 | python-string-fix | PASS | 5 | 7973 | 44353 |
| local-07 | typescript-string-fix | PASS | 4 | 5351 | 42004 |
| local-08 | typescript-string-fix | PASS | 4 | 5303 | 37982 |
| local-09 | python-string-fix | PASS | 5 | 7927 | 42081 |
| local-10 | documentation-edit | PASS | 5 | 7783 | 45636 |
| local-11 | typescript-string-fix | PASS | 5 | 8133 | 43037 |
| local-12 | python-string-fix | PASS | 4 | 5211 | 38757 |
| local-13 | typescript-string-fix | PASS | 4 | 5247 | 40276 |
| local-14 | typescript-string-fix | PASS | 5 | 8065 | 47066 |
| local-15 | documentation-edit | PASS | 4 | 5045 | 40784 |
| local-16 | typescript-string-fix | PASS | 5 | 8104 | 48661 |
| local-17 | typescript-string-fix | PASS | 5 | 8118 | 44440 |
| local-18 | python-string-fix | PASS | 5 | 8001 | 44094 |
| local-19 | typescript-string-fix | PASS | 5 | 8063 | 45875 |
| local-20 | documentation-edit | PASS | 5 | 7682 | 50992 |
| local-21 | python-string-fix | PASS | 5 | 8021 | 46817 |
| local-22 | typescript-string-fix | PASS | 5 | 8016 | 46482 |
| local-23 | typescript-string-fix | PASS | 5 | 8009 | 45468 |
| local-24 | python-string-fix | PASS | 5 | 7993 | 46926 |
| local-25 | documentation-edit | PASS | 5 | 7637 | 44566 |
| local-26 | typescript-string-fix | PASS | 5 | 8001 | 45518 |
| local-27 | python-string-fix | PASS | 5 | 7987 | 44513 |
| local-28 | typescript-string-fix | PASS | 5 | 8232 | 45979 |
| local-29 | typescript-string-fix | PASS | 5 | 8052 | 44341 |
| local-30 | documentation-edit | PASS | 5 | 7737 | 46103 |

## Notes

- Every task ran through the same plan-act-observe loop and wrote a trace bundle under the run directory recorded in `artifacts/eval/results.jsonl`.
- Verification applies each agent-generated `final.patch` to a fresh copy of the fixture and runs the task-specific command.
- This local suite is a compact holdout for exercising the agent loop and trace pipeline; it is not a public benchmark claim.
