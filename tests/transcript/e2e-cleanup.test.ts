import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanupVerifyLiveRecords,
  payloadContainsTranscriptContent,
  runWithPoolEnd,
  VERIFY_LIVE_TOMBSTONE_TASK,
  type SqlQueryable,
} from "../../src/server/verify/e2e-cleanup";

type ActivityLogRow = {
  id: number;
  entity_type: string;
  entity_id: string;
  action: string;
  agent_run_id: string | null;
  details: Record<string, unknown>;
};

type AgentRunRow = {
  id: string;
  task: string;
  status: string;
  provider_mode: string;
  recipe_id: string;
  transcript_id: string | null;
  input_refs: unknown[];
  output_refs: unknown[];
  context_payload: Record<string, unknown>;
  workbench_payload: Record<string, unknown>;
  error_summary: string | null;
};

type TranscriptRow = {
  id: string;
  title: string;
  transcript_text: string;
};

type AnalysisRow = {
  id: string;
  transcript_id: string;
  agent_run_id: string | null;
};

const TRANSCRIPT_TEXT = [
  "[VERIFY_LIVE_TEST] 11111111-1111-1111-1111-111111111111",
  "Руководитель: нам нужен разбор этой учебной записи без обещания роста оценок.",
  "Педагог: сначала зафиксируем, какую работу ученики делают сами.",
].join("\n");

function appendOnlyError(op: string): Error {
  return new Error(`pavel.activity_log is append-only: ${op} is not allowed`);
}

class AppendOnlyMemoryDb implements SqlQueryable {
  runs = new Map<string, AgentRunRow>();
  transcripts = new Map<string, TranscriptRow>();
  analyses = new Map<string, AnalysisRow>();
  activityLog: ActivityLogRow[] = [];
  statements: string[] = [];

  seedSucceededRun(): { transcriptId: string; runId: string; analysisId: string } {
    const transcriptId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const runId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
    const analysisId = "cccccccc-cccc-cccc-cccc-cccccccccccc";
    this.transcripts.set(transcriptId, {
      id: transcriptId,
      title: "[VERIFY_LIVE_TEST] 11111111-1111-1111-1111-111111111111",
      transcript_text: TRANSCRIPT_TEXT,
    });
    this.runs.set(runId, {
      id: runId,
      task: "[VERIFY_LIVE_TEST] 11111111-1111-1111-1111-111111111111",
      status: "succeeded",
      provider_mode: "deepseek",
      recipe_id: "transcript_analysis",
      transcript_id: transcriptId,
      input_refs: [{ type: "transcripts", id: transcriptId }],
      output_refs: [{ type: "analysis", run_id: runId }],
      context_payload: { items: ["art-1"], excerpt: TRANSCRIPT_TEXT },
      workbench_payload: {
        id: runId,
        status: "succeeded",
        task: "[VERIFY_LIVE_TEST] 11111111-1111-1111-1111-111111111111",
        transcript_id: transcriptId,
        retrieval_text: TRANSCRIPT_TEXT,
        output_markdown: `Разбор: ${TRANSCRIPT_TEXT}`,
        context: { markdown: TRANSCRIPT_TEXT },
      },
      error_summary: null,
    });
    this.analyses.set(analysisId, {
      id: analysisId,
      transcript_id: transcriptId,
      agent_run_id: runId,
    });
    this.activityLog.push({
      id: 1,
      entity_type: "agent_runs",
      entity_id: runId,
      action: "run_succeeded",
      agent_run_id: runId,
      details: { recipe_id: "transcript_analysis", transcript_id: transcriptId },
    });
    return { transcriptId, runId, analysisId };
  }

