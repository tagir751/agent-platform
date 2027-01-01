import { getKnowledgeRepository } from "../knowledge";
import { getRecipe } from "../recipes/loader";
import { expandGraph } from "../retrieval/graph";
import { isSuperseded, scoreArtifactAcrossSegments, selectByLevel } from "../retrieval/search";
import { retrievalCorpus } from "../retrieval/segments";
import type {
  ArtifactRecord,
  ContextItem,
  ContextPacket,
  RetrievalMode,
  TaskType,
} from "../types";
import { STAGE0_CORE } from "./core";
import { assertRecipeAllowed, assertReleaseAllowed } from "./release-guard";
import { routeTask } from "./routing";

export interface BuildContextInput {
  task: string;
  task_type?: string | null;
  recipe_id?: string | null;
  project_slug?: string | null;
  release_code?: string | null;
  preview_mode?: boolean;
  retrieval_mode?: RetrievalMode | null;
  included_ids?: string[] | null;
  retrieval_text?: string | null;
}

function approxTokens(chars: number): number {
  return Math.ceil(chars / 4);
}

function sourceLabel(artifact: ArtifactRecord): string {
  if (artifact.repo && artifact.path) return `${artifact.repo}/${artifact.path}`;
  if (artifact.canonical_url) return artifact.canonical_url;
  return artifact.project_slug;
}

function summarize(artifact: ArtifactRecord): string {
  const text = (artifact.description || artifact.content_md || artifact.title).replace(/\s+/g, " ").trim();
  return text.slice(0, 280);
}

function toItem(
  artifact: ArtifactRecord,
  why: string,
  mode: RetrievalMode,
  hop: number,
  relationPath: string[],
  excerpt?: string,
): ContextItem {
  const body = excerpt ?? "";
  return {
    artifact_id: artifact.id,
    title: artifact.title,
    level: artifact.level,
    evidence_status: artifact.evidence_status,
    approval_status: artifact.approval_status,
    version_label: artifact.version_label,
    content_hash: artifact.content_hash,
    source: sourceLabel(artifact),
    summary: summarize(artifact),
    why_included: why,
    retrieval_mode: mode,
    hop,
    relation_path: relationPath,
    included: true,
    excerpt: body || undefined,
    char_count: body.length,
    token_estimate_approx: approxTokens(body.length),
  };
}

export async function buildContext(input: BuildContextInput): Promise<ContextPacket> {
  const previewMode = Boolean(input.preview_mode);
  const repo = await getKnowledgeRepository();
  const routing = routeTask(input.task, input.recipe_id || input.task_type || "auto");
  const recipe = assertRecipeAllowed(
    input.recipe_id ? getRecipe(input.recipe_id) : routing.recipe,
    previewMode,
  );

  const release =
    (input.release_code ? await repo.getRelease(input.release_code) : null) ||
    (await repo.getActivePublishedRelease());
  const allowedRelease = assertReleaseAllowed(release, previewMode);

  const mode: RetrievalMode =
    input.retrieval_mode || recipe.retrieval_modes[0] || "graph_augmented";

  const artifacts = (await repo.listArtifacts({ include_content: true })).filter((item) => !isSuperseded(item));
  const relations = await repo.listRelations();
  const corpus = retrievalCorpus(input.task, input.retrieval_text);
  const selected = selectByLevel(artifacts, allowedRelease, corpus, recipe.task_type, mode);
  const releaseIds = new Set(allowedRelease.items.map((item) => item.artifact_id));

  const budgetChars = recipe.context_budget_chars;
  const graph =
    mode === "direct"
      ? { hops: [], edges: [], capped: false }
      : expandGraph({
          seeds: selected,
          artifacts,
          relations,
          allowTwoHop: mode === "graph_augmented" || mode === "global_synthesis",
          cap: 8,
          allowedIds: releaseIds,
        });

  const toc: ContextItem[] = [];
  for (const artifact of selected) {
    const scored = scoreArtifactAcrossSegments(artifact, corpus, recipe.task_type);
    toc.push(
      toItem(
        artifact,
        artifact.level === "L1_core"
          ? "L1 ядро всегда входит в контекст выбранной редакции."
          : `Отобран на стадии TOC по релевантности полному тексту записи (score=${scored.score.toFixed(1)}, сегмент ${scored.segment}) и уровню ${artifact.level}. Источник: ${sourceLabel(artifact)}.`,
        mode,
        0,
        [],
      ),
    );
  }
  for (const hop of graph.hops) {
    toc.push(
      toItem(
        hop.artifact,
        `Добавлен графовым обходом ${hop.hop}-hop по связи ${hop.relation_type} от ${hop.from_id}. Документ входит в редакцию ${allowedRelease.code}. Источник: ${sourceLabel(hop.artifact)}.`,
        mode,
        hop.hop,
        hop.path,
      ),
    );
  }

  const includeSet = input.included_ids?.length ? new Set(input.included_ids) : null;
  const expanded: ContextItem[] = [];
  let used = STAGE0_CORE.length + recipe.body.length;
  const seen = new Set<string>();

  for (const card of toc) {
    if (seen.has(card.artifact_id)) continue;
    seen.add(card.artifact_id);
    const artifact = artifacts.find((item) => item.id === card.artifact_id);
    if (!artifact) continue;
    const forcedOff = includeSet ? !includeSet.has(card.artifact_id) : false;
    const raw = artifact.content_md || artifact.description || artifact.title;
    const remaining = Math.max(0, budgetChars - used);
    const excerpt = raw.slice(0, Math.min(2200, remaining));
    const item = toItem(artifact, card.why_included, mode, card.hop, card.relation_path, excerpt);
    item.included = !forcedOff && excerpt.length > 0;
    if (item.included) {
      used += excerpt.length;
      expanded.push(item);
    } else {
      item.why_included = forcedOff
        ? "Исключён оператором на инспекторе контекста."
        : "Не раскрыт: исчерпан бюджет контекста рецепта.";
      expanded.push(item);
    }
  }

  const included = expanded.filter((item) => item.included);
  const packet: ContextPacket = {
    release: {
      id: allowedRelease.id,
      code: allowedRelease.code,
      status: allowedRelease.status,
      approved_by: allowedRelease.approved_by,
      preview_mode: previewMode,
    },
    recipe: {
      recipe_id: recipe.recipe_id,
      version: recipe.version,
      status: recipe.status,
      task_type: recipe.task_type,
    },
    task: input.task,
    task_type: recipe.task_type,
    project_slug: input.project_slug ?? null,
    preview_mode: previewMode,
    knowledge_mode: repo.mode,
    stages: {
      stage0_core: STAGE0_CORE,
      stage1_routing: {
        task_type: routing.task_type,
        recipe_id: recipe.recipe_id,
        reasons: routing.reasons,
        keywords: routing.keywords,
      },
      stage2_toc: toc,
      stage3_expanded: expanded,
    },
    items: included,
    budget: {
      chars_used: used,
      chars_limit: budgetChars,
      tokens_approx: approxTokens(used),
      tokens_limit_approx: recipe.context_budget_tokens_approx,
      label: "Приблизительная оценка: 1 токен ≈ 4 символа. Это оценка, не измерение токенизатора модели.",
    },
    graph: {
      hops_used: graph.hops.reduce((max, hop) => Math.max(max, hop.hop), 0),
      edges: graph.edges,
      capped: graph.capped,
    },
    markdown: "",
  };
  packet.markdown = formatContextMarkdown(packet);
  return packet;
}

