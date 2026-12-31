import { randomUUID } from "node:crypto";
import type { TaskRun, TranscriptAnalysisRecord } from "../types";
import { listAnalyses, saveAnalysis } from "./store";

export async function persistTranscriptAnalysisFromRun(run: TaskRun): Promise<TranscriptAnalysisRecord | null> {
  if (!run.transcript_id) return null;
  const existing = (await listAnalyses(run.transcript_id)).find((item) => item.agent_run_id === run.id);
  const now = new Date().toISOString();
  const record: TranscriptAnalysisRecord = {
    id: existing?.id || randomUUID(),
    transcript_id: run.transcript_id,
    agent_run_id: run.id,
    recipe_id: run.recipe_id,
    analysis_mode: run.task_type,
    status: run.status,
    output_markdown: run.output_markdown ?? null,
    output_structured: run.output_structured ?? {},
    context_payload: (run.context as unknown as Record<string, unknown>) ?? {},
    validation: (run.validation as unknown as Record<string, unknown>) ?? {},
    model_name: run.model_name ?? null,
    provider_mode: run.provider_mode,
    provider_label: run.provider_label,
    prompt_tokens: run.usage?.prompt_tokens ?? null,
    completion_tokens: run.usage?.completion_tokens ?? null,
    total_tokens: run.usage?.total_tokens ?? null,
    latency_ms: run.usage?.latency_ms ?? null,
    error_summary: run.error_summary ?? null,
    release_id: run.context?.release.id ?? null,
    selected_artifact_ids: run.context?.items.map((item) => item.artifact_id) ?? [],
    operator_note: run.operator_note ?? existing?.operator_note ?? null,
    created_at: existing?.created_at || run.created_at || now,
    updated_at: now,
  };
  return saveAnalysis(record);
}
