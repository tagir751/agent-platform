import { ProviderConfigError } from "../db/errors";
import { callChatCompletions, extractJsonObject } from "./http";
import type {
  GenerateStructuredResult,
  GenerateTextInput,
  GenerateTextResult,
  ModelCapabilities,
  ModelProvider,
  ProviderMode,
} from "./types";

export interface OpenAICompatibleOptions {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  mode?: ProviderMode;
  label?: string;
  providerName?: string;
}

export class OpenAICompatibleProvider implements ModelProvider {
  readonly mode: ProviderMode;
  readonly label: string;
  private baseUrl: string;
  private apiKey: string;
  private model: string;
  private providerName: string;

  constructor(options: OpenAICompatibleOptions = {}) {
    this.baseUrl = (options.baseUrl ?? process.env.OPENAI_COMPATIBLE_BASE_URL ?? "").replace(/\/$/, "");
    this.apiKey = options.apiKey ?? process.env.OPENAI_COMPATIBLE_API_KEY ?? "";
    this.model = options.model ?? process.env.OPENAI_COMPATIBLE_MODEL ?? "gpt-4o-mini";
    this.mode = options.mode ?? "openai_compatible";
    this.providerName = options.providerName ?? "OpenAI-compatible";
    this.label = options.label ?? `${this.providerName} (${this.model})`;
    if (!this.baseUrl || !this.apiKey) {
      throw new ProviderConfigError(
        `${this.providerName}: задайте серверные BASE_URL и API_KEY. Ключ нельзя класть в NEXT_PUBLIC_* и нельзя логировать.`,
      );
    }
  }

  getCapabilities(): ModelCapabilities {
    return { generateText: true, generateStructured: true, streaming: false };
  }

  async generateText(input: GenerateTextInput): Promise<GenerateTextResult> {
    const result = await callChatCompletions({
      baseUrl: this.baseUrl,
      apiKey: this.apiKey,
      model: this.model,
      system: input.system,
      prompt: input.prompt,
      providerName: this.providerName,
    });
    return {
      text: result.text,
      mode: this.mode,
      model: result.model,
      usage: result.usage,
      latency_ms: result.latency_ms,
    };
  }

  async generateStructured<T>(input: GenerateTextInput & { schemaHint: string }): Promise<GenerateStructuredResult<T>> {
    const result = await callChatCompletions({
      baseUrl: this.baseUrl,
      apiKey: this.apiKey,
      model: this.model,
      system: `${input.system}\nВерни JSON по схеме: ${input.schemaHint}`,
      prompt: input.prompt,
      providerName: this.providerName,
      jsonMode: true,
    });
    try {
      return {
        data: JSON.parse(extractJsonObject(result.text)) as T,
        mode: this.mode,
        model: result.model,
        usage: result.usage,
        latency_ms: result.latency_ms,
      };
    } catch {
      throw new Error(`${this.providerName}: модель вернула невалидный JSON. Результат не сохранён как успешный.`);
    }
  }
}
