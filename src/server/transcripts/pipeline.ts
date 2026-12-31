import { createTaskRun } from "../tasks/runner";
import type { TaskRun, TranscriptRecord, TranscriptSourceKind } from "../types";
import { persistTranscriptAnalysisFromRun } from "./analysis";
import { saveTranscript } from "./store";

const MAX_TRANSCRIPT_CHARS = 200_000;
const MIN_TRANSCRIPT_CHARS = 40;

export async function createTranscriptAnalysis(input: {
  title?: string | null;
  transcript_text?: string | null;
  notes?: string | null;
  project_slug?: string | null;
  workstream_slug?: string | null;
  recipe_id?: string | null;
  preview_mode?: boolean;
  source_kind?: TranscriptSourceKind;
  original_filename?: string | null;
  mime_type?: string | null;
}): Promise<{ transcript: TranscriptRecord; run: TaskRun }> {
  const text = (input.transcript_text || "").trim();
  if (!text) {
    throw new Error("Нужен текст транскрипта. В этом MVP аудио без расшифровки не принимается.");
  }
  if (text.length < MIN_TRANSCRIPT_CHARS) {
    throw new Error("Транскрипт слишком короткий. Добавьте фрагмент записи или запросите уточнение.");
  }
  if (text.length > MAX_TRANSCRIPT_CHARS) {
    throw new Error(`Транскрипт длиннее ${MAX_TRANSCRIPT_CHARS} символов. Разбейте запись на части.`);
  }
  if (input.source_kind === "audio") {
    throw new Error("Загрузка аудио и STT появятся в следующей фазе. Сейчас нужен уже расшифрованный текст.");
  }

  const sourceKind: TranscriptSourceKind = input.source_kind === "uploaded_text" ? "uploaded_text" : "pasted_text";
  const title = (input.title || input.original_filename || "Транскрипт без названия").trim();
  const recipeId = input.recipe_id && input.recipe_id !== "auto" ? input.recipe_id : "transcript_analysis";

  const transcript = await saveTranscript({
    title,
    notes: input.notes,
    project_slug: input.project_slug,
    workstream_slug: input.workstream_slug,
    source_kind: sourceKind,
    original_filename: input.original_filename,
    mime_type: input.mime_type,
    transcript_text: text,
  });

  const task = [
    `Разбор транскрипта: ${title}`,
    input.notes ? `Заметки: ${input.notes}` : "",
    text.slice(0, 4000),
  ]
    .filter(Boolean)
    .join("\n");

  const run = await createTaskRun({
    task,
    task_type: recipeId === "meeting_analysis" ? "meeting_analysis" : "transcript_analysis",
    recipe_id: recipeId,
    project_slug: input.project_slug,
    workstream_slug: input.workstream_slug,
    preview_mode: input.preview_mode ?? true,
    transcript_id: transcript.id,
  });

  const linked = await saveTranscript({
    id: transcript.id,
    title: transcript.title,
    notes: transcript.notes,
    project_slug: transcript.project_slug,
    workstream_slug: transcript.workstream_slug,
    source_kind: transcript.source_kind,
    original_filename: transcript.original_filename,
    mime_type: transcript.mime_type,
    transcript_text: transcript.transcript_text,
    created_by_run_id: run.id,
  });
  await persistTranscriptAnalysisFromRun(run);
  return { transcript: linked, run };
}
