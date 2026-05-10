import { expect, test } from "bun:test";
import { mkdtemp, writeFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { HookBus, installDefaultHooks } from "../src/hooks";
import { RunStore } from "../src/run-store";
import { LocalSandbox } from "../src/sandbox/local";
import { ToolDispatcher } from "../src/tools/dispatcher";

test("dispatcher reads, edits, and blocks dangerous shell commands", async () => {
  const fixture = await mkdtemp(join(tmpdir(), "agent-fixture-"));
  await writeFile(join(fixture, "README.md"), "hello old world\n");
  await mkdir(join(fixture, "src"));
  await writeFile(join(fixture, "src", "app.ts"), "export function run() { return 'ok' }\n");

  const sandbox = new LocalSandbox();
  const store = new RunStore(`test-${Date.now().toString(36)}`);
  const hooks = new HookBus();
  installDefaultHooks(hooks, store);
  await sandbox.start(fixture);
  const dispatcher = new ToolDispatcher(sandbox, hooks, 64);

  try {
    const read = await dispatcher.dispatch({ tool: "read_file", args: { path: "README.md" } });
    expect(read.ok).toBe(true);
    expect(read.stdout).toContain("hello old world");

    const edit = await dispatcher.dispatch({
      tool: "edit_file",
      args: { path: "README.md", oldText: "old", newText: "new" },
    });
    expect(edit.ok).toBe(true);

    const rg = await dispatcher.dispatch({ tool: "ripgrep", args: { pattern: "new" } });
    expect(rg.stdout).toContain("new");

    const blocked = await dispatcher.dispatch({ tool: "run_shell", args: { command: "rm -rf ." } });
    expect(blocked.ok).toBe(false);
    expect(blocked.stderr).toContain("blocked");
  } finally {
    await sandbox.cleanup();
    await rm(fixture, { recursive: true, force: true });
  }
});
