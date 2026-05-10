import { mkdir, readFile, writeFile, appendFile } from "node:fs/promises";
import { join } from "node:path";
import type { RunState } from "./types";

export class RunStore {
  readonly runDir: string;

  constructor(readonly runId: string, root = ".agent/runs") {
    this.runDir = join(process.cwd(), root, runId);
  }

  async init(): Promise<void> {
    await mkdir(this.runDir, { recursive: true });
  }

  async writeState(state: RunState): Promise<void> {
    await this.init();
    await writeFile(join(this.runDir, "state.json"), `${JSON.stringify(state, null, 2)}\n`);
  }

  async readState(): Promise<RunState> {
    return JSON.parse(await readFile(join(this.runDir, "state.json"), "utf8")) as RunState;
  }

  async appendTrace(event: object): Promise<void> {
    await this.init();
    await appendFile(join(this.runDir, "trace.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), ...event })}\n`);
  }

  async appendToolCall(event: object): Promise<void> {
    await this.init();
    await appendFile(join(this.runDir, "tool-calls.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), ...event })}\n`);
  }

  async writeArtifact(name: string, content: string | Uint8Array): Promise<void> {
    await this.init();
    await writeFile(join(this.runDir, name), content);
  }
}
