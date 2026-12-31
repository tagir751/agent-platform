import { randomUUID } from "node:crypto";
import { buildContext } from "../context/builder";
import { getKnowledgeRepository } from "../knowledge";
import { MockProvider } from "../providers/mock";
import { getModelProvider, providerStatus } from "../providers";
import { getRecipe } from "../recipes/loader";
import { STAGE0_CORE } from "../context/core";
import { validateOutput } from "../validation/validator";
import type { ContextPacket, TaskRun, TaskType } from "../types";
import { getRun, saveRun } from "./store";

function now(): string {
  return new Date().toISOString();
}

export async function createTaskRun(input: {
  task: string;
  task_type?: string | null;
  recipe_id?: string | null;
  project_slug?: string | null;
  release_code?: string | null;
  preview_mode?: boolean;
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
    release_code: input.release_code || "TAGIR-METHODOLOGY v0.8",
    preview_mode: Boolean(input.preview_mode),
    knowledge_mode: "snapshot",
    provider_mode: provider.mode,
    provider_label: provider.label,
    status: "queued",
    steps: [
      { id: "register", name: "Регистрация задачи", kind: "deterministic", status: "succeeded", started_at: now(), finished_at: now() },
      { id: "route", name: "Маршрутизация рецепта", kind: "deterministic", status: "pending" },
      { id: "context", name: "Сборка контекста", kind: "deterministic", status: "pending" },
      { id: "inspect", name: "Проверка контекста человеком", kind: "human_checkpoint", status: "pending" },
      { id: "generate", name: "Генерация", kind: "llm", status: "pending" },
      { id: "validate", name: "Детерминированная проверка", kind: "deterministic", status: "pending" },
    ],
  };
  saveRun(run);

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
    return saveRun(run);
  } catch (error) {
    run.status = "failed";
    run.error_summary = error instanceof Error ? error.message : String(error);
    run.steps[1].status = "failed";
    run.updated_at = now();
    return saveRun(run);
  }
}

export async function confirmContextAndGenerate(runId: string, includedIds?: string[]): Promise<TaskRun> {
  const run = getRun(runId);
  if (!run) throw new Error("Запуск не найден");
  if (run.status !== "awaiting_context_confirmation") {
    throw new Error("Запуск не ожидает подтверждения контекста");
  }
  run.status = "running";
  run.steps[3].status = "succeeded";
  run.steps[4].status = "running";
  run.updated_at = now();
  saveRun(run);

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
    prompt: `${packet.markdown}\n\nЗадача:\n${run.task}`,
  });
  run.output_markdown = generated.text;
  run.provider_mode = generated.mode;
  run.provider_label = provider.label;
  if (generated.mode === "mock") {
    run.mock_disclaimer = generated.disclaimer;
  }
  const structured = await provider.generateStructured<Record<string, unknown>>({
    system: STAGE0_CORE,
    prompt: generated.text,
    schemaHint: "markdown, cited_artifact_ids, release",
  });
  run.output_structured = structured.data;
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
    mock: generated.mode === "mock",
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
  return saveRun(run);
}

export async function rebuildContext(runId: string, includedIds?: string[]): Promise<ContextPacket> {
  const run = getRun(runId);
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
  saveRun(run);
  return packet;
}
