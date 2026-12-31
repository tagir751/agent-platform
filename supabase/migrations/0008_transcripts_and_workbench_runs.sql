-- 0008_transcripts_and_workbench_runs.sql
-- Project: pavel-lab (schema: pavel)
-- Purpose: Additive MVP storage for already-transcribed recordings, structured
--          analyses, and durable Workbench run history in pavel.agent_runs.
-- Note: Non-destructive. Does not drop tables, rewrite 0001-0007, install
--       pgvector, or change activity_log append-only rules. Audio STT columns
--       are reserved as nullable fields for a later phase.

BEGIN;

-- 1. Transcripts / recordings. MVP stores pasted or uploaded text.
--    Audio metadata and transcription status are present so STT can be added later.
CREATE TABLE IF NOT EXISTS pavel.transcripts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES pavel.projects(id) ON DELETE SET NULL,
  workstream_id uuid REFERENCES pavel.workstreams(id) ON DELETE SET NULL,
  title text NOT NULL,
  notes text,
  source_kind text NOT NULL DEFAULT 'pasted_text',
  original_filename text,
  mime_type text,
  transcript_text text NOT NULL,
  transcript_status text NOT NULL DEFAULT 'ready',
  language text,
  content_hash text,
  audio_storage_bucket text,
  audio_storage_path text,
  audio_duration_ms integer,
  audio_mime_type text,
  created_by_run_id uuid REFERENCES pavel.agent_runs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT transcripts_title_not_blank_check
    CHECK (btrim(title) <> ''),
  CONSTRAINT transcripts_text_not_blank_check
    CHECK (btrim(transcript_text) <> ''),
  CONSTRAINT transcripts_source_kind_check
    CHECK (source_kind IN ('pasted_text', 'uploaded_text', 'audio')),
  CONSTRAINT transcripts_status_check
    CHECK (transcript_status IN ('pending', 'processing', 'ready', 'failed')),
  CONSTRAINT transcripts_audio_duration_check
    CHECK (audio_duration_ms IS NULL OR audio_duration_ms >= 0)
);

CREATE INDEX IF NOT EXISTS transcripts_project_id_idx
  ON pavel.transcripts (project_id);
CREATE INDEX IF NOT EXISTS transcripts_workstream_id_idx
  ON pavel.transcripts (workstream_id);
CREATE INDEX IF NOT EXISTS transcripts_created_by_run_id_idx
  ON pavel.transcripts (created_by_run_id);
CREATE INDEX IF NOT EXISTS transcripts_created_at_idx
  ON pavel.transcripts (created_at DESC);
CREATE INDEX IF NOT EXISTS transcripts_status_idx
  ON pavel.transcripts (transcript_status);

DROP TRIGGER IF EXISTS trg_transcripts_set_updated_at ON pavel.transcripts;
CREATE TRIGGER trg_transcripts_set_updated_at
  BEFORE UPDATE ON pavel.transcripts
  FOR EACH ROW
  EXECUTE FUNCTION pavel.set_updated_at();

ALTER TABLE pavel.transcripts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE pavel.transcripts FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE pavel.transcripts TO service_role;

-- 2. Workbench fields on existing agent_runs. History moves off local JSON.
ALTER TABLE pavel.agent_runs
  ALTER COLUMN project_id DROP NOT NULL;

ALTER TABLE pavel.agent_runs
  ADD COLUMN IF NOT EXISTS recipe_id text,
  ADD COLUMN IF NOT EXISTS provider_mode text,
  ADD COLUMN IF NOT EXISTS provider_label text,
  ADD COLUMN IF NOT EXISTS workbench_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS usage jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS transcript_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'agent_runs_workbench_payload_object_check'
      AND conrelid = 'pavel.agent_runs'::regclass
  ) THEN
    ALTER TABLE pavel.agent_runs
      ADD CONSTRAINT agent_runs_workbench_payload_object_check
      CHECK (pg_catalog.jsonb_typeof(workbench_payload) = 'object');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'agent_runs_usage_object_check'
      AND conrelid = 'pavel.agent_runs'::regclass
  ) THEN
    ALTER TABLE pavel.agent_runs
      ADD CONSTRAINT agent_runs_usage_object_check
      CHECK (pg_catalog.jsonb_typeof(usage) = 'object');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'agent_runs_transcript_id_fkey'
      AND conrelid = 'pavel.agent_runs'::regclass
  ) THEN
    ALTER TABLE pavel.agent_runs
      ADD CONSTRAINT agent_runs_transcript_id_fkey
      FOREIGN KEY (transcript_id) REFERENCES pavel.transcripts(id) ON DELETE SET NULL;
  END IF;
END $$;

ALTER TABLE pavel.agent_runs DROP CONSTRAINT IF EXISTS agent_runs_status_check;
ALTER TABLE pavel.agent_runs
  ADD CONSTRAINT agent_runs_status_check
  CHECK (status IN (
    'queued',
    'running',
    'awaiting_context_confirmation',
    'succeeded',
    'failed',
    'cancelled'
  ));

CREATE INDEX IF NOT EXISTS agent_runs_transcript_id_idx
  ON pavel.agent_runs (transcript_id);
CREATE INDEX IF NOT EXISTS agent_runs_created_at_idx
  ON pavel.agent_runs (created_at DESC);
CREATE INDEX IF NOT EXISTS agent_runs_recipe_id_idx
  ON pavel.agent_runs (recipe_id);

