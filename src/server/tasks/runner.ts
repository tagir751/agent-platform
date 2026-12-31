import { randomUUID } from "node:crypto";
import { buildContext } from "../context/builder";
import { getKnowledgeRepository } from "../knowledge";
import { MockProvider } from "../providers/mock";
import { assertProviderReady, getModelProvider, providerStatus } from "../providers";
import { getRecipe } from "../recipes/loader";
import { STAGE0_CORE } from "../context/core";
import { validateOutput } from "../validation/validator";
import type { ContextPacket, TaskRun, TaskType } from "../types";
import { getTranscript } from "../transcripts/store";
import { persistTranscriptAnalysisFromRun } from "../transcripts/analysis";
import { getRun, saveRun } from "./store";

function now(): string {
  return new Date().toISOString();
}

function mergeUsage(
  first?: TaskRun["usage"],
  second?: TaskRun["usage"],
): TaskRun["usage"] {
  return {
    prompt_tokens: (first?.prompt_tokens ?? 0) + (second?.prompt_tokens ?? 0) || first?.prompt_tokens || second?.prompt_tokens,
    completion_tokens:
      (first?.completion_tokens ?? 0) + (second?.completion_tokens ?? 0) || first?.completion_tokens || second?.completion_tokens,
    total_tokens: (first?.total_tokens ?? 0) + (second?.total_tokens ?? 0) || first?.total_tokens || second?.total_tokens,
    latency_ms: (first?.latency_ms ?? 0) + (second?.latency_ms ?? 0) || first?.latency_ms || second?.latency_ms,
  };
}

export async function createTaskRun(input: {
  task: string;
  task_type?: string | null;
  recipe_id?: string | null;
  project_slug?: string | null;
  workstream_slug?: string | null;
  release_code?: string | null;
  preview_mode?: boolean;
  transcript_id?: string | null;
}): Promise<TaskRun> {
  const provider = providerStatus();
  const run: TaskRun = {
    id: randomUUID(),
    created_at: now(),
    updated_at: now(),
    task: input.task,
    task_type: (input.task_type as TaskType) || "research",
    recipe_id: input.recipe_id || "auto",
    project_slug: input.project_slug ?? null,
    workstream_slug: input.workstream_slug ?? null,
    release_code: input.release_code || "TAGIR-METHODOLOGY v0.8",
    preview_mode: Boolean(input.preview_mode),
    knowledge_mode: "snapshot",
    provider_mode: provider.mode,
    provider_label: provider.label,
    status: "queued",
    transcript_id: input.transcript_id ?? null,
    steps: [
      { id: "register", name: "Регистрация задачи", kind: "deterministic", status: "succeeded", started_at: now(), finished_at: now() },
      { id: "route", name: "Маршрутизация рецепта", kind: "deterministic", status: "pending" },
      { id: "context", name: "Сборка контекста", kind: "deterministic", status: "pending" },
      { id: "inspect", name: "Проверка контекста человеком", kind: "human_checkpoint", status: "pending" },
      { id: "generate", name: "Генерация", kind: "llm", status: "pending" },
      { id: "validate", name: "Детерминированная проверка", kind: "deterministic", status: "pending" },
    ],
  };
  await saveRun(run);

  try {
    run.steps[1].status = "running";
    const packet = await buildContext({
      task: input.task,
      task_type: input.task_type,
      recipe_id: input.recipe_id && input.recipe_id !== "auto" ? input.recipe_id : null,
      project_slug: input.project_slug,
      release_code: input.release_code,
      preview_mode: input.preview_mode,
    });
    run.task_type = packet.task_type;
    run.recipe_id = packet.recipe.recipe_id;
    run.release_code = packet.release.code;
    run.knowledge_mode = packet.knowledge_mode;
    run.context = packet;
    run.steps[1].status = "succeeded";
    run.steps[2].status = "succeeded";
    run.steps[3].status = "paused";
    run.status = "awaiting_context_confirmation";
    run.updated_at = now();
    const saved = await saveRun(run);
    await persistTranscriptAnalysisFromRun(saved);
    return saved;
  } catch (error) {
    run.status = "failed";
    run.error_summary = error instanceof Error ? error.message : String(error);
    run.steps[1].status = "failed";
    run.updated_at = now();
    const saved = await saveRun(run);
    await persistTranscriptAnalysisFromRun(saved);
    return saved;
  }
}

