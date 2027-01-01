import { ProviderConfigError, redactSecrets } from "../db/errors";
import type { ProviderUsage } from "./types";

export interface ChatCompletionResult {
  text: string;
  model: string;
  usage?: ProviderUsage;
  latency_ms: number;
}

function completionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/$/, "");
  if (trimmed.endsWith("/chat/completions")) return trimmed;
  return `${trimmed}/chat/completions`;
}

function readUsage(raw: unknown): ProviderUsage | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const usage = raw as Record<string, unknown>;
  const prompt = typeof usage.prompt_tokens === "number" ? usage.prompt_tokens : undefined;
  const completion = typeof usage.completion_tokens === "number" ? usage.completion_tokens : undefined;
  const total = typeof usage.total_tokens === "number" ? usage.total_tokens : undefined;
  if (prompt === undefined && completion === undefined && total === undefined) return undefined;
  return { prompt_tokens: prompt, completion_tokens: completion, total_tokens: total };
}

export function extractJsonObject(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] || trimmed).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start >= 0 && end > start) return candidate.slice(start, end + 1);
  return candidate;
}

export async function callChatCompletions(options: {
  baseUrl: string;
  apiKey: string;
  model: string;
  system: string;
  prompt: string;
  providerName: string;
  timeoutMs?: number;
  jsonMode?: boolean;
}): Promise<ChatCompletionResult> {
  if (!options.baseUrl) {
    throw new ProviderConfigError(`${options.providerName}: не задан базовый URL API.`);
  }
  if (!options.apiKey) {
    throw new ProviderConfigError(`${options.providerName}: не задан серверный API-ключ.`);
  }

  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 60000);
  let response: Response;
  try {
    response = await fetch(completionsUrl(options.baseUrl), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${options.apiKey}`,
      },
      body: JSON.stringify({
        model: options.model,
        messages: [
          { role: "system", content: options.system },
          { role: "user", content: options.prompt },
        ],
        ...(options.jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/abort/i.test(message)) {
      throw new Error(`${options.providerName}: истекло время ожидания ответа модели.`);
    }
    throw new Error(`${options.providerName}: сеть недоступна (${redactSecrets(message)}).`);
  } finally {
    clearTimeout(timeout);
  }

  const latency_ms = Date.now() - started;
  const rawText = await response.text();
  if (!response.ok) {
    let detail = rawText.slice(0, 400);
    try {
      const parsed = JSON.parse(rawText) as { error?: { message?: string } | string };
      if (typeof parsed.error === "string") detail = parsed.error;
      else if (parsed.error?.message) detail = parsed.error.message;
    } catch {
      // keep truncated body
    }
    const safe = redactSecrets(detail);
    if (response.status === 401 || response.status === 403) {
      throw new Error(`${options.providerName}: ключ отклонён (HTTP ${response.status}). Проверьте серверный API-ключ.`);
    }
    if (response.status === 429) {
      throw new Error(`${options.providerName}: превышен лимит запросов (HTTP 429). Повторите позже.`);
    }
    throw new Error(`${options.providerName}: HTTP ${response.status}. ${safe}`);
  }

  let json: {
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
    usage?: unknown;
  };
  try {
    json = JSON.parse(rawText) as typeof json;
  } catch {
    throw new Error(`${options.providerName}: ответ не является JSON.`);
  }

  return {
    text: json.choices?.[0]?.message?.content || "",
    model: json.model || options.model,
    usage: readUsage(json.usage),
    latency_ms,
  };
}
