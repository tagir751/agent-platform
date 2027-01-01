import fs from "node:fs";
import path from "node:path";
import { appendActivityLog, lookupProjectId, lookupReleaseId } from "../db/activity";
import { isMissingRelationError, missingMigrationMessage, PersistenceError } from "../db/errors";
import { resolvePersistenceMode } from "../db/persistence";
import { getPool } from "../db/pool";
import { dataDir } from "../paths";
import type { TaskRun } from "../types";

function runsPath(): string {
  return path.join(dataDir(), "runs.json");
}

function readJsonRuns(): TaskRun[] {
  const file = runsPath();
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, "utf8")) as TaskRun[];
}

function writeJsonRuns(runs: TaskRun[]): void {
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.writeFileSync(runsPath(), JSON.stringify(runs, null, 2));
}

function asRun(payload: unknown): TaskRun | null {
  if (!payload || typeof payload !== "object") return null;
  const run = payload as TaskRun;
  return run.id ? run : null;
}

function mapLegacyRow(row: Record<string, unknown>): TaskRun {
  const created = row.created_at ? new Date(String(row.created_at)).toISOString() : new Date().toISOString();
  return {
    id: String(row.id),
    created_at: created,
    updated_at: row.updated_at ? new Date(String(row.updated_at)).toISOString() : created,
    task: String(row.task || ""),
    task_type: (row.task_type as TaskRun["task_type"]) || "research",
    recipe_id: String(row.recipe_id || "unknown"),
    project_slug: (row.project_slug as string) || null,
    release_code: "TAGIR-METHODOLOGY v0.8",
    preview_mode: false,
    knowledge_mode: "postgres",
    provider_mode: (row.provider_mode as TaskRun["provider_mode"]) || "mock",
    provider_label: String(row.provider_label || row.model_name || "unknown"),
    status: (row.status as TaskRun["status"]) || "succeeded",
    steps: [],
    error_summary: (row.error_summary as string) || undefined,
    transcript_id: (row.transcript_id as string) || null,
    model_name: (row.model_name as string) || undefined,
  };
}

async function listPostgresRuns(): Promise<TaskRun[]> {
  try {
    const result = await getPool().query(
      `select r.*, p.slug as project_slug
       from pavel.agent_runs r
       left join pavel.projects p on p.id = r.project_id
       order by r.created_at desc`,
    );
    return result.rows.map((row) => asRun(row.workbench_payload) ?? mapLegacyRow(row));
  } catch (error) {
    if (isMissingRelationError(error)) {
      throw new PersistenceError(missingMigrationMessage(), "migration_required");
    }
    throw error;
  }
}

async function savePostgresRun(run: TaskRun): Promise<TaskRun> {
  const projectId = await lookupProjectId(run.project_slug);
  const releaseId = await lookupReleaseId(run.release_code);
  const started = run.steps.find((step) => step.started_at)?.started_at ?? run.created_at;
  const finished = ["succeeded", "failed", "cancelled"].includes(run.status) ? run.updated_at : null;
  try {
    await getPool().query(
      `insert into pavel.agent_runs (
         id, project_id, agent_name, task, status, input_refs, output_refs, model_name,
         started_at, finished_at, error_summary, initiated_by, release_id, task_type,
         context_payload, recipe_id, provider_mode, provider_label, workbench_payload,
         usage, transcript_id, created_at, updated_at
       ) values (
         $1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8,
         $9, $10, $11, $12, $13, $14,
         $15::jsonb, $16, $17, $18, $19::jsonb,
         $20::jsonb, $21, $22, $23
       )
       on conflict (id) do update set
         project_id = excluded.project_id,
         agent_name = excluded.agent_name,
         task = excluded.task,
         status = excluded.status,
         input_refs = excluded.input_refs,
         output_refs = excluded.output_refs,
         model_name = excluded.model_name,
         started_at = excluded.started_at,
         finished_at = excluded.finished_at,
         error_summary = excluded.error_summary,
         release_id = excluded.release_id,
         task_type = excluded.task_type,
         context_payload = excluded.context_payload,
         recipe_id = excluded.recipe_id,
         provider_mode = excluded.provider_mode,
         provider_label = excluded.provider_label,
         workbench_payload = excluded.workbench_payload,
         usage = excluded.usage,
         transcript_id = excluded.transcript_id,
         updated_at = excluded.updated_at`,
      [
        run.id,
        projectId,
        "tagir-workbench",
        run.task,
        run.status,
        JSON.stringify(run.transcript_id ? [{ type: "transcripts", id: run.transcript_id }] : []),
        JSON.stringify(run.output_markdown ? [{ type: "analysis", run_id: run.id }] : []),
        run.model_name || run.provider_label,
        started,
        finished,
        run.error_summary ?? null,
        "operator",
        releaseId,
        run.task_type,
        JSON.stringify(run.context ? { items: run.context.items.map((item) => item.artifact_id), budget: run.context.budget } : {}),
        run.recipe_id,
        run.provider_mode,
        run.provider_label,
        JSON.stringify(run),
        JSON.stringify(run.usage ?? {}),
        run.transcript_id ?? null,
        run.created_at,
        run.updated_at,
      ],
    );
    if (run.status === "succeeded" || run.status === "failed") {
      await appendActivityLog({
        project_id: projectId,
        entity_type: "agent_runs",
        entity_id: run.id,
        action: run.status === "succeeded" ? "run_succeeded" : "run_failed",
        details: { recipe_id: run.recipe_id, provider_mode: run.provider_mode, transcript_id: run.transcript_id ?? null },
        agent_run_id: run.id,
      });
    }
    return run;
  } catch (error) {
    if (isMissingRelationError(error)) {
      throw new PersistenceError(missingMigrationMessage(), "migration_required");
    }
    throw error;
  }
}

export async function listRuns(): Promise<TaskRun[]> {
  if (resolvePersistenceMode() === "postgres") return listPostgresRuns();
  return readJsonRuns();
}

export async function getRun(id: string): Promise<TaskRun | null> {
  if (resolvePersistenceMode() === "postgres") {
    try {
      const result = await getPool().query(
        `select r.*, p.slug as project_slug
         from pavel.agent_runs r
         left join pavel.projects p on p.id = r.project_id
         where r.id = $1`,
        [id],
      );
      const row = result.rows[0];
      if (!row) return null;
      return asRun(row.workbench_payload) ?? mapLegacyRow(row);
    } catch (error) {
      if (isMissingRelationError(error)) {
        throw new PersistenceError(missingMigrationMessage(), "migration_required");
      }
      throw error;
    }
  }
  return readJsonRuns().find((run) => run.id === id) ?? null;
}

export async function saveRun(run: TaskRun): Promise<TaskRun> {
  if (resolvePersistenceMode() === "postgres") return savePostgresRun(run);
  const all = readJsonRuns().filter((item) => item.id !== run.id);
  all.unshift(run);
  writeJsonRuns(all);
  return run;
}

export async function deleteRunById(id: string): Promise<void> {
  if (resolvePersistenceMode() === "postgres") {
    await getPool().query(`delete from pavel.agent_runs where id = $1`, [id]);
    return;
  }
  writeJsonRuns(readJsonRuns().filter((item) => item.id !== id));
}
