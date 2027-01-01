import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { persistenceStatus, resolvePersistenceMode } from "../../src/server/db/persistence";
import { ProviderConfigError } from "../../src/server/db/errors";
import { setSqlClientForTests } from "../../src/server/db/pool";
import { resetKnowledgeRepositoryCache } from "../../src/server/knowledge";
import { DeepSeekProvider } from "../../src/server/providers/deepseek";
import { getModelProvider, providerStatus } from "../../src/server/providers";
import { confirmContextAndGenerate } from "../../src/server/tasks/runner";
import { getRun, listRuns } from "../../src/server/tasks/store";
import { createTranscriptAnalysis } from "../../src/server/transcripts/pipeline";
import { getTranscript, listAnalyses, listTranscripts } from "../../src/server/transcripts/store";

process.env.TAGIR_KNOWLEDGE_MODE = "snapshot";
process.env.TAGIR_PROVIDER = "mock";
process.env.TAGIR_PERSISTENCE = "json";
process.env.TAGIR_DATA_DIR = ".data-test-transcripts";
resetKnowledgeRepositoryCache();

const SAMPLE = [
  "Руководитель: нам нужен ИИ и рост оценок на 30% за два месяца.",
  "Педагог: сначала надо понять, какую работу дети делают сами.",
  "Руководитель: давайте просто поставим дашборд и посмотрим.",
].join("\n");

test("transcript pipeline saves text, pauses for context, then stores mock analysis", async () => {
  fs.rmSync(".data-test-transcripts", { recursive: true, force: true });
  const created = await createTranscriptAnalysis({
    title: "Обезличенный фрагмент встречи",
    transcript_text: SAMPLE,
    notes: "Проверка MVP без аудио",
    recipe_id: "transcript_analysis",
    preview_mode: true,
  });
  assert.equal(created.transcript.transcript_status, "ready");
  assert.equal(created.transcript.source_kind, "pasted_text");
  assert.equal(created.transcript.audio_storage_path, null);
  assert.equal(created.run.status, "awaiting_context_confirmation");
  assert.equal(created.run.recipe_id, "transcript_analysis");
  assert.ok(created.run.context?.items.some((item) => item.level === "L1_core"));

  const stored = await getTranscript(created.transcript.id);
  assert.equal(stored?.content_hash, created.transcript.content_hash);
  const finished = await confirmContextAndGenerate(created.run.id);
  assert.equal(finished.status, "succeeded");
  assert.equal(finished.provider_mode, "mock");
  assert.match(finished.output_markdown || "", /MOCK PROVIDER/);
  assert.match(finished.output_markdown || "", /Наблюден/);
  const analyses = await listAnalyses(created.transcript.id);
  assert.equal(analyses[0]?.status, "succeeded");
  assert.equal(analyses[0]?.agent_run_id, created.run.id);
  const history = await listRuns();
  assert.ok(history.some((run) => run.id === created.run.id));
  const listed = await listTranscripts();
  assert.equal(listed[0]?.id, created.transcript.id);
});

test("short transcript and raw audio are rejected in the text-only MVP", async () => {
  await assert.rejects(
    () => createTranscriptAnalysis({ title: "Коротко", transcript_text: "мало текста", preview_mode: true }),
    /слишком короткий/,
  );
  await assert.rejects(
    () => createTranscriptAnalysis({ title: "Аудио", transcript_text: SAMPLE, source_kind: "audio", preview_mode: true }),
    /STT/,
  );
});

