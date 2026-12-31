import { ProviderConfigError } from "../db/errors";
import { OpenAICompatibleProvider } from "./openai-compatible";

export const DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com";
export const DEFAULT_DEEPSEEK_MODEL = "deepseek-flash";

export function deepseekConfig(): { baseUrl: string; apiKey: string; model: string; configured: boolean } {
  const apiKey = process.env.DEEPSEEK_API_KEY || "";
  return {
    baseUrl: (process.env.DEEPSEEK_BASE_URL || DEFAULT_DEEPSEEK_BASE_URL).replace(/\/$/, ""),
    apiKey,
    model: process.env.DEEPSEEK_MODEL || DEFAULT_DEEPSEEK_MODEL,
    configured: Boolean(apiKey),
  };
}

export class DeepSeekProvider extends OpenAICompatibleProvider {
  constructor() {
    const config = deepseekConfig();
    if (!config.apiKey) {
      throw new ProviderConfigError(
        "DeepSeek не настроен: задайте серверный DEEPSEEK_API_KEY. Ключ нельзя класть в NEXT_PUBLIC_* и нельзя логировать.",
      );
    }
    super({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      mode: "deepseek",
      providerName: "DeepSeek",
      label: `DeepSeek (${config.model})`,
    });
  }
}
