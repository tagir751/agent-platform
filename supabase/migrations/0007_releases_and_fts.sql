-- 0007_releases_and_fts.sql
-- Project: pavel-lab (schema: pavel)
-- Purpose: Methodology release management, artifact versioning metadata,
--          Russian full-text search (GIN tsvector), and Context Builder logging in agent_runs.
-- Note: Non-destructive migration. Does NOT install pgvector. All functions are SECURITY INVOKER.

BEGIN;

-- 1. Methodology releases (published/draft editions, e.g. TAGIR-METHODOLOGY v0.8)
CREATE TABLE IF NOT EXISTS pavel.methodology_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  approved_by text,
  changelog text,
  notes text,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT methodology_releases_status_check
    CHECK (status IN ('draft', 'published', 'superseded', 'archived')),
  CONSTRAINT methodology_releases_published_requires_approval_check
    CHECK (status <> 'published' OR (published_at IS NOT NULL AND approved_by IS NOT NULL AND btrim(approved_by) <> ''))
);

CREATE INDEX IF NOT EXISTS methodology_releases_project_id_idx
  ON pavel.methodology_releases (project_id);

CREATE INDEX IF NOT EXISTS methodology_releases_project_status_idx
  ON pavel.methodology_releases (project_id, status);

DROP TRIGGER IF EXISTS trg_methodology_releases_set_updated_at ON pavel.methodology_releases;
CREATE TRIGGER trg_methodology_releases_set_updated_at
  BEFORE UPDATE ON pavel.methodology_releases
  FOR EACH ROW
  EXECUTE FUNCTION pavel.set_updated_at();

ALTER TABLE pavel.methodology_releases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE pavel.methodology_releases FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE pavel.methodology_releases TO service_role;

-- 2. Methodology release items (exact artifact snapshots included in a release)
CREATE TABLE IF NOT EXISTS pavel.methodology_release_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  release_id uuid NOT NULL REFERENCES pavel.methodology_releases(id) ON DELETE CASCADE,
  artifact_id uuid NOT NULL REFERENCES pavel.artifacts(id) ON DELETE RESTRICT,
  version_label text NOT NULL,
  content_hash text,
  included_level text NOT NULL,
  sort_order integer NOT NULL DEFAULT 100,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT methodology_release_items_release_artifact_unique
    UNIQUE (release_id, artifact_id),
  CONSTRAINT methodology_release_items_included_level_check
    CHECK (included_level IN ('L1_core', 'L2_methods_tools', 'L3_applications', 'trajectory'))
);

CREATE INDEX IF NOT EXISTS methodology_release_items_artifact_id_idx
  ON pavel.methodology_release_items (artifact_id);

ALTER TABLE pavel.methodology_release_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE pavel.methodology_release_items FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE pavel.methodology_release_items TO service_role;

-- 3. Minimal versioning & FTS columns on pavel.artifacts
ALTER TABLE pavel.artifacts
  ADD COLUMN IF NOT EXISTS content_hash text,
  ADD COLUMN IF NOT EXISTS source_commit_sha text,
  ADD COLUMN IF NOT EXISTS supersedes_artifact_id uuid REFERENCES pavel.artifacts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS search_tsv tsvector;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'artifacts_approval_status_check'
      AND conrelid = 'pavel.artifacts'::regclass
  ) THEN
    ALTER TABLE pavel.artifacts
      ADD CONSTRAINT artifacts_approval_status_check
      CHECK (approval_status IN ('draft', 'proposed', 'approved', 'superseded', 'rejected'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'artifacts_no_self_supersede_check'
      AND conrelid = 'pavel.artifacts'::regclass
  ) THEN
    ALTER TABLE pavel.artifacts
      ADD CONSTRAINT artifacts_no_self_supersede_check
      CHECK (supersedes_artifact_id IS NULL OR supersedes_artifact_id <> id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS artifacts_supersedes_artifact_id_idx
  ON pavel.artifacts (supersedes_artifact_id);

CREATE INDEX IF NOT EXISTS artifacts_approval_status_idx
  ON pavel.artifacts (project_id, approval_status);

CREATE OR REPLACE FUNCTION pavel.artifacts_update_search_tsv()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.search_tsv :=
    pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.russian', coalesce(NEW.title, '')), 'A') ||
    pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.russian', coalesce(NEW.artifact_type, '')), 'B') ||
    pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.russian', coalesce(NEW.content_md, '')), 'C');
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION pavel.artifacts_update_search_tsv() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pavel.artifacts_update_search_tsv() TO service_role;

DROP TRIGGER IF EXISTS trg_artifacts_update_search_tsv ON pavel.artifacts;
CREATE TRIGGER trg_artifacts_update_search_tsv
  BEFORE INSERT OR UPDATE OF title, artifact_type, content_md ON pavel.artifacts
  FOR EACH ROW
  EXECUTE FUNCTION pavel.artifacts_update_search_tsv();

-- Backfill search_tsv for existing artifacts
UPDATE pavel.artifacts
SET search_tsv =
  pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.russian', coalesce(title, '')), 'A') ||
  pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.russian', coalesce(artifact_type, '')), 'B') ||
  pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.russian', coalesce(content_md, '')), 'C')
WHERE search_tsv IS NULL;

CREATE INDEX IF NOT EXISTS artifacts_search_tsv_gin_idx
  ON pavel.artifacts USING GIN (search_tsv);

-- 4. Minimal Context Builder fields on pavel.agent_runs
ALTER TABLE pavel.agent_runs
  ADD COLUMN IF NOT EXISTS release_id uuid REFERENCES pavel.methodology_releases(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS task_type text,
  ADD COLUMN IF NOT EXISTS context_payload jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'agent_runs_context_payload_object_check'
      AND conrelid = 'pavel.agent_runs'::regclass
  ) THEN
    ALTER TABLE pavel.agent_runs
      ADD CONSTRAINT agent_runs_context_payload_object_check
      CHECK (pg_catalog.jsonb_typeof(context_payload) = 'object');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS agent_runs_release_id_idx
  ON pavel.agent_runs (release_id);

-- 5. Documentation comments
COMMENT ON TABLE pavel.methodology_releases IS 'Published and draft methodology editions (e.g. TAGIR-METHODOLOGY v0.8). Publishing requires explicit author approval (approved_by + published_at).';
COMMENT ON TABLE pavel.methodology_release_items IS 'Exact set of artifacts and version hashes included in a methodology release.';
COMMENT ON COLUMN pavel.artifacts.content_hash IS 'SHA-256 hex digest of content_md for idempotent imports and immutability verification.';
COMMENT ON COLUMN pavel.artifacts.source_commit_sha IS 'Exact GitHub commit SHA from which the artifact was imported.';
COMMENT ON COLUMN pavel.artifacts.supersedes_artifact_id IS 'Previous artifact version superseded by this record.';
COMMENT ON COLUMN pavel.artifacts.approval_status IS 'Author approval workflow status: draft, proposed, approved, superseded, rejected.';
COMMENT ON COLUMN pavel.artifacts.search_tsv IS 'Weighted Russian full-text search vector (A: title, B: artifact_type, C: content_md).';
COMMENT ON COLUMN pavel.agent_runs.release_id IS 'Methodology release used by Context Builder for this agent run.';
COMMENT ON COLUMN pavel.agent_runs.task_type IS 'Task category passed to Context Builder (e.g. edu_proposal, meeting_analysis).';
COMMENT ON COLUMN pavel.agent_runs.context_payload IS 'Structured Context Builder retrieval log (query, matched artifact IDs, versions, assembled context summary).';

COMMIT;
