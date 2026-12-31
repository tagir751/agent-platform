import type { ContextPacket, TaskType } from "../types";
import type {
  GenerateStructuredResult,
  GenerateTextInput,
  GenerateTextResult,
  ModelCapabilities,
  ModelProvider,
} from "./types";

const DISCLAIMER =
  "MOCK PROVIDER: это демонстрационный шаблон, а не ответ реальной языковой модели. Нельзя выдавать этот текст за генерацию LLM.";

function mockBody(taskType: TaskType, packet?: ContextPacket): string {
  const release = packet?.release.code ?? "TAGIR-METHODOLOGY v0.8";
  const ids = (packet?.items || []).map((item) => `- ${item.artifact_id} | ${item.level} | ${item.evidence_status} | ${item.title}`).join("\n");
  if (taskType === "meeting_analysis" || taskType === "transcript_analysis") {
    return [
      DISCLAIMER,
      "",
      `Редакция: ${release}`,
      "",
      "## Наблюдение (OBSERVED)",
      "Во входном фрагменте зафиксированы только произнесённые ожидания. Это наблюдение речи, не диагноз организации.",
      "",
      "## Интерпретация (HYPOTHESIS)",
      "Возможна ориентация на внешний сигнал современности. Это гипотеза, не факт.",
      "",
      "## Альтернативные объяснения",
      "1. Давление отчётности и запрос на понятный сигнал для родителей.",
      "2. Реальная перегрузка педагогов рутиной.",
      "",
      "## Противоречия",
      "Обещание роста оценок на 30% за 2 месяца не имеет подтверждения в реестре свидетельств (UNKNOWN).",
      "",
      "## UNKNOWN",
      "Неизвестны текущие процессы отчётности и позиция педагогов.",
      "",
      "## Прочитанные артефакты",
      ids || "- нет",
    ].join("\n");
  }
  if (taskType === "research") {
    return [
      DISCLAIMER,
      "",
      `Редакция: ${release}`,
      "",
      "## Вопрос исследования",
      "Сводка строится только по извлечённым документам.",
      "",
      "## Что известно",
      "Использованы документы редакции с сохранением доказательных статусов.",
      "",
      "## Противоречия и UNKNOWN",
      "Если измерение эффекта отсутствует, статус остаётся UNKNOWN. Результаты пилота не выдумываются.",
      "",
      "## Прочитанные артефакты",
      ids || "- нет",
    ].join("\n");
  }
  if (taskType === "document_synthesis") {
    return [
      DISCLAIMER,
      "",
      `Редакция: ${release}`,
      "",
      "## Синтез",
      "Сводка разделяет L1, L2 и L3 и не смешивает гипотезы с фактами.",
      "",
      "## Пробелы",
      "Если полного текста нет в локальном снимке, это явно указано как ограничение снимка, а не как содержание источника.",
      "",
      "## Прочитанные артефакты",
      ids || "- нет",
    ].join("\n");
  }
  return [
    DISCLAIMER,
    "",
    `Редакция: ${release}`,
    "",
    "## Предложение",
    "Опора на ядро X, методики L2 и кейсы L3 без обещания недоказанных метрик пилота.",
    "",
    "## Границы роли ИИ",
    "ИИ не заменяет мышление педагога и ученика и не вводит тотальный KPI-контроль.",
    "",
    "## Доказательность",
    "Гипотезы Интеллект-тренера остаются HYPOTHESIS. Эффект методики на учеников — UNKNOWN, пока нет измерений.",
    "",
    "## Прочитанные артефакты",
    ids || "- нет",
  ].join("\n");
}

export class MockProvider implements ModelProvider {
  readonly mode = "mock" as const;
  readonly label = "MockProvider (demo, not a real LLM)";
  private packet?: ContextPacket;
  private taskType: TaskType = "edu_proposal";

  bind(packet: ContextPacket, taskType: TaskType): void {
    this.packet = packet;
    this.taskType = taskType;
  }

  getCapabilities(): ModelCapabilities {
    return { generateText: true, generateStructured: true, streaming: false };
  }

  async generateText(_input: GenerateTextInput): Promise<GenerateTextResult> {
    return {
      text: mockBody(this.taskType, this.packet),
      mode: "mock",
      model: "mock-template",
      disclaimer: DISCLAIMER,
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, latency_ms: 0 },
      latency_ms: 0,
    };
  }

  async generateStructured<T>(_input: GenerateTextInput & { schemaHint: string }): Promise<GenerateStructuredResult<T>> {
    const text = mockBody(this.taskType, this.packet);
    return {
      data: {
        mode: "mock",
        disclaimer: DISCLAIMER,
        markdown: text,
        release: this.packet?.release.code,
        cited_artifact_ids: this.packet?.items.map((item) => item.artifact_id) ?? [],
      } as T,
      mode: "mock",
      model: "mock-template",
      disclaimer: DISCLAIMER,
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, latency_ms: 0 },
      latency_ms: 0,
    };
  }
}

export const MOCK_DISCLAIMER = DISCLAIMER;
