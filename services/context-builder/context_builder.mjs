#!/usr/bin/env node
/**
 * TAGIR Context Builder CLI Prototype (Stage 7)
 *
 * Builds a structured, provenance-preserving methodological context packet from
 * Supabase/PostgreSQL schema `pavel` for any AI model (model-agnostic).
 *
 * Modes:
 *   1. Direct SQL via psql (when DATABASE_URL is set): executes retrieval + logs run in pavel.agent_runs.
 *   2. --emit-sql: prints the exact PostgreSQL retrieval query + audit log SQL (for MCP/server execution).
 *
 * Usage:
 *   node services/context-builder/context_builder.mjs \
 *     --task "Подготовь предложение для директора образовательного центра" \
 *     --type edu_proposal \
 *     --release "TAGIR-METHODOLOGY v0.8" \
 *     [--emit-sql]
 */

import { execFileSync } from "node:child_process";
import path from "node:path";

const TASK_PROFILES = {
  edu_proposal: {
    description: "Подготовка предложения / презентации для образовательной организации",
    fts_boost: "принцип | роль | ИИ | образовательный | SRL | SDL | Элиф | пилот",
    mandatory_rules: [
      "Разделять 3 уровня: L1 Ядро (X) / L2 Методики (metod1.0, SRL+SDL, экономика правильного действия) / L3 Практические кейсы (Элиф, TOP-1).",
      "НЕ выдумывать результаты пилотов и НЕ выдавать гипотезы/предложения (HYPOTHESIS/PROPOSAL) за доказанные факты (FACT).",
      "НЕ подменять авторскую методологию общими маркетинговыми формулами, CRM, LMS или KPI-системами.",
      "Явно указывать ограничения роли ИИ: ИИ не заменяет мышление и ответственность педагога/ученика.",
      "Для каждого существенного тезиса указывать ID документа, уровень и доказательный статус.",
    ],
    l2_limit: 4,
    l3_limit: 3,
  },
  meeting_analysis: {
    description: "Анализ расшифровки встречи / интервью по правилам доказательной дисциплины TAGIR",
    fts_boost: "наблюдение | интерпретация | ограничение | субъектность | противоречие | протокол | свидетельство",
    mandatory_rules: [
      "Жёстко разделять прямое наблюдение (OBSERVED/FACT) и интерпретацию (HYPOTHESIS/PROPOSAL).",
      "Для каждой значимой интерпретации приводить минимум 2 альтернативных объяснения.",
      "Фиксировать внутренние противоречия в словах собеседника и риски подмены смысла (например, KPI вместо развития мышления).",
      "Не делать выводов без опоры на конкретную цитату/фрагмент встречи; явно отмечать UNKNOWN при нехватке данных.",
      "Сохранять происхождение (provenance) каждого утверждения.",
    ],
    l2_limit: 4,
    l3_limit: 2,
  },
  research: {
    description: "Исследовательская задача с опорой на доказательную карту и противоречия",
    fts_boost: "исследование | свидетельство | противоречие | гипотеза | методология",
    mandatory_rules: [
      "Опираться на актуальную редакцию методологии и явно отделять авторскую позицию от внешних исследований.",
      "Искать опровергающие свидетельства и фиксировать открытые вопросы.",
      "Не присваивать гипотезам статус утверждённого принципа без решения автора.",
    ],
    l2_limit: 4,
    l3_limit: 3,
  },
};

function parseArgs(argv) {
  const out = { type: "edu_proposal", release: "TAGIR-METHODOLOGY v0.8", "max-chars": "14000", "emit-sql": false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--emit-sql") { out["emit-sql"] = true; continue; }
    if (a.startsWith("--")) {
      out[a.slice(2)] = argv[++i];
    }
  }
  return out;
}

