#!/usr/bin/env node
/**
 * TAGIR Context Builder CLI
 *
 * Compatibility wrapper:
 *   --emit-sql     keeps the original PostgreSQL retrieval query
 *   otherwise      runs Context Builder 2.0 (snapshot by default, postgres if DATABASE_URL is set)
 *
 * Usage:
 *   node services/context-builder/context_builder.mjs --task "..." --type edu_proposal [--emit-sql] [--preview-mode]
 */

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TASK_PROFILES = {
  edu_proposal: {
    description: "Подготовка предложения / презентации для образовательной организации",
    fts_boost: "принцип | роль | ИИ | образовательный | SRL | SDL | Элиф | пилот",
    l2_limit: 4,
    l3_limit: 3,
  },
  meeting_analysis: {
    description: "Анализ расшифровки встречи / интервью по правилам доказательной дисциплины TAGIR",
    fts_boost: "наблюдение | интерпретация | ограничение | субъектность | противоречие | протокол | свидетельство",
    l2_limit: 4,
    l3_limit: 2,
  },
  research: {
    description: "Исследовательская задача с опорой на доказательную карту и противоречия",
    fts_boost: "исследование | свидетельство | противоречие | гипотеза | методология",
    l2_limit: 4,
    l3_limit: 3,
  },
  document_synthesis: {
    description: "Синтез нескольких документов редакции",
    fts_boost: "ядро | методика | кейс | синтез | карта | реестр",
    l2_limit: 5,
    l3_limit: 4,
  },
};

function parseArgs(argv) {
  const out = { type: "edu_proposal", release: "TAGIR-METHODOLOGY v0.8", "emit-sql": false, "preview-mode": false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--emit-sql") { out["emit-sql"] = true; continue; }
    if (a === "--preview-mode") { out["preview-mode"] = true; continue; }
    if (a.startsWith("--")) out[a.slice(2)] = argv[++i];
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

const thisFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === thisFile) {
  const args = parseArgs(process.argv);
  if (!args.task) {
    console.error("Usage: node context_builder.mjs --task <text> --type <edu_proposal|meeting_analysis|research|document_synthesis> [--release <code>] [--emit-sql] [--preview-mode]");
    process.exit(1);
  }
  if (args["emit-sql"]) {
    console.log(buildRetrievalSql({ task: args.task, type: args.type, release: args.release }));
    process.exit(0);
  }
  const root = path.resolve(path.dirname(thisFile), "../..");
  const cliArgs = [
    "tsx",
    "src/server/cli/context.ts",
    "--task", String(args.task),
    "--type", String(args.type),
    "--release", String(args.release),
  ];
  if (args["preview-mode"]) cliArgs.push("--preview-mode");
  const output = execFileSync("npx", cliArgs, { cwd: root, encoding: "utf8", env: process.env });
  process.stdout.write(output);
}
