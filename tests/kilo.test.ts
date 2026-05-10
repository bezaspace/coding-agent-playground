import { expect, test } from "bun:test";
import { KiloClient } from "../src/model/kilo";

test("kilo client parses agent JSON step", () => {
  const client = new KiloClient({ model: "stepfun/step-3.5-flash:free" });
  const step = client.parseAgentStep(
    JSON.stringify({
      plan: [{ id: 1, title: "inspect", status: "in_progress" }],
      action: { tool: "ripgrep", args: { pattern: "TODO" } },
      final: null,
    }),
  );

  expect(step.plan[0]?.status).toBe("in_progress");
  expect(step.action?.tool).toBe("ripgrep");
});

test("kilo client parses OpenAI tool calls", () => {
  const client = new KiloClient({ model: "stepfun/step-3.5-flash:free" });
  const calls = client.parseOpenAiToolCalls({
    tool_calls: [
      {
        function: {
          name: "read_file",
          arguments: JSON.stringify({ path: "README.md" }),
        },
      },
    ],
  });

  expect(calls[0]).toEqual({ tool: "read_file", args: { path: "README.md" } });
});
