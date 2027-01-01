/**
 * Live verification for TAGIR Workbench.
 *
 * Default: SMOKE only — /api/health, no connection-string leak, optional login.
 * Opt-in e2e: npm run verify:live -- --e2e
 *   or VERIFY_LIVE_E2E=1 npm run verify:live
 *
 * E2E talks to live Postgres and DeepSeek, writes a marked synthetic transcript,
 * then deletes only the exact IDs created by that run unless --keep is set.
 * Secrets stay in server env. Do not pass keys on argv.
 */
export {};

import { randomUUID } from "node:crypto";
import pg from "pg";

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
    const transcriptText = [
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
      if (created.analysisId) await pool.query(`delete from pavel.transcript_analyses where id = $1`, [created.analysisId]);
      if (created.runId) await pool.query(`delete from pavel.agent_runs where id = $1`, [created.runId]);
      if (created.transcriptId) await pool.query(`delete from pavel.transcripts where id = $1`, [created.transcriptId]);
      console.log("CLEANUP  deleted only the synthetic IDs created by this verification run. activity_log was not touched.");
    } else if (keep) {
      console.log(`KEEP  transcript=${created.transcriptId} run=${created.runId} analysis=${created.analysisId}`);
    }
    await pool.end();
  }
}

const cookie = await smoke();
if (e2e) {
  await e2eCheck(cookie);
} else {
  console.log("Для полной проверки: npm run verify:live -- --e2e");
  console.log("Сохранить синтетические записи: добавьте --keep");
}
