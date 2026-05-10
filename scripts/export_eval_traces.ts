import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

const resultsPath = process.argv[2] ?? "artifacts/eval/results.jsonl";
const outDir = process.argv[3] ?? "artifacts/traces";

const rows = (await readFile(resultsPath, "utf8"))
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line) as { id: string; runDir: string });

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

for (const row of rows) {
  const target = join(outDir, row.id);
  await mkdir(target, { recursive: true });
  for (const name of ["state.json", "trace.jsonl", "tool-calls.jsonl", "final.patch", "pr-dry-run.md"]) {
    await copySanitized(join(row.runDir, name), join(target, name)).catch(() => undefined);
  }
}

await writeIndex(rows);
console.log(`Exported ${rows.length} trace bundles to ${outDir}`);

async function writeIndex(rows: Array<{ id: string; runDir: string }>): Promise<void> {
  const lines = [
    "# Trace Artifacts",
    "",
    "These are sanitized run artifacts exported from local `.agent/runs` directories after the 30-task Daytona/Kilo evaluation.",
    "",
    "| Task | Files |",
    "|---|---|",
    ...rows.map((row) => {
      const dir = `${outDir}/${row.id}`;
      return `| ${row.id} | [state](${basename(dir)}/state.json), [trace](${basename(dir)}/trace.jsonl), [tools](${basename(dir)}/tool-calls.jsonl), [patch](${basename(dir)}/final.patch), [PR draft](${basename(dir)}/pr-dry-run.md) |`;
    }),
    "",
  ];
  await writeFile(join(outDir, "README.md"), lines.join("\n"));
}

async function copySanitized(source: string, target: string): Promise<void> {
  const cwd = process.cwd();
  const text = await readFile(source, "utf8");
  const sanitized = text
    .replaceAll(cwd, ".")
    .replace(/Artifacts directory: \.\/?\.agent\/runs\/[a-f0-9-]+/g, "Artifacts directory: .agent/runs/<run_id>");
  await writeFile(target, sanitized);
}
