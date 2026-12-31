-- 0001_baseline_pavel_schema.sql
-- Baseline DDL representing the existing state of schema `pavel` in Supabase project `pavel-lab`
-- (ref: exdpabnwsggwrinkjcap, PostgreSQL 17.12) prior to hardening migrations 0002-0006.
-- NOTE: Do NOT re-execute table creation on production where `pavel` already exists;
-- register this migration as applied in supabase_migrations.schema_migrations instead.

CREATE SCHEMA IF NOT EXISTS pavel;

REVOKE ALL ON SCHEMA pavel FROM PUBLIC;
GRANT USAGE ON SCHEMA pavel TO service_role;

CREATE TABLE IF NOT EXISTS pavel.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  purpose text,
  status text NOT NULL DEFAULT 'active'::text,
  principles jsonb NOT NULL DEFAULT '[]'::jsonb,
  current_state text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pavel.workstreams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  slug text NOT NULL,
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'planned'::text,
  priority integer,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (project_id, slug)
);

CREATE TABLE IF NOT EXISTS pavel.research_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  workstream_id uuid REFERENCES pavel.workstreams(id) ON DELETE SET NULL,
  question text NOT NULL,
  rationale text,
  status text NOT NULL DEFAULT 'open'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pavel.sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  source_type text NOT NULL DEFAULT 'web'::text,
  title text NOT NULL,
  authors text,
  publisher text,
  published_at date,
  accessed_at timestamp with time zone,
  url text,
  repository text,
  license text,
  source_status text NOT NULL DEFAULT 'unreviewed'::text,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pavel.evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  source_id uuid REFERENCES pavel.sources(id) ON DELETE SET NULL,
  research_question_id uuid REFERENCES pavel.research_questions(id) ON DELETE SET NULL,
  excerpt text,
  locator text,
  claim text NOT NULL,
  evidence_type text NOT NULL DEFAULT 'supporting'::text,
  limitations text,
  confidence numeric(3,2) CHECK (confidence >= 0::numeric AND confidence <= 1::numeric),
  verification_status text NOT NULL DEFAULT 'unverified'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pavel.observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  workstream_id uuid REFERENCES pavel.workstreams(id) ON DELETE SET NULL,
  observed_at timestamp with time zone,
  context text,
  observation text NOT NULL,
  interpretation text,
  alternative_explanations text,
  author text,
  sensitivity text NOT NULL DEFAULT 'normal'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pavel.hypotheses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  workstream_id uuid REFERENCES pavel.workstreams(id) ON DELETE SET NULL,
  title text NOT NULL,
  statement text NOT NULL,
  rationale text,
  assumptions jsonb NOT NULL DEFAULT '[]'::jsonb,
  disconfirming_evidence text,
  status text NOT NULL DEFAULT 'proposed'::text,
  confidence numeric(3,2) CHECK (confidence >= 0::numeric AND confidence <= 1::numeric),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pavel.experiments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  hypothesis_id uuid REFERENCES pavel.hypotheses(id) ON DELETE SET NULL,
  title text NOT NULL,
  question text,
  method text,
  success_criteria jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'planned'::text,
  started_at timestamp with time zone,
  completed_at timestamp with time zone,
  results text,
  interpretation text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pavel.decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  workstream_id uuid REFERENCES pavel.workstreams(id) ON DELETE SET NULL,
  title text NOT NULL,
  decision text NOT NULL,
  rationale text,
  alternatives jsonb NOT NULL DEFAULT '[]'::jsonb,
  decided_by text,
  decided_at timestamp with time zone NOT NULL DEFAULT now(),
  review_at timestamp with time zone
);

CREATE TABLE IF NOT EXISTS pavel.artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  workstream_id uuid REFERENCES pavel.workstreams(id) ON DELETE SET NULL,
  artifact_type text NOT NULL DEFAULT 'document'::text,
  title text NOT NULL,
  description text,
  content_md text,
  storage_bucket text,
  storage_path text,
  canonical_url text,
  version_label text,
  provenance jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CHECK (content_md IS NOT NULL OR storage_path IS NOT NULL OR canonical_url IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS pavel.relations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  from_type text NOT NULL,
  from_id uuid NOT NULL,
  relation_type text NOT NULL,
  to_type text NOT NULL,
  to_id uuid NOT NULL,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (project_id, from_type, from_id, relation_type, to_type, to_id)
);

CREATE TABLE IF NOT EXISTS pavel.agent_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  agent_name text NOT NULL,
  task text NOT NULL,
  status text NOT NULL DEFAULT 'queued'::text,
  input_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  output_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  model_name text,
  started_at timestamp with time zone,
  finished_at timestamp with time zone,
  error_summary text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pavel.agent_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  agent_run_id uuid REFERENCES pavel.agent_runs(id) ON DELETE SET NULL,
  assessed_artifact_id uuid REFERENCES pavel.artifacts(id) ON DELETE SET NULL,
  dimension text NOT NULL,
  score numeric(4,2),
  assessment text NOT NULL,
  evidence_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pavel.activity_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES pavel.projects(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id uuid,
  action text NOT NULL,
  actor text NOT NULL DEFAULT 'assistant'::text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable Row-Level Security on all 14 tables (default-deny for non-bypassrls roles)
ALTER TABLE pavel.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.workstreams ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.research_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.hypotheses ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.experiments ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.agent_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavel.activity_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA pavel FROM PUBLIC;
GRANT ALL ON ALL TABLES IN SCHEMA pavel TO service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA pavel FROM PUBLIC;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA pavel TO service_role;
