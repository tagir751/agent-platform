import type {
  GenerateStructuredResult,
  GenerateTextInput,
  GenerateTextResult,
  ModelCapabilities,
  ModelProvider,
} from "./types";

export class OpenAICompatibleProvider implements ModelProvider {
  readonly mode = "openai_compatible" as const;
  readonly label: string;
  private baseUrl: string;
  private apiKey: string;
  private model: string;

  constructor() {
    this.baseUrl = (process.env.OPENAI_COMPATIBLE_BASE_URL || "").replace(/\/$/, "");
    this.apiKey = process.env.OPENAI_COMPATIBLE_API_KEY || "";
    this.model = process.env.OPENAI_COMPATIBLE_MODEL || "gpt-4o-mini";
    this.label = `OpenAI-compatible (${this.model})`;
    if (!this.baseUrl || !this.apiKey) {
      throw new Error("OPENAI_COMPATIBLE_BASE_URL and OPENAI_COMPATIBLE_API_KEY must be set on the server");
    }
  }

  getCapabilities(): ModelCapabilities {
    return { generateText: true, generateStructured: true, streaming: false };
  }

  async generateText(input: GenerateTextInput): Promise<GenerateTextResult> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: input.prompt },
        ],
      }),
    });
    if (!response.ok) {
      throw new Error(`Provider HTTP ${response.status}`);
    }
    const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return {
      text: json.choices?.[0]?.message?.content || "",
      mode: "openai_compatible",
      model: this.model,
    };
  }

  async generateStructured<T>(input: GenerateTextInput & { schemaHint: string }): Promise<GenerateStructuredResult<T>> {
    const result = await this.generateText({
      system: `${input.system}\nВерни JSON по схеме: ${input.schemaHint}`,
      prompt: input.prompt,
    });
    return {
      data: JSON.parse(result.text) as T,
      mode: "openai_compatible",
      model: this.model,
    };
  }
}
