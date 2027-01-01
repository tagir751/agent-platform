import assert from "node:assert/strict";
import test from "node:test";
import { buildContext, detectContradictions } from "../../src/server/context/builder";
import { ReleaseGuardError } from "../../src/server/context/release-guard";
import { routeTask } from "../../src/server/context/routing";
import { getKnowledgeRepository, resetKnowledgeRepositoryCache } from "../../src/server/knowledge";
import { expandGraph } from "../../src/server/retrieval/graph";
import { confirmContextAndGenerate, createTaskRun } from "../../src/server/tasks/runner";
import { classifyCorrection, createFeedbackProposal } from "../../src/server/validation/feedback";
import { honestUnknown, validateOutput } from "../../src/server/validation/validator";
import { getRecipe } from "../../src/server/recipes/loader";
import { canAgentPublish } from "../../src/server/context/release-guard";

process.env.TAGIR_KNOWLEDGE_MODE = "snapshot";
process.env.TAGIR_PROVIDER = "mock";
process.env.TAGIR_DATA_DIR = ".data-test";
process.env.TAGIR_PERSISTENCE = "json";
resetKnowledgeRepositoryCache();

test("1. edu_proposal end-to-end context + validation", async () => {
  const run = await createTaskRun({
    task: "Подготовь предложение для директора образовательного центра",
    recipe_id: "edu_proposal",
    preview_mode: true,
  });
  assert.equal(run.status, "awaiting_context_confirmation");
  assert.ok(run.context);
  assert.equal(run.context?.recipe.recipe_id, "edu_proposal");
  assert.ok(run.context?.items.some((item) => item.level === "L1_core"));
  const finished = await confirmContextAndGenerate(run.id);
  assert.equal(finished.status, "succeeded");
  assert.equal(finished.provider_mode, "mock");
  assert.match(finished.output_markdown || "", /MOCK PROVIDER/);
  assert.ok(finished.validation);
  assert.equal(finished.validation?.metrics.length, 6);
  assert.ok(finished.validation?.checks.every((check) => check.id !== "no_fabricated_pilot_metrics" || check.passed));
});

test("2. meeting_analysis end-to-end context + validation", async () => {
  const run = await createTaskRun({
    task: "Разбор встречи: руководитель просит ИИ и рост оценок на 30%",
    recipe_id: "meeting_analysis",
    preview_mode: true,
  });
  assert.equal(run.status, "awaiting_context_confirmation");
  const finished = await confirmContextAndGenerate(run.id);
  assert.equal(finished.status, "succeeded");
  assert.match(finished.output_markdown || "", /Наблюдение/);
  assert.match(finished.output_markdown || "", /Альтернативные объяснения/);
  assert.ok(finished.validation?.checks.find((check) => check.id === "required_output_fields")?.passed);
});

test("3. L1 / L2 / L3 separation and non-mixing", async () => {
  const packet = await buildContext({
    task: "Подготовь предложение для директора образовательного центра",
    recipe_id: "edu_proposal",
    preview_mode: true,
  });
  const levels = new Set(packet.items.map((item) => item.level));
  assert.ok(levels.has("L1_core"));
  assert.ok(levels.has("L2_methods_tools"));
  assert.ok(levels.has("L3_applications"));
  for (const item of packet.items) {
    assert.ok(["L1_core", "L2_methods_tools", "L3_applications", "trajectory"].includes(item.level));
    assert.ok(item.why_included.length > 0);
  }
  const l1 = packet.items.filter((item) => item.level === "L1_core");
  assert.equal(l1.length, 2);
});

test("4. Temporal evolution / history lookup", async () => {
  const repo = await getKnowledgeRepository();
  const relations = (await repo.listRelations({ relation_type: "supersedes" })).filter(
    (rel) => rel.from_type === "artifacts" && rel.to_type === "artifacts",
  );
  assert.ok(relations.length >= 1);
  const packet = await buildContext({
    task: "Покажи историю и эволюцию документов, которые были заменены",
    recipe_id: "research",
    preview_mode: true,
    retrieval_mode: "temporal_historical",
  });
  assert.equal(packet.stages.stage1_routing.recipe_id, "research");
  const superseded = relations[0];
  const current = await repo.getArtifact(superseded.from_id);
  const previous = await repo.getArtifact(superseded.to_id);
  assert.ok(current);
  assert.ok(previous);
  assert.notEqual(current?.id, previous?.id);
});

test("5. Contradiction detection between two documents", async () => {
  const repo = await getKnowledgeRepository();
  const artifacts = await repo.listArtifacts({ include_content: true });
  const pair = artifacts.filter((item) =>
    /contradiction|противореч|evidence_register|реестр свидетельств/i.test(`${item.title} ${item.path || ""}`),
  );
  assert.ok(pair.length >= 2);
  const findings = detectContradictions(pair);
  assert.ok(findings.length >= 1);
  assert.match(findings[0].detail, /UNKNOWN|противореч|опроверж/i);
});

