export type ProviderMode = "mock" | "openai_compatible" | "deepseek";

export interface ModelCapabilities {
  generateText: boolean;
  generateStructured: boolean;
  streaming: boolean;
}

export interface ProviderUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  latency_ms?: number;
}

export interface GenerateTextInput {
  system: string;
  prompt: string;
}

export interface GenerateTextResult {
  text: string;
  mode: ProviderMode;
  model: string;
  disclaimer?: string;
  usage?: ProviderUsage;
  latency_ms?: number;
}

export interface GenerateStructuredResult<T> {
  data: T;
  mode: ProviderMode;
  model: string;
  disclaimer?: string;
  usage?: ProviderUsage;
  latency_ms?: number;
}

export interface ModelProvider {
  readonly mode: ProviderMode;
  readonly label: string;
  generateText(input: GenerateTextInput): Promise<GenerateTextResult>;
  generateStructured<T>(input: GenerateTextInput & { schemaHint: string }): Promise<GenerateStructuredResult<T>>;
  getCapabilities(): ModelCapabilities;
}