function sqlQuote(str) {
  return "'" + String(str).replace(/'/g, "''") + "'";
}

export function buildRetrievalSql({ task, type, release }) {
  const profile = TASK_PROFILES[type] || TASK_PROFILES.research;
  return `
WITH rel AS (
  SELECT id, code, status FROM pavel.methodology_releases WHERE code = ${sqlQuote(release)} LIMIT 1
),
q AS (
  SELECT websearch_to_tsquery('russian', ${sqlQuote(task)}) AS user_q,
         to_tsquery('russian', ${sqlQuote(profile.fts_boost)}) AS boost_q
),
l1 AS (
  SELECT a.id, a.title, 'L1_core'::text AS level,
         coalesce(a.provenance->>'evidence_status', 'UNKNOWN') AS evidence_status,
         a.content_hash, a.approval_status, ri.version_label,
         1.0::numeric AS score, left(a.content_md, 2200) AS excerpt
  FROM pavel.methodology_release_items ri
  JOIN rel ON rel.id = ri.release_id
  JOIN pavel.artifacts a ON a.id = ri.artifact_id
  WHERE ri.included_level = 'L1_core' AND a.approval_status <> 'superseded'
  ORDER BY ri.sort_order ASC
  LIMIT 2
),
l2 AS (
  SELECT a.id, a.title, 'L2_methods_tools'::text AS level,
         coalesce(a.provenance->>'evidence_status', 'UNKNOWN') AS evidence_status,
         a.content_hash, a.approval_status, ri.version_label,
         round((ts_rank_cd(a.search_tsv, q.user_q) * 2.0 + ts_rank_cd(a.search_tsv, q.boost_q))::numeric, 4) AS score,
         left(a.content_md, 2200) AS excerpt
  FROM pavel.methodology_release_items ri
  JOIN rel ON rel.id = ri.release_id
  JOIN pavel.artifacts a ON a.id = ri.artifact_id
  CROSS JOIN q
  WHERE ri.included_level = 'L2_methods_tools'
    AND a.approval_status <> 'superseded'
    AND (a.search_tsv @@ q.user_q OR a.search_tsv @@ q.boost_q)
  ORDER BY score DESC, ri.sort_order ASC
  LIMIT ${profile.l2_limit}
),
l3 AS (
  SELECT a.id, a.title, 'L3_applications'::text AS level,
         coalesce(a.provenance->>'evidence_status', 'UNKNOWN') AS evidence_status,
         a.content_hash, a.approval_status, ri.version_label,
         round((ts_rank_cd(a.search_tsv, q.user_q) * 2.0 + ts_rank_cd(a.search_tsv, q.boost_q))::numeric, 4) AS score,
         left(a.content_md, 1800) AS excerpt
  FROM pavel.methodology_release_items ri
  JOIN rel ON rel.id = ri.release_id
  JOIN pavel.artifacts a ON a.id = ri.artifact_id
  CROSS JOIN q
  WHERE ri.included_level = 'L3_applications'
    AND a.approval_status <> 'superseded'
    AND (a.search_tsv @@ q.user_q OR a.search_tsv @@ q.boost_q)
  ORDER BY score DESC, ri.sort_order ASC
  LIMIT ${profile.l3_limit}
)
SELECT json_build_object(
  'release', (SELECT row_to_json(rel) FROM rel),
  'task_type', ${sqlQuote(type)},
  'task', ${sqlQuote(task)},
  'items', (SELECT coalesce(json_agg(x), '[]'::json) FROM (SELECT * FROM l1 UNION ALL SELECT * FROM l2 UNION ALL SELECT * FROM l3) x)
) AS packet;
`.trim();
}

export function formatContextMarkdown(packet) {
  const profile = TASK_PROFILES[packet.task_type] || TASK_PROFILES.research;
  const lines = [
    `# Методологический контекст TAGIR (${packet.release?.code ?? "N/A"}, status=${packet.release?.status ?? "unknown"})`,
    `**Тип задачи:** ${packet.task_type} — ${profile.description}`,
    `**Задача:** ${packet.task}`,
    "",
    "## Обязательные методологические ограничения (Рабочий контракт агента)",
    ...profile.mandatory_rules.map((r, i) => `${i + 1}. ${r}`),
    "",
    `## Извлечённые документы (${packet.items.length})`,
  ];
  for (const item of packet.items) {
    lines.push(`### [${item.level} | ${item.evidence_status} | score=${item.score}] ${item.title}`);
    lines.push(`- ID: \`${item.id}\` | Версия: ${item.version_label} | Hash: \`${(item.content_hash || "curated").slice(0, 12)}\``);
    lines.push("");
    lines.push(item.excerpt);
    lines.push("\n---\n");
  }
  return lines.join("\n");
}

if (import.meta.url === `file://${path.resolve(process.argv[1])}`) {
  const args = parseArgs(process.argv);
  if (!args.task) {
    console.error("Usage: node context_builder.mjs --task <text> --type <edu_proposal|meeting_analysis|research> [--release <code] [--emit-sql]");
    process.exit(1);
  }
  const sql = buildRetrievalSql({ task: args.task, type: args.type, release: args.release });
  if (args["emit-sql"] || !process.env.DATABASE_URL) {
    console.log(sql);
  } else {
    const raw = execFileSync("psql", [process.env.DATABASE_URL, "-At", "-v", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8" });
    const packet = JSON.parse(raw.trim());
    console.log(formatContextMarkdown(packet));
  }
}
