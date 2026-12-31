import { ProviderConfigError } from "../db/errors";
import { DeepSeekProvider, deepseekConfig } from "./deepseek";
import { MockProvider } from "./mock";
import { OpenAICompatibleProvider } from "./openai-compatible";
import type { ModelProvider, ProviderMode } from "./types";

export function resolveProviderMode(): ProviderMode {
  const requested = (process.env.TAGIR_PROVIDER || "mock").toLowerCase();
  if (requested === "deepseek") return "deepseek";
  if (requested === "openai_compatible") return "openai_compatible";
  if (requested === "auto") {
    if (deepseekConfig().configured) return "deepseek";
    if (process.env.OPENAI_COMPATIBLE_BASE_URL && process.env.OPENAI_COMPATIBLE_API_KEY) return "openai_compatible";
    return "mock";
  }
  return "mock";
}

export function getModelProvider(): ModelProvider {
  const mode = resolveProviderMode();
  if (mode === "deepseek") return new DeepSeekProvider();
  if (mode === "openai_compatible") return new OpenAICompatibleProvider();
  return new MockProvider();
}

export function providerStatus(): { mode: ProviderMode; label: string; configured: boolean; error?: string } {
  const mode = resolveProviderMode();
  if (mode === "deepseek") {
    const config = deepseekConfig();
    if (!config.configured) {
      return {
        mode: "deepseek",
        label: "DeepSeek (ключ не задан)",
        configured: false,
        error: "Задайте серверный DEEPSEEK_API_KEY. Без ключа живая генерация недоступна.",
      };
    }
    return { mode: "deepseek", label: `DeepSeek (${config.model})`, configured: true };
  }
  if (mode === "openai_compatible") {
    const configured = Boolean(process.env.OPENAI_COMPATIBLE_BASE_URL && process.env.OPENAI_COMPATIBLE_API_KEY);
    if (!configured) {
      return {
        mode: "openai_compatible",
        label: "OpenAI-compatible (не настроен)",
        configured: false,
        error: "Задайте OPENAI_COMPATIBLE_BASE_URL и OPENAI_COMPATIBLE_API_KEY на сервере.",
      };
    }
    return {
      mode: "openai_compatible",
      label: `OpenAI-compatible (${process.env.OPENAI_COMPATIBLE_MODEL || "model"})`,
      configured: true,
    };
  }
  return { mode: "mock", label: "MockProvider (demo, not a real LLM)", configured: false };
}

export function assertProviderReady(): void {
  const status = providerStatus();
  if (status.mode !== "mock" && !status.configured) {
    throw new ProviderConfigError(status.error || "Провайдер модели не настроен.");
  }
}
