/**
 * Live verification for TAGIR Workbench.
 *
 * Default: SMOKE only — /api/health, no connection-string leak, optional login.
 * Opt-in e2e: npm run verify:live -- --e2e
 *   or VERIFY_LIVE_E2E=1 npm run verify:live
 *
 * E2E talks to live Postgres and DeepSeek, writes a marked synthetic transcript,
 * then deletes the synthetic transcript and analysis. The related agent_run is
 * kept as an audit tombstone: activity_log is append-only, so the run cannot be
 * deleted after a succeeded/failed write. Transcript text, context, and output
 * are scrubbed from the tombstone. Secrets stay in server env. Do not pass keys
 * on argv.
 */
export {};

import { randomUUID } from "node:crypto";
import pg from "pg";
import {
  cleanupVerifyLiveRecords,
  payloadContainsTranscriptContent,
  runWithPoolEnd,
  VERIFY_LIVE_TOMBSTONE_TASK,
} from "../src/server/verify/e2e-cleanup";

const base = process.env.WORKBENCH_BASE_URL || "http://127.0.0.1:3000";
const args = new Set(process.argv.slice(2));
const e2e = args.has("--e2e") || process.env.VERIFY_LIVE_E2E === "1";
const keep = args.has("--keep");

async function check(name: string, ok: boolean, detail: string) {
  console.log(`${ok ? "OK" : "FAIL"}  ${name}: ${detail}`);
  if (!ok) process.exitCode = 1;
}

function cookieFrom(response: Response): string {
  const raw = response.headers.get("set-cookie") || "";
  return raw.split(";")[0] || "";
}

async function smoke(): Promise<string> {
  console.log("MODE: smoke-only. This is not an end-to-end DeepSeek/Supabase check.");
  const healthResponse = await fetch(`${base}/api/health`);
  const health = await healthResponse.json();
  await check("health", Boolean(health.ok), `ready=${health.ready} db=${health.database?.reachable}`);
  await check("no-db-url-leak", !JSON.stringify(health).includes("postgresql://"), "health payload has no connection string");

  let cookie = "";
  if (process.env.WORKBENCH_PASSWORD) {
    const login = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: process.env.WORKBENCH_PASSWORD }),
    });
    cookie = cookieFrom(login);
    await check("login", login.ok, `status=${login.status}`);
  } else {
    console.log("SKIP  login: WORKBENCH_PASSWORD is not set in this shell");
  }
  return cookie;
}

