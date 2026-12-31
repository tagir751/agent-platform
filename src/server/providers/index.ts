import { MockProvider } from "./mock";
import { OpenAICompatibleProvider } from "./openai-compatible";
import type { ModelProvider } from "./types";

export function getModelProvider(): ModelProvider {
  const requested = (process.env.TAGIR_PROVIDER || "mock").toLowerCase();
  if (requested === "openai_compatible") {
    try {
      return new OpenAICompatibleProvider();
    } catch {
      return new MockProvider();
    }
  }
  return new MockProvider();
}

export function providerStatus(): { mode: "mock" | "openai_compatible"; label: string; configured: boolean } {
  const requested = (process.env.TAGIR_PROVIDER || "mock").toLowerCase();
  const configured = Boolean(process.env.OPENAI_COMPATIBLE_BASE_URL && process.env.OPENAI_COMPATIBLE_API_KEY);
  if (requested === "openai_compatible" && configured) {
    return { mode: "openai_compatible", label: `OpenAI-compatible (${process.env.OPENAI_COMPATIBLE_MODEL || "model"})`, configured: true };
  }
  return { mode: "mock", label: "MockProvider (demo, not a real LLM)", configured: false };
}
