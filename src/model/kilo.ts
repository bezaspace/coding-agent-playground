import { KILO_BASE_URL } from "../config";
import type { AgentStep, ToolCall } from "../types";
import { estimateJsonTokens, estimateTokens } from "../estimate";

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
}

export interface ModelStepResult {
  step: AgentStep;
  rawContent: string;
  tokens: number;
  dollars: number;
}

export class KiloClient {
  constructor(
    private readonly options: {
      model: string;
      apiKey?: string;
      baseUrl?: string;
    },
  ) {}

  async nextStep(messages: ChatMessage[]): Promise<ModelStepResult> {
    const response = await fetch(`${this.options.baseUrl ?? KILO_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.options.apiKey ? { Authorization: `Bearer ${this.options.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: this.options.model,
        messages,
        temperature: 0.2,
        max_tokens: 4096,
        stream: false,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Kilo request failed ${response.status}: ${body}`);
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string; tool_calls?: unknown[] } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    const message = json.choices?.[0]?.message;
    const rawContent = message?.content ?? "";
    const step = this.parseAgentStep(rawContent);
    const usageTokens = json.usage?.total_tokens ?? estimateJsonTokens(messages) + estimateTokens(rawContent);
    return {
      step,
      rawContent,
      tokens: usageTokens,
      dollars: this.options.model.endsWith(":free") ? 0 : 0,
    };
  }

  parseAgentStep(raw: string): AgentStep {
    const parsed = parseJsonObject(raw);
    if (!parsed || !Array.isArray(parsed.plan)) {
      throw new Error(`model did not return the required JSON step shape: ${raw.slice(0, 500)}`);
    }

    return {
      plan: parsed.plan.map((item: Record<string, unknown>, index: number) => ({
        id: Number(item.id ?? index + 1),
        title: String(item.title ?? item.description ?? `step ${index + 1}`),
        status: normalizeStatus(item.status),
        notes: item.notes === undefined ? undefined : String(item.notes),
      })),
      action: parsed.action ? normalizeToolCall(parsed.action as Record<string, unknown>) : null,
      final: parsed.final
        ? {
            summary: String((parsed.final as Record<string, unknown>).summary ?? ""),
            prTitle: optionalString((parsed.final as Record<string, unknown>).prTitle),
            prBody: optionalString((parsed.final as Record<string, unknown>).prBody),
          }
        : null,
    };
  }

  parseOpenAiToolCalls(message: { tool_calls?: unknown[] }): ToolCall[] {
    return (message.tool_calls ?? []).map((raw) => {
      const call = raw as { function?: { name?: string; arguments?: string } };
      return normalizeToolCall({
        tool: call.function?.name,
        args: call.function?.arguments ? JSON.parse(call.function.arguments) : {},
      });
    });
  }
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
    if (fenced) {
      try {
        return JSON.parse(fenced) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normalizeStatus(value: unknown): "pending" | "in_progress" | "done" | "failed" {
  if (value === "in_progress" || value === "done" || value === "failed") return value;
  return "pending";
}

function normalizeToolCall(raw: Record<string, unknown>): ToolCall {
  const tool = String(raw.tool ?? raw.name ?? "");
  if (!["read_file", "edit_file", "ripgrep", "tree_sitter_symbols", "run_shell", "git"].includes(tool)) {
    throw new Error(`unsupported tool call: ${tool}`);
  }
  const args = typeof raw.args === "object" && raw.args ? (raw.args as Record<string, unknown>) : {};
  return { tool: tool as ToolCall["tool"], args };
}

function optionalString(value: unknown): string | undefined {
  return value === undefined || value === null ? undefined : String(value);
}