async function generationPrompt(run: TaskRun, packet: ContextPacket): Promise<string> {
  if (!run.transcript_id) {
    return `${packet.markdown}\n\nЗадача:\n${run.task}`;
  }
  const transcript = await getTranscript(run.transcript_id);
  if (!transcript) {
    throw new Error("Транскрипт запуска не найден");
  }
  return [
    packet.markdown,
    "",
    `Транскрипт: ${transcript.title}`,
    transcript.notes ? `Заметки оператора: ${transcript.notes}` : "",
    "",
    "Текст записи:",
    transcript.transcript_text,
    "",
    "Сделай структурированный анализ. Разделяй OBSERVED, HYPOTHESIS и UNKNOWN. Не выдумывай метрики.",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function confirmContextAndGenerate(runId: string, includedIds?: string[]): Promise<TaskRun> {
  const run = await getRun(runId);
  if (!run) throw new Error("Запуск не найден");
  if (run.status !== "awaiting_context_confirmation") {
    throw new Error("Запуск не ожидает подтверждения контекста");
  }
  run.status = "running";
  run.steps[3].status = "succeeded";
  run.steps[4].status = "running";
  run.updated_at = now();
  await saveRun(run);

  try {
    assertProviderReady();
    const packet = await buildContext({
      task: run.task,
      recipe_id: run.recipe_id,
      project_slug: run.project_slug,
      release_code: run.release_code,
      preview_mode: run.preview_mode,
      included_ids: includedIds,
    });
    run.context = packet;

    const provider = getModelProvider();
    if (provider instanceof MockProvider) {
      provider.bind(packet, run.task_type);
    }
    const generated = await provider.generateText({
      system: `${STAGE0_CORE}\nРаботай только по подтверждённому контексту. Не выдумывай метрики.`,
      prompt: await generationPrompt(run, packet),
    });
    run.output_markdown = generated.text;
    run.provider_mode = generated.mode;
    run.provider_label = provider.label;
    run.model_name = generated.model;
    run.usage = {
      prompt_tokens: generated.usage?.prompt_tokens,
      completion_tokens: generated.usage?.completion_tokens,
      total_tokens: generated.usage?.total_tokens,
      latency_ms: generated.latency_ms ?? generated.usage?.latency_ms,
    };
    if (generated.mode === "mock") {
      run.mock_disclaimer = generated.disclaimer;
    }
    const structured = await provider.generateStructured<Record<string, unknown>>({
      system: STAGE0_CORE,
      prompt: generated.text,
      schemaHint: "markdown, cited_artifact_ids, release, observations, hypotheses, unknowns",
    });
    run.output_structured = structured.data;
    run.usage = mergeUsage(run.usage, {
      prompt_tokens: structured.usage?.prompt_tokens,
      completion_tokens: structured.usage?.completion_tokens,
      total_tokens: structured.usage?.total_tokens,
      latency_ms: structured.latency_ms ?? structured.usage?.latency_ms,
    });
    run.steps[4].status = "succeeded";
    run.steps[5].status = "running";

    const repo = await getKnowledgeRepository();
    const recipe = getRecipe(run.recipe_id);
    if (!recipe) throw new Error("Рецепт запуска не найден");
    const artifacts = await repo.listArtifacts({ include_content: true });
    run.validation = validateOutput({ packet, recipe, output: generated.text, artifacts });
    run.provenance = {
      release: packet.release,
      recipe: packet.recipe,
      knowledge_mode: packet.knowledge_mode,
      provider_mode: generated.mode,
      provider_label: provider.label,
      model_name: generated.model,
      usage: run.usage,
      mock: generated.mode === "mock",
      transcript_id: run.transcript_id ?? null,
      artifacts: packet.items.map((item) => ({
        artifact_id: item.artifact_id,
        version_label: item.version_label,
        content_hash: item.content_hash,
        evidence_status: item.evidence_status,
        why_included: item.why_included,
      })),
    };
    run.steps[5].status = "succeeded";
    run.status = "succeeded";
    run.updated_at = now();
    const saved = await saveRun(run);
    await persistTranscriptAnalysisFromRun(saved);
    return saved;
  } catch (error) {
    run.status = "failed";
    run.error_summary = error instanceof Error ? error.message : String(error);
    run.steps[4].status = "failed";
    run.updated_at = now();
    const saved = await saveRun(run);
    await persistTranscriptAnalysisFromRun(saved);
    return saved;
  }
}

export async function rebuildContext(runId: string, includedIds?: string[]): Promise<ContextPacket> {
  const run = await getRun(runId);
  if (!run) throw new Error("Запуск не найден");
  const packet = await buildContext({
    task: run.task,
    recipe_id: run.recipe_id,
    project_slug: run.project_slug,
    release_code: run.release_code,
    preview_mode: run.preview_mode,
    included_ids: includedIds,
  });
  run.context = packet;
  run.updated_at = now();
  await saveRun(run);
  return packet;
}
