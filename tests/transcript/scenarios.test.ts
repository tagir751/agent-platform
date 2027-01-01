import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { validateTranscriptAnalysis } from "../../src/server/analysis/schema";
import { PersistenceError } from "../../src/server/db/errors";
import { setSqlClientForTests } from "../../src/server/db/pool";
import { buildContext } from "../../src/server/context/builder";
import { getKnowledgeRepository, resetKnowledgeRepositoryCache } from "../../src/server/knowledge";
import { expandGraph } from "../../src/server/retrieval/graph";
import { confirmContextAndGenerate } from "../../src/server/tasks/runner";
import { getRun, listRuns } from "../../src/server/tasks/store";
import { createTranscriptAnalysis } from "../../src/server/transcripts/pipeline";
import { getTranscript, listAnalyses } from "../../src/server/transcripts/store";

process.env.TAGIR_KNOWLEDGE_MODE = "snapshot";
process.env.TAGIR_PROVIDER = "mock";
process.env.TAGIR_PERSISTENCE = "json";
process.env.TAGIR_DATA_DIR = ".data-test-scenarios";
resetKnowledgeRepositoryCache();

const SHORT = [
  "Руководитель: нам нужен ИИ и рост оценок на 30% за два месяца.",
  "Педагог: сначала надо понять, какую работу дети делают сами.",
  "Руководитель: давайте просто поставим дашборд и посмотрим.",
].join("\n");

async function runAnalysis(title: string, text: string) {
  const created = await createTranscriptAnalysis({
    title,
    transcript_text: text,
    recipe_id: "transcript_analysis",
    preview_mode: true,
  });
  assert.equal(created.run.status, "awaiting_context_confirmation");
  return confirmContextAndGenerate(created.run.id);
}

test("1. standard short transcript produces the 10-section contract", async () => {
  fs.rmSync(".data-test-scenarios", { recursive: true, force: true });
  const finished = await runAnalysis("Короткая встреча", SHORT);
  assert.equal(finished.status, "succeeded");
  const analysis = finished.output_structured as any;
  assert.equal(analysis.schema, "transcript_analysis");
  assert.ok(analysis.summary);
  assert.ok(analysis.observations.length);
  assert.ok(analysis.quotes.length);
  assert.ok(analysis.interpretations.length);
  assert.ok(analysis.alternative_explanations.length >= 2);
  assert.ok(analysis.unknowns.length);
  assert.ok(analysis.methodology_links.length);
  assert.match(finished.output_markdown || "", /Наблюдения/);
});

test("2. long transcript retrieves methodology for a topic that appears only at the end", async () => {
  const filler = "Обсуждали расписание кабинетов и перенос собрания на следующую неделю. ".repeat(90);
  const ending = "В конце отдельно вернулись к Forge и контуру обнаружения противоречий между принципом и практикой.";
  const text = `${filler}\n${filler}\n${ending}`;
  assert.ok(text.length > 4000);
  const packet = await buildContext({
    task: "Разбор транскрипта: длинная встреча",
    recipe_id: "transcript_analysis",
    preview_mode: true,
    retrieval_text: text,
  });
  assert.ok(
    packet.items.some((item) => item.artifact_id === "37c6dfbb-1c0b-4b8c-aa70-8fef9dadd85f" || /Forge/i.test(item.title)),
    "Forge из опубликованной v0.8 должен попасть в контекст по финальному фрагменту",
  );
  assert.equal(packet.release.code, "TAGIR-METHODOLOGY v0.8");
  assert.equal(packet.release.status, "published");
});

test("3. contradictory statements stay visible as tension, not as a fact", async () => {
  const text = [
    "Директор: методика уже доказала рост успеваемости.",
    "Методист: у нас нет измерений, эффект методики на учеников неизвестен.",
    "Директор: всё равно давайте объявим результат родителям.",
  ].join("\n");
  const finished = await runAnalysis("Противоречивая встреча", text);
  const analysis = finished.output_structured as any;
  assert.ok((analysis.contradictions || []).length >= 1);
  assert.ok(analysis.interpretations.every((item: any) => item.status === "HYPOTHESIS"));
});

test("4. unclear speakers and no decisions become UNKNOWN", async () => {
  const text = "Говорили долго. Кто-то сказал, что надо подумать. Решений не принимали, сроков не называли.";
  const finished = await runAnalysis("Неясные говорящие", text);
  const analysis = finished.output_structured as any;
  assert.equal(analysis.quotes[0].speaker, null);
  assert.equal((analysis.decisions || []).length, 0);
  assert.equal(analysis.next_actions[0].task, "UNKNOWN");
  assert.equal(analysis.next_actions[0].owner, "UNKNOWN");
  assert.equal(analysis.next_actions[0].deadline, "UNKNOWN");
});

test("5. quotes must exist in the source transcript", async () => {
  const finished = await runAnalysis("Проверка цитат", SHORT);
  const analysis = finished.output_structured as any;
  for (const quote of analysis.quotes) {
    assert.ok(SHORT.includes(quote.quote), `цитата отсутствует в исходнике: ${quote.quote}`);
  }
  const fake = validateTranscriptAnalysis(
    {
      ...analysis,
      quotes: [{ quote: "этой фразы в записи нет", speaker: "Никто", fragment: "этой фразы в записи нет" }],
    },
    SHORT,
    new Set((finished.context?.items || []).map((item) => item.artifact_id)),
  );
  assert.equal(fake.ok, false);
});