-- 3. Structured transcript analyses linked to a transcript and an agent run.
CREATE TABLE IF NOT EXISTS pavel.transcript_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transcript_id uuid NOT NULL REFERENCES pavel.transcripts(id) ON DELETE CASCADE,
  agent_run_id uuid REFERENCES pavel.agent_runs(id) ON DELETE SET NULL,
  project_id uuid REFERENCES pavel.projects(id) ON DELETE SET NULL,
  recipe_id text NOT NULL,
  analysis_mode text NOT NULL DEFAULT 'transcript_analysis',
  status text NOT NULL DEFAULT 'queued',
  output_markdown text,
  output_structured jsonb NOT NULL DEFAULT '{}'::jsonb,
  context_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  validation jsonb NOT NULL DEFAULT '{}'::jsonb,
  model_name text,
  provider_mode text,
  provider_label text,
  prompt_tokens integer,
  completion_tokens integer,
  total_tokens integer,
  latency_ms integer,
  error_summary text,
  release_id uuid REFERENCES pavel.methodology_releases(id) ON DELETE SET NULL,
  selected_artifact_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  operator_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT transcript_analyses_status_check
    CHECK (status IN (
      'queued',
      'running',
      'awaiting_context_confirmation',
      'succeeded',
      'failed',
      'cancelled'
    )),
  CONSTRAINT transcript_analyses_output_structured_object_check
    CHECK (pg_catalog.jsonb_typeof(output_structured) = 'object'),
  CONSTRAINT transcript_analyses_context_payload_object_check
    CHECK (pg_catalog.jsonb_typeof(context_payload) = 'object'),
  CONSTRAINT transcript_analyses_validation_object_check
    CHECK (pg_catalog.jsonb_typeof(validation) = 'object'),
  CONSTRAINT transcript_analyses_selected_artifact_ids_array_check
    CHECK (pg_catalog.jsonb_typeof(selected_artifact_ids) = 'array'),
  CONSTRAINT transcript_analyses_tokens_check
    CHECK (
      (prompt_tokens IS NULL OR prompt_tokens >= 0)
      AND (completion_tokens IS NULL OR completion_tokens >= 0)
      AND (total_tokens IS NULL OR total_tokens >= 0)
      AND (latency_ms IS NULL OR latency_ms >= 0)
    )
);

CREATE INDEX IF NOT EXISTS transcript_analyses_transcript_id_idx
  ON pavel.transcript_analyses (transcript_id);
CREATE INDEX IF NOT EXISTS transcript_analyses_agent_run_id_idx
  ON pavel.transcript_analyses (agent_run_id);
CREATE INDEX IF NOT EXISTS transcript_analyses_project_id_idx
  ON pavel.transcript_analyses (project_id);
CREATE INDEX IF NOT EXISTS transcript_analyses_created_at_idx
  ON pavel.transcript_analyses (created_at DESC);
CREATE INDEX IF NOT EXISTS transcript_analyses_release_id_idx
  ON pavel.transcript_analyses (release_id);

DROP TRIGGER IF EXISTS trg_transcript_analyses_set_updated_at ON pavel.transcript_analyses;
CREATE TRIGGER trg_transcript_analyses_set_updated_at
  BEFORE UPDATE ON pavel.transcript_analyses
  FOR EACH ROW
  EXECUTE FUNCTION pavel.set_updated_at();

ALTER TABLE pavel.transcript_analyses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE pavel.transcript_analyses FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE pavel.transcript_analyses TO service_role;

COMMENT ON TABLE pavel.transcripts IS
  'Recordings and transcripts for TAGIR Workbench. MVP stores pasted or uploaded text; audio_* columns are reserved for a later STT phase.';
COMMENT ON TABLE pavel.transcript_analyses IS
  'Structured DeepSeek/Workbench analyses of a transcript, including model metadata, token usage, timing, methodology release, and selected artifact IDs.';
COMMENT ON COLUMN pavel.transcript_analyses.release_id IS
  'Methodology release used for this analysis. Does not publish or alter TAGIR-METHODOLOGY v0.8.';
COMMENT ON COLUMN pavel.transcript_analyses.selected_artifact_ids IS
  'Artifact IDs selected by Context Builder for provenance verification.';
COMMENT ON COLUMN pavel.transcript_analyses.operator_note IS
  'Operator correction or note. Draft only; never auto-published.';
COMMENT ON COLUMN pavel.transcripts.source_kind IS
  'pasted_text or uploaded_text in the MVP; audio is reserved for later upload + transcription.';
COMMENT ON COLUMN pavel.transcripts.transcript_status IS
  'pending/processing/ready/failed. MVP text input is stored as ready.';
COMMENT ON COLUMN pavel.transcripts.audio_storage_path IS
  'Reserved for a later audio-upload phase. Unused by the text-only MVP.';
COMMENT ON COLUMN pavel.agent_runs.project_id IS
  'Optional for Workbench runs that are not scoped to a project.';
COMMENT ON COLUMN pavel.agent_runs.workbench_payload IS
  'Full TAGIR Workbench run document (context packet, steps, output, validation, provenance).';
COMMENT ON COLUMN pavel.agent_runs.usage IS
  'Provider token usage and latency for the run. Secrets are never stored here.';
COMMENT ON COLUMN pavel.agent_runs.transcript_id IS
  'Optional link to pavel.transcripts(id) when the run analyses a recording transcript.';
COMMENT ON COLUMN pavel.agent_runs.status IS
  'Includes awaiting_context_confirmation so a human can inspect Context Builder output before generation.';

COMMIT;