async function e2eCheck(cookie: string): Promise<void> {
  console.log("MODE: opt-in e2e. Uses live Postgres and a real DeepSeek call.");
  if (!process.env.DATABASE_URL) {
    await check("e2e-database-url", false, "DATABASE_URL is required for --e2e");
    return;
  }
  if (!process.env.DEEPSEEK_API_KEY) {
    await check("e2e-deepseek-key", false, "DEEPSEEK_API_KEY is required for --e2e");
    return;
  }

  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes("localhost") ? undefined : { rejectUnauthorized: false },
  });

  const created = { transcriptId: "", runId: "", analysisId: "" };
  let transcriptText = "";
  await runWithPoolEnd(pool, async () => {
    try {
      const tables = await pool.query(
        `select to_regclass('pavel.transcripts') as transcripts,
                to_regclass('pavel.transcript_analyses') as analyses`,
      );
      await check("migration-0008-tables", Boolean(tables.rows[0]?.transcripts && tables.rows[0]?.analyses), "pavel.transcripts and pavel.transcript_analyses");

      const columns = await pool.query(
        `select column_name from information_schema.columns
         where table_schema = 'pavel' and table_name = 'agent_runs'
           and column_name in ('workbench_payload', 'usage', 'transcript_id', 'recipe_id', 'provider_mode')`,
      );
      await check("migration-0008-run-columns", columns.rows.length === 5, `found ${columns.rows.length}/5 Workbench columns`);

      const marker = `[VERIFY_LIVE_TEST] ${randomUUID()}`;
      transcriptText = [
        `${marker}`,
        "Руководитель: нам нужен разбор этой учебной записи без обещания роста оценок.",
        "Педагог: сначала зафиксируем, какую работу ученики делают сами.",
        "Решений и сроков в этой синтетической проверке нет.",
      ].join("\n");

      const headers: Record<string, string> = { "content-type": "application/json" };
      if (cookie) headers.cookie = cookie;

      const createdResponse = await fetch(`${base}/api/transcripts`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          title: marker,
          transcript_text: transcriptText,
          notes: "synthetic live verification, safe to delete",
          recipe_id: "transcript_analysis",
          preview_mode: true,
        }),
      });
      const createdJson = await createdResponse.json();
      created.transcriptId = createdJson.transcript?.id || "";
      created.runId = createdJson.run?.id || "";
      await check("e2e-submit", createdResponse.ok && Boolean(created.transcriptId && created.runId), `status=${createdResponse.status}`);
      if (!created.runId) return;

      const confirm = await fetch(`${base}/api/runs/${created.runId}/confirm`, {
        method: "POST",
        headers,
        body: JSON.stringify({}),
      });
      const confirmJson = await confirm.json();
      const run = confirmJson.run || {};
      await check("e2e-deepseek", run.status === "succeeded" && run.provider_mode === "deepseek", `status=${run.status} provider=${run.provider_mode}`);

      const transcriptRow = await pool.query(`select id, title from pavel.transcripts where id = $1`, [created.transcriptId]);
      const analysisRow = await pool.query(
        `select id, status, provider_mode from pavel.transcript_analyses where transcript_id = $1 order by created_at desc limit 1`,
        [created.transcriptId],
      );
      const runRow = await pool.query(`select id, status, provider_mode, transcript_id from pavel.agent_runs where id = $1`, [created.runId]);
      created.analysisId = analysisRow.rows[0]?.id ? String(analysisRow.rows[0].id) : "";

      await check("e2e-persist-transcript", transcriptRow.rows[0]?.title === marker, "pavel.transcripts row matches marker");
      await check("e2e-persist-analysis", analysisRow.rows[0]?.provider_mode === "deepseek", `analysis=${analysisRow.rows[0]?.status || "missing"}`);
      await check("e2e-persist-run", runRow.rows[0]?.id === created.runId, `run=${runRow.rows[0]?.status || "missing"}`);
    } finally {
      if (!keep && (created.analysisId || created.runId || created.transcriptId)) {
        try {
          const cleanup = await cleanupVerifyLiveRecords(pool, created);
          if (created.runId) {
            const tombstone = await pool.query(
              `select id, task, transcript_id, workbench_payload, context_payload
               from pavel.agent_runs where id = $1`,
              [created.runId],
            );
            const row = tombstone.rows[0];
            const payload = row?.workbench_payload;
            await check(
              "e2e-cleanup-tombstone",
              Boolean(row) && row.task === VERIFY_LIVE_TOMBSTONE_TASK && row.transcript_id == null,
              "agent_run kept as audit tombstone",
            );
            await check(
              "e2e-cleanup-scrubbed",
              !payloadContainsTranscriptContent(payload, transcriptText) &&
                !payloadContainsTranscriptContent(row?.context_payload, transcriptText),
              "tombstone has no synthetic transcript text",
            );
          }
          if (created.transcriptId) {
            const leftoverTranscript = await pool.query(`select id from pavel.transcripts where id = $1`, [created.transcriptId]);
            const leftoverAnalysis = await pool.query(
              `select id from pavel.transcript_analyses where transcript_id = $1`,
              [created.transcriptId],
            );
            await check("e2e-cleanup-transcript", leftoverTranscript.rows.length === 0, "synthetic transcript deleted");
            await check("e2e-cleanup-analysis", leftoverAnalysis.rows.length === 0, "synthetic analysis deleted");
          }
          console.log(
            `CLEANUP  deleted synthetic transcript/analysis IDs. agent_run ${cleanup.tombstonedRunId || created.runId || "none"} kept as audit tombstone. activity_log was not touched.`,
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          await check("e2e-cleanup", false, message);
        }
      } else if (keep) {
        console.log(`KEEP  transcript=${created.transcriptId} run=${created.runId} analysis=${created.analysisId}`);
      }
    }
  });
}

const cookie = await smoke();
if (e2e) {
  await e2eCheck(cookie);
} else {
  console.log("Для полной проверки: npm run verify:live -- --e2e");
  console.log("Сохранить синтетические записи: добавьте --keep");
}
