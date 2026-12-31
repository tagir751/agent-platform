#!/usr/bin/env node
/**
 * Idempotent full-text methodology importer for pavel-lab (schema: pavel).
 *
 * Reads a fetched manifest snapshot (with SHA-256 content_hash per file) and emits
 * idempotent SQL batches that:
 *   1. Match existing artifacts by (provenance->>'repo', provenance->>'branch', provenance->>'path').
 *   2. Skip unchanged documents (same content_hash) -> safe to re-run indefinitely.
 *   3. Never overwrite approved/published artifacts: creates a new version linked via supersedes_artifact_id.
 *   4. Ensures a based_on relation in pavel.relations from every imported artifact to its repository source.
 *   5. Strictly rejects any entry classified as excluded_pii.
 *
 * Usage:
 *   node scripts/import/import_manifest.mjs \
 *     --snapshot knowledge/snapshots/stage5_fetched_docs.json \
 *     --lookup /tmp/pavel_lookup.json \
 *     --out-dir /tmp/pavel_import_batches \
 *     --batch-size 25
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 2) {
    args[argv[i].replace(/^--/, "")] = argv[i + 1];
  }
  return args;
}

function inferEvidenceStatus(doc) {
  const p = doc.path.toLowerCase();
  if (!doc.merged) return "HYPOTHESIS";
  if (doc.repo === "trener") {
    if (p.includes("evidence") || p.includes("decisions")) return "OBSERVED";
    return "HYPOTHESIS";
  }
  if (doc.repo === "ELIFmetod") return "OBSERVED";
  if (p.includes("evidence") || p.includes("audit") || p.includes("proof_bank") || p.includes("decisions") || p.includes("meeting") || p.includes("conversation")) {
    return "OBSERVED";
  }
  if (p.includes("hypothesis") || p.includes("experiments")) return "HYPOTHESIS";
  return "PROPOSAL";
}

function inferArtifactType(doc) {
  if (doc.target_project === "tagir-trajectory") return "fulltext_trajectory";
  if (doc.methodology_level === "L1_core") return "fulltext_core";
  if (doc.methodology_level === "L2_methods_tools") return "fulltext_methodology";
  return "fulltext_case";
}

const args = parseArgs(process.argv);
const snapshotPath = args.snapshot || "knowledge/snapshots/stage5_fetched_docs.json";
const lookupPath = args.lookup;
const outDir = args["out-dir"] || "/tmp/pavel_import_batches";
const batchSize = Number(args["batch-size"] || 25);

const docs = JSON.parse(fs.readFileSync(snapshotPath, "utf8"));
const lookup = JSON.parse(fs.readFileSync(lookupPath, "utf8"));

const projBySlug = Object.fromEntries(lookup.projects.map((p) => [p.slug, p.id]));
const wsByKey = Object.fromEntries(
  lookup.workstreams.map((w) => [`${w.project_id}:${w.slug}`, w.id])
);
const sourceByProjRepo = {};
for (const s of lookup.sources) {
  if (!s.repository) continue;
  const key = `${s.project_id}:${s.repository}`;
  if (!sourceByProjRepo[key]) sourceByProjRepo[key] = s.id;
}

// Guard: never allow excluded_pii
const pii = docs.filter((d) => d.classification === "excluded_pii");
if (pii.length > 0) {
  throw new Error(`Refusing to import ${pii.length} excluded_pii documents!`);
}

fs.mkdirSync(outDir, { recursive: true });

// Disambiguate duplicate extracted titles
const titleCounts = {};
for (const d of docs) {
  const t = d.extracted_title || d.path;
  titleCounts[t] = (titleCounts[t] || 0) + 1;
}

const importedAt = new Date().toISOString();
const prepared = docs.map((d) => {
  const projId = projBySlug[d.target_project];
  if (!projId) throw new Error(`Unknown project: ${d.target_project}`);
  const wsId = wsByKey[`${projId}:${d.target_workstream}`] || null;
  const fullRepo = `tagir751/${d.repo}`;
  const contentHash =
    d.content_hash || crypto.createHash("sha256").update(d.content_md || "", "utf8").digest("hex");
  const baseTitle = d.extracted_title || path.basename(d.path, ".md");
  const title = titleCounts[baseTitle] > 1 ? `${baseTitle} [${d.repo}/${d.path}]` : baseTitle;
  const evidenceStatus = inferEvidenceStatus(d);

  return {
    project_id: projId,
    workstream_id: wsId,
    repo_full: fullRepo,
    branch: d.branch,
    path: d.path,
    commit_sha: d.commit_sha,
    merged: Boolean(d.merged),
    pr_number: d.pr_number ?? null,
    title,
    artifact_type: inferArtifactType(d),
    status: d.merged ? "active" : "proposed",
    approval_status: d.merged ? "draft" : "proposed",
    content_hash: contentHash,
    content_md: d.content_md,
    provenance: {
      repo: fullRepo,
      branch: d.branch,
      path: d.path,
      commit_sha: d.commit_sha,
      merged: Boolean(d.merged),
      ...(d.pr_number ? { pr_number: d.pr_number } : {}),
      methodology_level: d.methodology_level,
      evidence_status: evidenceStatus,
      imported_at: importedAt,
      importer: "scripts/import/import_manifest.mjs",
    },
  };
});

const batches = [];
for (let i = 0; i < prepared.length; i += batchSize) {
  const slice = prepared.slice(i, i + batchSize);
  const tag = `$pavel_imp_${i}$`;
  const jsonPayload = JSON.stringify(slice);
  if (jsonPayload.includes(tag)) throw new Error("Dollar tag collision");

  const sql = `
DO $$
DECLARE
  v_doc jsonb;
  v_existing record;
  v_art_id uuid;
  v_src_id uuid;
  v_inserted int := 0;
  v_skipped int := 0;
  v_updated int := 0;
  v_versioned int := 0;
  v_rels int := 0;
BEGIN
  FOR v_doc IN SELECT * FROM jsonb_array_elements(${tag}${jsonPayload}${tag}::jsonb)
  LOOP
    -- Find existing non-superseded artifact by (repo, branch, path)
    SELECT id, content_hash, approval_status
    INTO v_existing
    FROM pavel.artifacts
    WHERE provenance->>'repo' = v_doc->>'repo_full'
      AND provenance->>'branch' = v_doc->>'branch'
      AND provenance->>'path' = v_doc->>'path'
      AND approval_status <> 'superseded'
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_existing.id IS NOT NULL AND v_existing.content_hash = v_doc->>'content_hash' THEN
      v_art_id := v_existing.id;
      v_skipped := v_skipped + 1;
    ELSIF v_existing.id IS NOT NULL AND v_existing.approval_status = 'approved' THEN
      -- Never overwrite an approved/published artifact: create a superseding version
      UPDATE pavel.artifacts SET approval_status = 'superseded', status = 'superseded' WHERE id = v_existing.id;
      INSERT INTO pavel.artifacts (
        project_id, workstream_id, artifact_type, title, content_md, status,
        approval_status, content_hash, source_commit_sha, supersedes_artifact_id, provenance
      ) VALUES (
        (v_doc->>'project_id')::uuid,
        NULLIF(v_doc->>'workstream_id', '')::uuid,
        v_doc->>'artifact_type',
        v_doc->>'title',
        v_doc->>'content_md',
        v_doc->>'status',
        v_doc->>'approval_status',
        v_doc->>'content_hash',
        v_doc->>'commit_sha',
        v_existing.id,
        v_doc->'provenance'
      ) RETURNING id INTO v_art_id;
      v_versioned := v_versioned + 1;
    ELSIF v_existing.id IS NOT NULL THEN
      UPDATE pavel.artifacts
      SET title = v_doc->>'title',
          content_md = v_doc->>'content_md',
          content_hash = v_doc->>'content_hash',
          source_commit_sha = v_doc->>'commit_sha',
          provenance = v_doc->'provenance'
      WHERE id = v_existing.id;
      v_art_id := v_existing.id;
      v_updated := v_updated + 1;
    ELSE
      INSERT INTO pavel.artifacts (
        project_id, workstream_id, artifact_type, title, content_md, status,
        approval_status, content_hash, source_commit_sha, provenance
      ) VALUES (
        (v_doc->>'project_id')::uuid,
        NULLIF(v_doc->>'workstream_id', '')::uuid,
        v_doc->>'artifact_type',
        v_doc->>'title',
        v_doc->>'content_md',
        v_doc->>'status',
        v_doc->>'approval_status',
        v_doc->>'content_hash',
        v_doc->>'commit_sha',
        v_doc->'provenance'
      ) RETURNING id INTO v_art_id;
      v_inserted := v_inserted + 1;
    END IF;

    -- Resolve repository source in the same project (fallback to any project)
    SELECT id INTO v_src_id
    FROM pavel.sources
    WHERE project_id = (v_doc->>'project_id')::uuid
      AND (repository = v_doc->>'repo_full' OR repository LIKE '%' || (v_doc->>'repo_full') || '%')
    ORDER BY (repository = v_doc->>'repo_full') DESC, created_at ASC
    LIMIT 1;

    IF v_src_id IS NULL THEN
      SELECT id INTO v_src_id
      FROM pavel.sources
      WHERE repository = v_doc->>'repo_full' OR repository LIKE '%' || (v_doc->>'repo_full') || '%'
      ORDER BY (repository = v_doc->>'repo_full') DESC, created_at ASC
      LIMIT 1;
    END IF;

    IF v_src_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM pavel.relations
        WHERE from_type = 'artifacts' AND from_id = v_art_id
          AND to_type = 'sources' AND to_id = v_src_id
          AND relation_type = 'based_on'
      ) THEN
        INSERT INTO pavel.relations (project_id, from_type, from_id, to_type, to_id, relation_type, notes)
        VALUES (
          (v_doc->>'project_id')::uuid,
          'artifacts', v_art_id,
          'sources', v_src_id,
          'based_on',
          'Full-text import from ' || (v_doc->>'repo_full') || ':' || (v_doc->>'path')
        );
        v_rels := v_rels + 1;
      END IF;
    END IF;
  END LOOP;
  RAISE NOTICE 'Batch %: inserted=%, skipped=%, updated=%, versioned=%, rels=%', ${i}, v_inserted, v_skipped, v_updated, v_versioned, v_rels;
END $$;
`;
  const outPath = path.join(outDir, `batch_${String(batches.length + 1).padStart(2, "0")}.sql`);
  fs.writeFileSync(outPath, sql, "utf8");
  batches.push({ file: outPath, count: slice.length, bytes: Buffer.byteLength(sql, "utf8") });
}

console.log(JSON.stringify({ total_docs: prepared.length, batches }));
