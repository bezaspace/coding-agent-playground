import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { HookBus, installDefaultHooks } from "../hooks";
import { RunStore } from "../run-store";
import { DaytonaSandbox } from "../sandbox/daytona";
import { LocalSandbox } from "../sandbox/local";
import type { SandboxBackend } from "../sandbox/interface";
import { ToolDispatcher, TOOL_DESCRIPTIONS } from "../tools/dispatcher";
import type { ToolCall, ToolName } from "../types";

interface JsonRpcRequest {
  id?: string | number;
  method?: string;
  params?: Record<string, unknown>;
}

export async function serveMcp(options: { port: number; repo: string; sandbox: "daytona" | "local" }): Promise<void> {
  const runId = `mcp-${randomUUID()}`;
  const store = new RunStore(runId);
  const hooks = new HookBus();
  installDefaultHooks(hooks, store);
  const sandbox: SandboxBackend = options.sandbox === "local" ? new LocalSandbox() : new DaytonaSandbox();
  await sandbox.start(options.repo);
  const dispatcher = new ToolDispatcher(sandbox, hooks);

  const server = createServer(async (req, res) => {
    if (req.method !== "POST" || req.url !== "/mcp") {
      send(res, 404, { error: "POST /mcp required" });
      return;
    }

    try {
      const body = (await readJson(req)) as JsonRpcRequest;
      const response = await handleMcp(body, dispatcher);
      send(res, 200, response, {
        "Mcp-Protocol-Version": "2025-06-18",
        "Mcp-Session-Id": runId,
      });
    } catch (error) {
      send(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  });

  process.once("SIGINT", () => {
    void sandbox.cleanup().finally(() => process.exit(130));
  });
  server.listen(options.port, () => {
    console.log(`MCP StreamableHTTP endpoint listening on http://localhost:${options.port}/mcp`);
  });
}

async function handleMcp(request: JsonRpcRequest, dispatcher: ToolDispatcher): Promise<Record<string, unknown>> {
  const id = request.id ?? null;
  switch (request.method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2025-06-18",
          serverInfo: { name: "free-terminal-coding-agent", version: "0.1.0" },
          capabilities: { tools: {} },
        },
      };
    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: Object.entries(TOOL_DESCRIPTIONS).map(([name, description]) => ({
            name,
            description,
            inputSchema: toolSchema(name as ToolName),
          })),
        },
      };
    case "tools/call": {
      const name = String(request.params?.name ?? "");
      const args = (request.params?.arguments ?? {}) as Record<string, unknown>;
      const result = await dispatcher.dispatch({ tool: name as ToolName, args } satisfies ToolCall);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: !result.ok,
        },
      };
    }
    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `unknown method ${request.method}` } };
  }
}

function toolSchema(name: ToolName): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  if (name === "read_file") Object.assign(properties, { path: { type: "string" }, startLine: { type: "number" }, endLine: { type: "number" } });
  if (name === "edit_file") Object.assign(properties, { path: { type: "string" }, oldText: { type: "string" }, newText: { type: "string" } });
  if (name === "ripgrep") Object.assign(properties, { pattern: { type: "string" }, glob: { type: "string" } });
  if (name === "tree_sitter_symbols") Object.assign(properties, { path: { type: "string" } });
  if (name === "run_shell") Object.assign(properties, { command: { type: "string" }, timeoutSec: { type: "number" }, allowNetwork: { type: "boolean" } });
  if (name === "git") Object.assign(properties, { action: { type: "string" }, name: { type: "string" }, message: { type: "string" } });
  return { type: "object", properties, additionalProperties: true };
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let raw = "";
  for await (const chunk of req) raw += chunk.toString();
  return raw ? JSON.parse(raw) : {};
}

function send(res: ServerResponse, status: number, body: unknown, extraHeaders: Record<string, string> = {}): void {
  res.writeHead(status, {
    "Content-Type": "application/json",
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}
