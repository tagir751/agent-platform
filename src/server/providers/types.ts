export interface ModelCapabilities {
  generateText: boolean;
  generateStructured: boolean;
  streaming: boolean;
}

export interface GenerateTextInput {
  system: string;
  prompt: string;
}

export interface GenerateTextResult {
  text: string;
  mode: "mock" | "openai_compatible";
  model: string;
  disclaimer?: string;
}

export interface GenerateStructuredResult<T> {
  data: T;
  mode: "mock" | "openai_compatible";
  model: string;
  disclaimer?: string;
}

export interface ModelProvider {
  readonly mode: "mock" | "openai_compatible";
  readonly label: string;
  generateText(input: GenerateTextInput): Promise<GenerateTextResult>;
  generateStructured<T>(input: GenerateTextInput & { schemaHint: string }): Promise<GenerateStructuredResult<T>>;
  getCapabilities(): ModelCapabilities;
}
