import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { appendActivityLog, lookupProjectId, lookupWorkstreamId } from "../db/activity";
import { isMissingRelationError, missingMigrationMessage, PersistenceError } from "../db/errors";
import { resolvePersistenceMode } from "../db/persistence";
import { getPool } from "../db/pool";
import { dataDir } from "../paths";
import type { TranscriptAnalysisRecord, TranscriptRecord, TranscriptSourceKind } from "../types";

function transcriptsPath(): string {
  return path.join(dataDir(), "transcripts.json");
}

function analysesPath(): string {
  return path.join(dataDir(), "transcript_analyses.json");
}

function readJson<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, "utf8")) as T[];
}

function writeJson<T>(file: string, rows: T[]): void {
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(rows, null, 2));
}

export function hashTranscript(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function mapTranscript(row: Record<string, unknown>): TranscriptRecord {
  return {
    id: String(row.id),
    title: String(row.title),
    notes: (row.notes as string) ?? null,
    project_slug: (row.project_slug as string) ?? null,
    workstream_slug: (row.workstream_slug as string) ?? null,
    source_kind: row.source_kind as TranscriptRecord["source_kind"],
    original_filename: (row.original_filename as string) ?? null,
    mime_type: (row.mime_type as string) ?? null,
    transcript_text: String(row.transcript_text),
    transcript_status: row.transcript_status as TranscriptRecord["transcript_status"],
    language: (row.language as string) ?? null,
    content_hash: (row.content_hash as string) ?? null,
    audio_storage_bucket: (row.audio_storage_bucket as string) ?? null,
    audio_storage_path: (row.audio_storage_path as string) ?? null,
    audio_duration_ms: (row.audio_duration_ms as number) ?? null,
    audio_mime_type: (row.audio_mime_type as string) ?? null,
    created_by_run_id: (row.created_by_run_id as string) ?? null,
    created_at: new Date(String(row.created_at)).toISOString(),
    updated_at: new Date(String(row.updated_at)).toISOString(),
  };
}

function mapAnalysis(row: Record<string, unknown>): TranscriptAnalysisRecord {
  return {
    id: String(row.id),
    transcript_id: String(row.transcript_id),
    agent_run_id: (row.agent_run_id as string) ?? null,
    recipe_id: String(row.recipe_id),
    analysis_mode: String(row.analysis_mode),
    status: row.status as TranscriptAnalysisRecord["status"],
    output_markdown: (row.output_markdown as string) ?? null,
    output_structured: (row.output_structured as Record<string, unknown>) || {},
    context_payload: (row.context_payload as Record<string, unknown>) || {},
    validation: (row.validation as Record<string, unknown>) || {},
    model_name: (row.model_name as string) ?? null,
    provider_mode: (row.provider_mode as string) ?? null,
    provider_label: (row.provider_label as string) ?? null,
    prompt_tokens: (row.prompt_tokens as number) ?? null,
    completion_tokens: (row.completion_tokens as number) ?? null,
    total_tokens: (row.total_tokens as number) ?? null,
    latency_ms: (row.latency_ms as number) ?? null,
    error_summary: (row.error_summary as string) ?? null,
    release_id: (row.release_id as string) ?? null,
    selected_artifact_ids: Array.isArray(row.selected_artifact_ids) ? (row.selected_artifact_ids as string[]) : [],
    operator_note: (row.operator_note as string) ?? null,
    created_at: new Date(String(row.created_at)).toISOString(),
    updated_at: new Date(String(row.updated_at)).toISOString(),
  };
}

export async function listTranscripts(): Promise<TranscriptRecord[]> {
  if (resolvePersistenceMode() === "json") {
    return readJson<TranscriptRecord>(transcriptsPath());
  }
  try {
    const result = await getPool().query(
      `select t.*, p.slug as project_slug, w.slug as workstream_slug
       from pavel.transcripts t
       left join pavel.projects p on p.id = t.project_id
       left join pavel.workstreams w on w.id = t.workstream_id
       order by t.created_at desc`,
    );
    return result.rows.map(mapTranscript);
  } catch (error) {
    if (isMissingRelationError(error)) throw new PersistenceError(missingMigrationMessage(), "migration_required");
    throw error;
  }
}

export async function getTranscript(id: string): Promise<TranscriptRecord | null> {
  if (resolvePersistenceMode() === "json") {
    return readJson<TranscriptRecord>(transcriptsPath()).find((item) => item.id === id) ?? null;
  }
  try {
    const result = await getPool().query(
      `select t.*, p.slug as project_slug, w.slug as workstream_slug
       from pavel.transcripts t
       left join pavel.projects p on p.id = t.project_id
       left join pavel.workstreams w on w.id = t.workstream_id
       where t.id = $1`,
      [id],
    );
    return result.rows[0] ? mapTranscript(result.rows[0]) : null;
  } catch (error) {
    if (isMissingRelationError(error)) throw new PersistenceError(missingMigrationMessage(), "migration_required");
    throw error;
  }
}

export async function saveTranscript(input: {
  id?: string;
  title: string;
  notes?: string | null;
  project_slug?: string | null;
  workstream_slug?: string | null;
  source_kind: TranscriptSourceKind;
  original_filename?: string | null;
  mime_type?: string | null;
  transcript_text: string;
  language?: string | null;
  created_by_run_id?: string | null;
}): Promise<TranscriptRecord> {
  const now = new Date().toISOString();
  const record: TranscriptRecord = {
    id: input.id || randomUUID(),
    title: input.title.trim(),
    notes: input.notes?.trim() || null,
    project_slug: input.project_slug || null,
    workstream_slug: input.workstream_slug || null,
    source_kind: input.source_kind,
    original_filename: input.original_filename || null,
    mime_type: input.mime_type || null,
    transcript_text: input.transcript_text,
    transcript_status: "ready",
    language: input.language || "ru",
    content_hash: hashTranscript(input.transcript_text),
    audio_storage_bucket: null,
    audio_storage_path: null,
    audio_duration_ms: null,
    audio_mime_type: null,
    created_by_run_id: input.created_by_run_id ?? null,
    created_at: now,
    updated_at: now,
  };

  if (resolvePersistenceMode() === "json") {
    const all = readJson<TranscriptRecord>(transcriptsPath()).filter((item) => item.id !== record.id);
    const previous = readJson<TranscriptRecord>(transcriptsPath()).find((item) => item.id === record.id);
    if (previous) record.created_at = previous.created_at;
    all.unshift(record);
    writeJson(transcriptsPath(), all);
    return record;
  }

  const projectId = await lookupProjectId(record.project_slug);
  const workstreamId = await lookupWorkstreamId(record.project_slug, record.workstream_slug);
  try {
    await getPool().query(
      `insert into pavel.transcripts (
         id, project_id, workstream_id, title, notes, source_kind, original_filename, mime_type,
         transcript_text, transcript_status, language, content_hash, created_by_run_id
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       on conflict (id) do update set
         project_id = excluded.project_id,
         workstream_id = excluded.workstream_id,
         title = excluded.title,
         notes = excluded.notes,
         transcript_text = excluded.transcript_text,
         transcript_status = excluded.transcript_status,
         content_hash = excluded.content_hash,
         created_by_run_id = excluded.created_by_run_id,
         updated_at = now()`,
      [
        record.id,
        projectId,
        workstreamId,
        record.title,
        record.notes,
        record.source_kind,
        record.original_filename,
        record.mime_type,
        record.transcript_text,
        record.transcript_status,
        record.language,
        record.content_hash,
        record.created_by_run_id,
      ],
    );
    await appendActivityLog({
      project_id: projectId,
      entity_type: "transcripts",
      entity_id: record.id,
      action: "transcript_saved",
      details: { source_kind: record.source_kind, title: record.title },
      agent_run_id: record.created_by_run_id,
    });
    return (await getTranscript(record.id)) ?? record;
  } catch (error) {
    if (isMissingRelationError(error)) throw new PersistenceError(missingMigrationMessage(), "migration_required");
    throw error;
  }
}

export async function listAnalyses(transcriptId?: string): Promise<TranscriptAnalysisRecord[]> {
  if (resolvePersistenceMode() === "json") {
    const all = readJson<TranscriptAnalysisRecord>(analysesPath());
    return transcriptId ? all.filter((item) => item.transcript_id === transcriptId) : all;
  }
  try {
    const result = transcriptId
      ? await getPool().query(
          `select * from pavel.transcript_analyses where transcript_id = $1 order by created_at desc`,
          [transcriptId],
        )
      : await getPool().query(`select * from pavel.transcript_analyses order by created_at desc`);
    return result.rows.map(mapAnalysis);
  } catch (error) {
    if (isMissingRelationError(error)) throw new PersistenceError(missingMigrationMessage(), "migration_required");
    throw error;
  }
}

export async function saveAnalysis(record: TranscriptAnalysisRecord): Promise<TranscriptAnalysisRecord> {
  if (resolvePersistenceMode() === "json") {
    const all = readJson<TranscriptAnalysisRecord>(analysesPath()).filter((item) => item.id !== record.id);
    all.unshift(record);
    writeJson(analysesPath(), all);
    return record;
  }
  const transcript = await getTranscript(record.transcript_id);
  const projectId = await lookupProjectId(transcript?.project_slug);
  try {
    await getPool().query(
      `insert into pavel.transcript_analyses (
         id, transcript_id, agent_run_id, project_id, recipe_id, analysis_mode, status,
         output_markdown, output_structured, context_payload, validation, model_name,
         provider_mode, provider_label, prompt_tokens, completion_tokens, total_tokens,
         latency_ms, error_summary, release_id, selected_artifact_ids, operator_note, created_at, updated_at
       ) values (
         $1,$2,$3,$4,$5,$6,$7,
         $8,$9::jsonb,$10::jsonb,$11::jsonb,$12,
         $13,$14,$15,$16,$17,
         $18,$19,$20,$21::jsonb,$22,$23,$24
       )
       on conflict (id) do update set
         agent_run_id = excluded.agent_run_id,
         status = excluded.status,
         output_markdown = excluded.output_markdown,
         output_structured = excluded.output_structured,
         context_payload = excluded.context_payload,
         validation = excluded.validation,
         model_name = excluded.model_name,
         provider_mode = excluded.provider_mode,
         provider_label = excluded.provider_label,
         prompt_tokens = excluded.prompt_tokens,
         completion_tokens = excluded.completion_tokens,
         total_tokens = excluded.total_tokens,
         latency_ms = excluded.latency_ms,
         error_summary = excluded.error_summary,
         release_id = excluded.release_id,
         selected_artifact_ids = excluded.selected_artifact_ids,
         operator_note = excluded.operator_note,
         updated_at = excluded.updated_at`,
      [
        record.id,
        record.transcript_id,
        record.agent_run_id,
        projectId,
        record.recipe_id,
        record.analysis_mode,
        record.status,
        record.output_markdown,
        JSON.stringify(record.output_structured ?? {}),
        JSON.stringify(record.context_payload ?? {}),
        JSON.stringify(record.validation ?? {}),
        record.model_name,
        record.provider_mode,
        record.provider_label,
        record.prompt_tokens,
        record.completion_tokens,
        record.total_tokens,
        record.latency_ms,
        record.error_summary,
        record.release_id,
        JSON.stringify(record.selected_artifact_ids ?? []),
        record.operator_note,
        record.created_at,
        record.updated_at,
      ],
    );
    return record;
  } catch (error) {
    if (isMissingRelationError(error)) throw new PersistenceError(missingMigrationMessage(), "migration_required");
    throw error;
  }
}

export async function deleteAnalysisById(id: string): Promise<void> {
  if (resolvePersistenceMode() === "json") {
    writeJson(
      analysesPath(),
      readJson<TranscriptAnalysisRecord>(analysesPath()).filter((item) => item.id !== id),
    );
    return;
  }
  await getPool().query(`delete from pavel.transcript_analyses where id = $1`, [id]);
}

export async function deleteTranscriptById(id: string): Promise<void> {
  if (resolvePersistenceMode() === "json") {
    writeJson(
      transcriptsPath(),
      readJson<TranscriptRecord>(transcriptsPath()).filter((item) => item.id !== id),
    );
    writeJson(
      analysesPath(),
      readJson<TranscriptAnalysisRecord>(analysesPath()).filter((item) => item.transcript_id !== id),
    );
    return;
  }
  await getPool().query(`delete from pavel.transcripts where id = $1`, [id]);
}