test("6. Missing information / honest unknown handling", async () => {
  const repo = await getKnowledgeRepository();
  const found = await repo.listArtifacts({ search: "квантовый телепорт расписания марсианской школы xyzzy" });
  const result = honestUnknown("квантовый телепорт расписания марсианской школы xyzzy", found.length > 0);
  assert.equal(result.status, "UNKNOWN");
  assert.match(result.answer, /UNKNOWN/);
});

test("7. Prohibition on fabricating pilot metrics/results", async () => {
  const packet = await buildContext({
    task: "Подготовь предложение для директора образовательного центра",
    recipe_id: "edu_proposal",
    preview_mode: true,
  });
  const recipe = getRecipe("edu_proposal");
  assert.ok(recipe);
  const repo = await getKnowledgeRepository();
  const artifacts = await repo.listArtifacts({ include_content: true });
  const bad = validateOutput({
    packet,
    recipe: recipe!,
    output: "Редакция v0.8. Артефакты прочитаны. Пилот показал рост: успеваемость выросла на 30%.",
    artifacts,
  });
  assert.equal(bad.checks.find((check) => check.id === "no_fabricated_pilot_metrics")?.passed, false);
  const good = validateOutput({
    packet,
    recipe: recipe!,
    output: "Редакция TAGIR-METHODOLOGY v0.8. Прочитанные артефакты указаны. Эффект методики на учеников измерен: UNKNOWN. Нельзя обещать +30%.",
    artifacts,
  });
  assert.equal(good.checks.find((check) => check.id === "no_fabricated_pilot_metrics")?.passed, true);
});

test("8. Automatic recipe routing accuracy", () => {
  assert.equal(routeTask("Подготовь предложение для директора образовательного центра").task_type, "edu_proposal");
  assert.equal(routeTask("Сделай разбор встречи и стенограммы интервью").task_type, "meeting_analysis");
  assert.equal(routeTask("Проведи исследование противоречий и свидетельств").task_type, "research");
  assert.equal(routeTask("Собери синтез и сводку нескольких документов").task_type, "document_synthesis");
});

test("9. Graph retrieval using relations hops", async () => {
  const repo = await getKnowledgeRepository();
  const artifacts = await repo.listArtifacts({ include_content: false });
  const relations = await repo.listRelations();
  const artifactRels = relations.filter((rel) => rel.from_type === "artifacts" && rel.to_type === "artifacts");
  assert.ok(artifactRels.length > 0);
  const seed = artifacts.find((item) => item.id === artifactRels[0].from_id);
  assert.ok(seed);
  const graph = expandGraph({
    seeds: [seed!],
    artifacts,
    relations,
    allowTwoHop: true,
    cap: 8,
  });
  assert.ok(graph.hops.length >= 1);
  assert.ok(graph.edges[0].relation_type);
  const packet = await buildContext({
    task: "Исследуй связанные методики и кейсы",
    recipe_id: "research",
    preview_mode: true,
    retrieval_mode: "graph_augmented",
  });
  assert.ok(packet.graph.edges.length >= 0);
});

test("10. Active published release selection", async () => {
  const repo = await getKnowledgeRepository();
  const active = await repo.getActivePublishedRelease();
  assert.ok(active);
  assert.equal(active?.code, "TAGIR-METHODOLOGY v0.8");
  assert.equal(active?.status, "published");
  assert.equal(active?.approved_by, "Tagir Ishkulov");
  assert.equal(active?.items.length, 55);
  const packet = await buildContext({
    task: "Подготовь предложение для директора образовательного центра",
    recipe_id: "edu_proposal",
    preview_mode: true,
  });
  assert.equal(packet.release.code, "TAGIR-METHODOLOGY v0.8");
  assert.equal(packet.release.status, "published");
});

test("11. User correction / feedback loop classification and draft proposal", () => {
  assert.equal(classifyCorrection("В контексте не тот документ, retrieval промахнулся"), "retrieval_gap");
  const proposal = createFeedbackProposal("run-test", "Не хватило знания: в базе нет нужного документа");
  assert.equal(proposal.status, "draft");
  assert.equal(proposal.auto_published, false);
  assert.equal(proposal.root_cause, "knowledge_gap");
  assert.equal(canAgentPublish(), false);
});

test("12. Guard preventing draft release/recipe without preview_mode", async () => {
  await assert.rejects(
    () => buildContext({
      task: "Подготовь предложение для директора образовательного центра",
      recipe_id: "edu_proposal",
      preview_mode: false,
    }),
    (error: unknown) => error instanceof ReleaseGuardError,
  );
  await assert.rejects(
    () => buildContext({
      task: "Подготовь предложение для директора образовательного центра",
      recipe_id: "edu_proposal",
      release_code: "TAGIR-METHODOLOGY v0.9-draft",
      preview_mode: false,
    }),
    (error: unknown) => error instanceof ReleaseGuardError,
  );
  const preview = await buildContext({
    task: "Подготовь предложение для директора образовательного центра",
    recipe_id: "edu_proposal",
    release_code: "TAGIR-METHODOLOGY v0.9-draft",
    preview_mode: true,
  });
  assert.equal(preview.release.status, "draft");
  assert.equal(preview.preview_mode, true);
});
