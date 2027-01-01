/**
 * Cleanup for opt-in live E2E verification.
 *
 * A succeeded Workbench run writes pavel.activity_log with agent_run_id.
 * That FK is ON DELETE SET NULL, and activity_log is append-only, so deleting
 * the agent_run would try to UPDATE the audit row and fail. Cleanup therefore
 * keeps the run as a tombstone, scrubs transcript content from it, deletes
 * only the synthetic transcript/analysis rows, and never touches activity_log.
 */

export const VERIFY_LIVE_MARKER = "[VERIFY_LIVE_TEST]";
export const VERIFY_LIVE_TOMBSTONE_TASK = "[VERIFY_LIVE_TEST] tombstone";

export type SqlQueryable = {
  query: (
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }>;
};

export type VerifyLiveCreatedIds = {
  transcriptId?: string;
  runId?: string;
  analysisId?: string;
};

export type VerifyLiveCleanupResult = {
  tombstonedRunId: string | null;
  deletedAnalysisIds: string[];
  deletedTranscriptId: string | null;
  keptAuditRun: boolean;
};

function asId(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function titleLooksSynthetic(title: unknown): boolean {
  return typeof title === "string" && title.startsWith(VERIFY_LIVE_MARKER);
}

export function payloadContainsTranscriptContent(
  payload: unknown,
  transcriptText: string,
): boolean {
  if (!transcriptText.trim()) return false;
  const serialized = JSON.stringify(payload ?? {});
  return serialized.includes(transcriptText) || serialized.includes(transcriptText.slice(0, 48));
}

export async function cleanupVerifyLiveRecords(
  client: SqlQueryable,
  created: VerifyLiveCreatedIds,
): Promise<VerifyLiveCleanupResult> {
  const result: VerifyLiveCleanupResult = {
    tombstonedRunId: null,
    deletedAnalysisIds: [],
    deletedTranscriptId: null,
    keptAuditRun: false,
  };

  const transcriptId = created.transcriptId?.trim() || "";
  const runId = created.runId?.trim() || "";
  const analysisId = created.analysisId?.trim() || "";

  if (transcriptId) {
    const transcript = await client.query(
      `select id, title from pavel.transcripts where id = $1`,
      [transcriptId],
    );
    const title = transcript.rows[0]?.title;
    if (transcript.rows[0] && !titleLooksSynthetic(title)) {
      throw new Error("verify:live cleanup refused to delete a transcript without the [VERIFY_LIVE_TEST] marker");
    }
  }

  if (runId) {
    const run = await client.query(
      `select r.id, r.task, r.transcript_id, t.title as transcript_title
       from pavel.agent_runs r
       left join pavel.transcripts t on t.id = r.transcript_id
       where r.id = $1`,
      [runId],
    );
    const row = run.rows[0];
    if (row) {
      const linkedTitle = row.transcript_title;
      const task = typeof row.task === "string" ? row.task : "";
      const linkedTranscriptId = asId(row.transcript_id);
      const marked =
        titleLooksSynthetic(linkedTitle) ||
        task.startsWith(VERIFY_LIVE_MARKER) ||
        (transcriptId !== "" && linkedTranscriptId === transcriptId);
      if (!marked) {
        throw new Error("verify:live cleanup refused to tombstone an agent_run that is not part of this synthetic check");
      }

      await client.query(
        `update pavel.agent_runs
         set task = $2,
             transcript_id = null,
             input_refs = '[]'::jsonb,
             output_refs = '[]'::jsonb,
             context_payload = '{}'::jsonb,
             workbench_payload = jsonb_build_object(
               'id', id,
               'status', status,
               'provider_mode', provider_mode,
               'recipe_id', recipe_id,
               'task', $2::text,
               'transcript_id', null,
               'retrieval_text', null,
               'tombstone', true,
               'tombstone_reason', 'verify_live_e2e_cleanup'
             ),
             error_summary = case
               when error_summary is null then null
               else '[redacted after verify_live cleanup]'
             end,
             updated_at = now()
         where id = $1`,
        [runId, VERIFY_LIVE_TOMBSTONE_TASK],
      );
      result.tombstonedRunId = runId;
      result.keptAuditRun = true;
    }
  }

  if (analysisId) {
    await client.query(`delete from pavel.transcript_analyses where id = $1`, [analysisId]);
    result.deletedAnalysisIds.push(analysisId);
  }
  if (transcriptId) {
    const analyses = await client.query(
      `select id from pavel.transcript_analyses where transcript_id = $1`,
      [transcriptId],
    );
    for (const row of analyses.rows) {
      const id = asId(row.id);
      if (id && !result.deletedAnalysisIds.includes(id)) {
        await client.query(`delete from pavel.transcript_analyses where id = $1`, [id]);
        result.deletedAnalysisIds.push(id);
      }
    }
    await client.query(`delete from pavel.transcripts where id = $1`, [transcriptId]);
    result.deletedTranscriptId = transcriptId;
  }

  return result;
}

export async function runWithPoolEnd<T>(
  pool: { end: () => Promise<void> },
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work();
  } finally {
    await pool.end();
  }
}
