import React from "react";
import { Command } from "commander";
import { render, Box, Text } from "ink";
import { defaultRunConfig, DEFAULT_MODEL } from "./config";
import { runAgent } from "./agent/loop";
import { serveMcp } from "./mcp/server";
import { runEval } from "./eval/runner";

function RunSummary(props: { status: string; reason?: string; runDir: string; model: string }) {
  return (
    <Box flexDirection="column">
      <Text color={props.status === "complete" ? "green" : props.status === "failed" ? "red" : "yellow"}>
        status={props.status} model={props.model}
      </Text>
      {props.reason ? <Text>reason={props.reason}</Text> : null}
      <Text>artifacts={props.runDir}</Text>
    </Box>
  );
}

export async function main(argv = process.argv): Promise<void> {
  const program = new Command();
  program
    .name("agent")
    .description("Free terminal-native coding agent workbench")
    .version("0.1.0");

  program
    .command("run")
    .argument("<repo>", "target repository path or git URL")
    .argument("<task>", "natural-language coding task")
    .option("--dry-run-pr", "write PR body and patch without pushing", true)
    .option("--real-pr", "allow real PR flow when GITHUB_TOKEN is configured")
    .option("--sandbox <kind>", "daytona or local", "daytona")
    .action(async (repo: string, task: string, opts: { dryRunPr: boolean; realPr?: boolean; sandbox: "daytona" | "local" }) => {
      const config = defaultRunConfig({
        repo,
        task,
        dryRunPr: opts.realPr ? false : opts.dryRunPr,
        sandbox: opts.sandbox,
      });
      if (!config.dryRunPr && !process.env.GITHUB_TOKEN) {
        throw new Error("Real PR flow requires GITHUB_TOKEN; rerun with --dry-run-pr.");
      }
      const result = await runAgent(config);
      render(<RunSummary status={result.state.status} reason={result.state.stopReason} runDir={result.runDir} model={config.model} />);
    });

  program
    .command("mcp")
    .argument("<action>", "serve")
    .option("--port <port>", "HTTP port", "3333")
    .option("--repo <repo>", "repo path or git URL", ".")
    .option("--sandbox <kind>", "daytona or local", "local")
    .action(async (action: string, opts: { port: string; repo: string; sandbox: "daytona" | "local" }) => {
      if (action !== "serve") throw new Error("Only `agent mcp serve` is supported.");
      await serveMcp({ port: Number(opts.port), repo: opts.repo, sandbox: opts.sandbox });
    });

  program
    .command("eval")
    .requiredOption("--suite <path>", "JSONL suite with {repo, task}")
    .option("--sandbox <kind>", "daytona or local", "daytona")
    .option("--out-dir <path>", "output directory", ".agent/eval")
    .action(async (opts: { suite: string; sandbox: "daytona" | "local"; outDir: string }) => {
      await runEval({ suite: opts.suite, sandbox: opts.sandbox, outDir: opts.outDir });
    });

  program
    .command("doctor")
    .description("Check local configuration")
    .action(() => {
      console.log(`model=${process.env.AGENT_MODEL || DEFAULT_MODEL}`);
      console.log(`KILO_API_KEY=${process.env.KILO_API_KEY ? "present" : "missing (anonymous free-model requests may work but are rate-limited)"}`);
      console.log(`DAYTONA_API_KEY=${process.env.DAYTONA_API_KEY ? "present" : "missing"}`);
      console.log(`GITHUB_TOKEN=${process.env.GITHUB_TOKEN ? "present" : "missing (dry-run PR only)"}`);
    });

  await program.parseAsync(argv);
}