export function formatContextMarkdown(packet: ContextPacket): string {
  const lines = [
    `# Контекст TAGIR`,
    `Редакция: ${packet.release.code} (${packet.release.status}${packet.preview_mode ? ", preview_mode" : ""})`,
    `Рецепт: ${packet.recipe.recipe_id} v${packet.recipe.version} (${packet.recipe.status})`,
    `Задача: ${packet.task}`,
    `Режим знаний: ${packet.knowledge_mode}`,
    "",
    packet.stages.stage0_core,
    "",
    "## Маршрутизация",
    ...packet.stages.stage1_routing.reasons.map((reason) => `- ${reason}`),
    "",
    `## Документы (${packet.items.length})`,
  ];
  for (const item of packet.items) {
    lines.push(`### [${item.level} | ${item.evidence_status}] ${item.title}`);
    lines.push(`- ID: ${item.artifact_id}`);
    lines.push(`- Почему включён: ${item.why_included}`);
    lines.push(`- Уровень: ${item.level}`);
    lines.push(`- Доказательный статус: ${item.evidence_status}`);
    lines.push(`- Источник: ${item.source}`);
    lines.push(`- Hash: ${item.content_hash || "UNKNOWN"}`);
    lines.push("");
    lines.push(item.excerpt || item.summary);
    lines.push("");
  }
  lines.push(`Бюджет: ${packet.budget.chars_used}/${packet.budget.chars_limit} символов, ≈${packet.budget.tokens_approx} токенов.`);
  return lines.join("\n");
}

export function detectContradictions(artifacts: ArtifactRecord[]): Array<{ left: string; right: string; detail: string }> {
  const findings: Array<{ left: string; right: string; detail: string }> = [];
  const contradictionsDoc = artifacts.find((item) => /contradiction|противореч/i.test(`${item.title} ${item.path || ""}`));
  const evidenceDoc = artifacts.find((item) => /evidence_register|реестр свидетельств/i.test(`${item.title} ${item.path || ""}`));
  if (contradictionsDoc && evidenceDoc) {
    findings.push({
      left: contradictionsDoc.id,
      right: evidenceDoc.id,
      detail:
        "Документ CONTRADICTIONS фиксирует слабые места и приглашение к опровержению, а реестр свидетельств отдельно помечает неизмеренный эффект методики как UNKNOWN. Эти линии нельзя склеивать в доказанный результат.",
    });
  }
  for (const left of artifacts) {
    for (const right of artifacts) {
      if (left.id >= right.id) continue;
      const a = `${left.content_md || ""} ${left.description || ""}`;
      const b = `${right.content_md || ""} ${right.description || ""}`;
      const leftUnknown = /эффект методики на учеников измерен\s*\|\s*UNKNOWN/i.test(a) || /эффект методики на учеников измерен/i.test(a) && /UNKNOWN/.test(a);
      const rightUnknown = /эффект методики на учеников измерен\s*\|\s*UNKNOWN/i.test(b) || /эффект методики на учеников измерен/i.test(b) && /UNKNOWN/.test(b);
      const leftClaim = /эффект методики доказан|успеваемость выросла на \d+%/i.test(a);
      const rightClaim = /эффект методики доказан|успеваемость выросла на \d+%/i.test(b);
      if ((leftUnknown && rightClaim) || (rightUnknown && leftClaim)) {
        findings.push({
          left: left.id,
          right: right.id,
          detail: "Один документ фиксирует отсутствие измерения эффекта, другой утверждает доказанный рост.",
        });
      }
    }
  }
  return findings;
}