test("6. retrieval and graph exclude documents outside published v0.8 and superseded items", async () => {
  const repo = await getKnowledgeRepository();
  const release = await repo.getActivePublishedRelease();
  assert.ok(release);
  const allowed = new Set(release!.items.map((item) => item.artifact_id));
  const artifacts = await repo.listArtifacts({ include_content: false });
  const outsider = artifacts.find((item) => !allowed.has(item.id));
  assert.ok(outsider);
  const packet = await buildContext({
    task: "Разбор транскрипта про Forge и двойную субъектность",
    recipe_id: "transcript_analysis",
    preview_mode: true,
    retrieval_text: "В конце встречи обсуждали Forge, двойную субъектность и измерение изменений.",
  });
  for (const item of packet.items) {
    assert.ok(allowed.has(item.artifact_id), `${item.artifact_id} вне v0.8`);
    assert.notEqual(item.approval_status, "superseded");
  }
  const graph = expandGraph({
    seeds: packet.items.slice(0, 2).map((item) => artifacts.find((row) => row.id === item.artifact_id)!).filter(Boolean),
    artifacts,
    relations: [
      ...(await repo.listRelations()),
      {
        id: "rel-out",
        relation_type: "applies",
        from_type: "artifacts",
        from_id: packet.items[0].artifact_id,
        to_type: "artifacts",
        to_id: outsider!.id,
        project_slug: "tagir-methodology",
        notes: "synthetic outside edge",
      },
    ],
    allowTwoHop: true,
    cap: 8,
    allowedIds: allowed,
  });
  assert.ok(graph.hops.every((hop) => allowed.has(hop.artifact.id)));
  assert.ok(!graph.hops.some((hop) => hop.artifact.id === outsider!.id));
});

test("7. missing DEEPSEEK_API_KEY fails without mock fallback", async () => {
  const originalProvider = process.env.TAGIR_PROVIDER;
  const originalKey = process.env.DEEPSEEK_API_KEY;
  process.env.TAGIR_PROVIDER = "deepseek";
  delete process.env.DEEPSEEK_API_KEY;
  try {
    const created = await createTranscriptAnalysis({
      title: "Без ключа",
      transcript_text: SHORT,
      preview_mode: true,
    });
    const finished = await confirmContextAndGenerate(created.run.id);
    assert.equal(finished.status, "failed");
    assert.match(finished.error_summary || "", /DEEPSEEK_API_KEY/);
    assert.notEqual(finished.provider_mode, "mock");
    assert.equal(finished.output_markdown, undefined);
  } finally {
    process.env.TAGIR_PROVIDER = originalProvider;
    if (originalKey) process.env.DEEPSEEK_API_KEY = originalKey;
  }
});

test("8. Supabase connection errors stay explicit", async () => {
  const originalMode = process.env.TAGIR_PERSISTENCE;
  const originalUrl = process.env.DATABASE_URL;
  process.env.TAGIR_PERSISTENCE = "postgres";
  process.env.DATABASE_URL = "postgresql://example.invalid/postgres";
  setSqlClientForTests({
    async query() {
      throw new Error("connect ECONNREFUSED 127.0.0.1:5432");
    },
  });
  try {
    await assert.rejects(() => listRuns(), /ECONNREFUSED|connect/i);
  } finally {
    setSqlClientForTests(null);
    process.env.TAGIR_PERSISTENCE = originalMode || "json";
    if (originalUrl) process.env.DATABASE_URL = originalUrl;
    else delete process.env.DATABASE_URL;
  }
});

test("9. missing migration 0008 returns a clear error", async () => {
  const originalMode = process.env.TAGIR_PERSISTENCE;
  const originalUrl = process.env.DATABASE_URL;
  process.env.TAGIR_PERSISTENCE = "postgres";
  process.env.DATABASE_URL = "postgresql://example.invalid/postgres";
  setSqlClientForTests({
    async query() {
      throw new Error('relation "pavel.transcripts" does not exist');
    },
  });
  try {
    await assert.rejects(() => listAnalyses(), (error: unknown) => {
      assert.ok(error instanceof PersistenceError);
      assert.match((error as Error).message, /0008_transcripts_and_workbench_runs/);
      return true;
    });
  } finally {
    setSqlClientForTests(null);
    process.env.TAGIR_PERSISTENCE = originalMode || "json";
    if (originalUrl) process.env.DATABASE_URL = originalUrl;
    else delete process.env.DATABASE_URL;
  }
});

test("10. results survive a simulated process restart", async () => {
  const created = await createTranscriptAnalysis({
    title: "Перезапуск",
    transcript_text: SHORT,
    preview_mode: true,
  });
  const finished = await confirmContextAndGenerate(created.run.id);
  assert.equal(finished.status, "succeeded");
  const rereadRun = await getRun(finished.id);
  const rereadTranscript = await getTranscript(created.transcript.id);
  const rereadAnalyses = await listAnalyses(created.transcript.id);
  assert.equal(rereadRun?.status, "succeeded");
  assert.equal(rereadTranscript?.title, "Перезапуск");
  assert.equal(rereadAnalyses[0]?.status, "succeeded");
  assert.equal((rereadAnalyses[0]?.output_structured as any).schema, "transcript_analysis");
});