  async query(sql: string, params: unknown[] = []): Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }> {
    const normalized = sql.replace(/\s+/g, " ").trim();
    this.statements.push(normalized);
    const lower = normalized.toLowerCase();

    if (lower.includes("pavel.activity_log") && (lower.startsWith("update ") || lower.startsWith("delete "))) {
      throw appendOnlyError(lower.startsWith("delete ") ? "DELETE" : "UPDATE");
    }

    if (lower.startsWith("select id, title from pavel.transcripts where id = $1")) {
      const row = this.transcripts.get(String(params[0]));
      return { rows: row ? [{ id: row.id, title: row.title }] : [] };
    }

    if (lower.includes("from pavel.agent_runs r") && lower.includes("left join pavel.transcripts t")) {
      const run = this.runs.get(String(params[0]));
      if (!run) return { rows: [] };
      const transcript = run.transcript_id ? this.transcripts.get(run.transcript_id) : undefined;
      return {
        rows: [{
          id: run.id,
          task: run.task,
          transcript_id: run.transcript_id,
          transcript_title: transcript?.title ?? null,
        }],
      };
    }

    if (lower.startsWith("update pavel.agent_runs")) {
      const run = this.runs.get(String(params[0]));
      if (!run) return { rows: [], rowCount: 0 };
      run.task = String(params[1]);
      run.transcript_id = null;
      run.input_refs = [];
      run.output_refs = [];
      run.context_payload = {};
      run.workbench_payload = {
        id: run.id,
        status: run.status,
        provider_mode: run.provider_mode,
        recipe_id: run.recipe_id,
        task: run.task,
        transcript_id: null,
        retrieval_text: null,
        tombstone: true,
        tombstone_reason: "verify_live_e2e_cleanup",
      };
      if (run.error_summary) run.error_summary = "[redacted after verify_live cleanup]";
      return { rows: [], rowCount: 1 };
    }

    if (lower.startsWith("delete from pavel.agent_runs where id = $1")) {
      const runId = String(params[0]);
      const linked = this.activityLog.filter((row) => row.agent_run_id === runId);
      if (linked.length > 0) {
        // ON DELETE SET NULL would UPDATE activity_log, which the append-only trigger rejects.
        throw appendOnlyError("UPDATE");
      }
      this.runs.delete(runId);
      for (const analysis of this.analyses.values()) {
        if (analysis.agent_run_id === runId) analysis.agent_run_id = null;
      }
      return { rows: [], rowCount: 1 };
    }

    if (lower.startsWith("delete from pavel.transcript_analyses where id = $1")) {
      this.analyses.delete(String(params[0]));
      return { rows: [], rowCount: 1 };
    }

    if (lower.startsWith("select id from pavel.transcript_analyses where transcript_id = $1")) {
      const rows = [...this.analyses.values()]
        .filter((row) => row.transcript_id === String(params[0]))
        .map((row) => ({ id: row.id }));
      return { rows };
    }

    if (lower.startsWith("delete from pavel.transcripts where id = $1")) {
      const transcriptId = String(params[0]);
      this.transcripts.delete(transcriptId);
      for (const [id, analysis] of this.analyses) {
        if (analysis.transcript_id === transcriptId) this.analyses.delete(id);
      }
      for (const run of this.runs.values()) {
        if (run.transcript_id === transcriptId) run.transcript_id = null;
      }
      return { rows: [], rowCount: 1 };
    }

    throw new Error(`unexpected SQL in append-only cleanup test: ${normalized}`);
  }
}

test("deleting a succeeded agent_run fails when activity_log is append-only", async () => {
  const db = new AppendOnlyMemoryDb();
  const created = db.seedSucceededRun();
  await assert.rejects(
    () => db.query(`delete from pavel.agent_runs where id = $1`, [created.runId]),
    /append-only: UPDATE is not allowed/,
  );
  assert.equal(db.runs.has(created.runId), true);
  assert.equal(db.activityLog[0]?.agent_run_id, created.runId);
});

test("verify live cleanup keeps the audit run, scrubs transcript content, and leaves activity_log unchanged", async () => {
  const db = new AppendOnlyMemoryDb();
  const created = db.seedSucceededRun();
  const beforeLog = structuredClone(db.activityLog);

  const result = await cleanupVerifyLiveRecords(db, created);

  assert.equal(result.keptAuditRun, true);
  assert.equal(result.tombstonedRunId, created.runId);
  assert.equal(db.transcripts.has(created.transcriptId), false);
  assert.equal(db.analyses.has(created.analysisId), false);

  const tombstone = db.runs.get(created.runId);
  assert.ok(tombstone);
  assert.equal(tombstone?.task, VERIFY_LIVE_TOMBSTONE_TASK);
  assert.equal(tombstone?.transcript_id, null);
  assert.equal(tombstone?.workbench_payload.retrieval_text, null);
  assert.equal(tombstone?.workbench_payload.tombstone, true);
  assert.equal(payloadContainsTranscriptContent(tombstone?.workbench_payload, TRANSCRIPT_TEXT), false);
  assert.equal(payloadContainsTranscriptContent(tombstone?.context_payload, TRANSCRIPT_TEXT), false);
  assert.deepEqual(db.activityLog, beforeLog);
  assert.equal(
    db.statements.some((sql) => sql.toLowerCase().includes("delete from pavel.agent_runs")),
    false,
  );
  assert.equal(
    db.statements.some((sql) => sql.toLowerCase().includes("pavel.activity_log")),
    false,
  );
});

test("cleanup still ends the pool when tombstone or delete fails", async () => {
  let ended = false;
  await assert.rejects(
    () =>
      runWithPoolEnd(
        {
          async end() {
            ended = true;
          },
        },
        async () => {
          throw new Error("cleanup failed");
        },
      ),
    /cleanup failed/,
  );
  assert.equal(ended, true);
});

test("cleanup refuses to delete a transcript that is not marked as synthetic", async () => {
  const db = new AppendOnlyMemoryDb();
  const created = db.seedSucceededRun();
  const transcript = db.transcripts.get(created.transcriptId);
  assert.ok(transcript);
  transcript!.title = "Рабочая запись встречи";
  await assert.rejects(
    () => cleanupVerifyLiveRecords(db, created),
    /\[VERIFY_LIVE_TEST\] marker/,
  );
  assert.equal(db.transcripts.has(created.transcriptId), true);
  assert.equal(db.activityLog.length, 1);
});