test("DeepSeek is a first-class provider and never logs the API key", async () => {
  const originalFetch = globalThis.fetch;
  const originalProvider = process.env.TAGIR_PROVIDER;
  const originalKey = process.env.DEEPSEEK_API_KEY;
  process.env.TAGIR_PROVIDER = "deepseek";
  process.env.DEEPSEEK_API_KEY = "test-deepseek-key";
  process.env.DEEPSEEK_MODEL = "deepseek-flash";
  const calls: Array<{ url: string; auth: string | null; body: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      auth: new Headers(init?.headers).get("authorization"),
      body: String(init?.body || ""),
    });
    return new Response(
      JSON.stringify({
        model: "deepseek-flash",
        choices: [{ message: { content: "Редакция v0.8. Артефакты прочитаны. Наблюдение отделено от гипотезы." } }],
        usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const status = providerStatus();
    assert.equal(status.mode, "deepseek");
    assert.equal(status.configured, true);
    const provider = getModelProvider();
    assert.equal(provider.mode, "deepseek");
    const result = await provider.generateText({ system: "sys", prompt: "prompt" });
    assert.equal(result.mode, "deepseek");
    assert.equal(result.usage?.total_tokens, 18);
    assert.match(calls[0].url, /api\.deepseek\.com\/chat\/completions/);
    assert.equal(calls[0].auth, "Bearer test-deepseek-key");
    assert.doesNotMatch(JSON.stringify(result), /test-deepseek-key/);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.TAGIR_PROVIDER = originalProvider;
    if (originalKey) process.env.DEEPSEEK_API_KEY = originalKey;
    else delete process.env.DEEPSEEK_API_KEY;
  }
});

test("missing DeepSeek key returns an actionable configuration error", async () => {
  const originalProvider = process.env.TAGIR_PROVIDER;
  const originalKey = process.env.DEEPSEEK_API_KEY;
  process.env.TAGIR_PROVIDER = "deepseek";
  delete process.env.DEEPSEEK_API_KEY;
  try {
    const status = providerStatus();
    assert.equal(status.configured, false);
    assert.match(status.error || "", /DEEPSEEK_API_KEY/);
    assert.throws(() => new DeepSeekProvider(), (error: unknown) => error instanceof ProviderConfigError);
  } finally {
    process.env.TAGIR_PROVIDER = originalProvider;
    if (originalKey) process.env.DEEPSEEK_API_KEY = originalKey;
  }
});

test("DeepSeek HTTP errors stay actionable and redact secrets", async () => {
  const originalFetch = globalThis.fetch;
  process.env.DEEPSEEK_API_KEY = "super-secret-key";
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: { message: "invalid api key super-secret-key" } }), { status: 401 })) as typeof fetch;
  try {
    const provider = new DeepSeekProvider();
    await assert.rejects(() => provider.generateText({ system: "s", prompt: "p" }), /ключ отклонён/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("production persistence refuses silent JSON fallback", () => {
  const originalRequire = process.env.TAGIR_REQUIRE_DB;
  const originalUrl = process.env.DATABASE_URL;
  const originalMode = process.env.TAGIR_PERSISTENCE;
  process.env.TAGIR_REQUIRE_DB = "true";
  delete process.env.DATABASE_URL;
  process.env.TAGIR_PERSISTENCE = "auto";
  try {
    assert.throws(() => resolvePersistenceMode(), /DATABASE_URL/);
    const status = persistenceStatus();
    assert.equal(status.mode, "unconfigured");
  } finally {
    if (originalRequire) process.env.TAGIR_REQUIRE_DB = originalRequire;
    else delete process.env.TAGIR_REQUIRE_DB;
    process.env.TAGIR_PERSISTENCE = originalMode;
    if (originalUrl) process.env.DATABASE_URL = originalUrl;
    process.env.TAGIR_PERSISTENCE = "json";
  }
});

test("postgres persistence writes workbench runs and transcripts through SQL", async () => {
  const originalMode = process.env.TAGIR_PERSISTENCE;
  const originalUrl = process.env.DATABASE_URL;
  process.env.TAGIR_PERSISTENCE = "postgres";
  process.env.DATABASE_URL = "postgresql://example.invalid/postgres";
  const runs = new Map<string, Record<string, unknown>>();
  const transcripts = new Map<string, Record<string, unknown>>();
  const analyses = new Map<string, Record<string, unknown>>();
  setSqlClientForTests({
    async query(sql: string, params: unknown[] = []) {
      if (sql.includes("select 1 as ok")) return { rows: [{ ok: 1 }] };
      if (sql.includes("from pavel.projects where slug")) return { rows: [{ id: "11111111-1111-1111-1111-111111111111" }] };
      if (sql.includes("from pavel.methodology_releases")) return { rows: [{ id: "22222222-2222-2222-2222-222222222222" }] };
      if (sql.includes("insert into pavel.activity_log")) return { rows: [] };
      if (sql.includes("insert into pavel.transcripts")) {
        transcripts.set(String(params[0]), {
          id: params[0],
          title: params[3],
          notes: params[4],
          source_kind: params[5],
          original_filename: params[6],
          mime_type: params[7],
          transcript_text: params[8],
          transcript_status: params[9],
          language: params[10],
          content_hash: params[11],
          created_by_run_id: params[12],
          project_slug: "tagir-methodology",
          workstream_slug: null,
          audio_storage_bucket: null,
          audio_storage_path: null,
          audio_duration_ms: null,
          audio_mime_type: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        return { rows: [] };
      }
      if (sql.includes("from pavel.transcripts") && sql.includes("where t.id")) {
        const row = transcripts.get(String(params[0]));
        return { rows: row ? [row] : [] };
      }
      if (sql.includes("from pavel.transcripts")) return { rows: [...transcripts.values()] };
      if (sql.includes("insert into pavel.agent_runs")) {
        runs.set(String(params[0]), {
          id: params[0],
          workbench_payload: JSON.parse(String(params[18])),
          project_slug: "tagir-methodology",
          created_at: params[21],
          updated_at: params[22],
        });
        return { rows: [] };
      }
      if (sql.includes("from pavel.agent_runs") && sql.includes("where r.id")) {
        const row = runs.get(String(params[0]));
        return { rows: row ? [row] : [] };
      }
      if (sql.includes("from pavel.agent_runs")) return { rows: [...runs.values()] };
      if (sql.includes("insert into pavel.transcript_analyses")) {
        analyses.set(String(params[0]), {
          id: params[0],
          transcript_id: params[1],
          agent_run_id: params[2],
          recipe_id: params[4],
          analysis_mode: params[5],
          status: params[6],
          output_markdown: params[7],
          output_structured: JSON.parse(String(params[8])),
          context_payload: JSON.parse(String(params[9])),
          validation: JSON.parse(String(params[10])),
          model_name: params[11],
          provider_mode: params[12],
          provider_label: params[13],
          prompt_tokens: params[14],
          completion_tokens: params[15],
          total_tokens: params[16],
          latency_ms: params[17],
          error_summary: params[18],
          release_id: params[19],
          selected_artifact_ids: JSON.parse(String(params[20] || "[]")),
          operator_note: params[21],
          created_at: params[22],
          updated_at: params[23],
        });
        return { rows: [] };
      }
      if (sql.includes("from pavel.transcript_analyses") && sql.includes("where transcript_id")) {
        return { rows: [...analyses.values()].filter((row) => row.transcript_id === params[0]) };
      }
      if (sql.includes("from pavel.transcript_analyses")) return { rows: [...analyses.values()] };
      throw new Error(`Unexpected SQL in test double: ${sql}`);
    },
  });

  try {
    const created = await createTranscriptAnalysis({
      title: "SQL транскрипт",
      transcript_text: SAMPLE,
      project_slug: "tagir-methodology",
      preview_mode: true,
    });
    const storedRun = await getRun(created.run.id);
    assert.equal(storedRun?.id, created.run.id);
    const finished = await confirmContextAndGenerate(created.run.id);
    assert.equal(finished.status, "succeeded");
    assert.equal((await listAnalyses(created.transcript.id))[0]?.status, "succeeded");
  } finally {
    setSqlClientForTests(null);
    process.env.TAGIR_PERSISTENCE = originalMode || "json";
    if (originalUrl) process.env.DATABASE_URL = originalUrl;
    else delete process.env.DATABASE_URL;
  }
});
