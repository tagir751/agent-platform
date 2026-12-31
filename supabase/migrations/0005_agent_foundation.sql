-- 0005_agent_foundation.sql
-- Hardens agent_runs, agent_assessments, and activity_log for agent orchestration,
-- auditability (append-only activity_log + RESTRICT project deletion), and data provenance
-- (created_by_run_id with covering indexes on all knowledge tables).

-- 1. agent_runs columns & constraints
ALTER TABLE pavel.agent_runs
  ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS initiated_by text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'agent_runs_status_check' AND conrelid = 'pavel.agent_runs'::regclass
  ) THEN
    ALTER TABLE pavel.agent_runs
      ADD CONSTRAINT agent_runs_status_check
      CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'agent_runs_input_refs_array_check' AND conrelid = 'pavel.agent_runs'::regclass
  ) THEN
    ALTER TABLE pavel.agent_runs
      ADD CONSTRAINT agent_runs_input_refs_array_check
      CHECK (pg_catalog.jsonb_typeof(input_refs) = 'array');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'agent_runs_output_refs_array_check' AND conrelid = 'pavel.agent_runs'::regclass
  ) THEN
    ALTER TABLE pavel.agent_runs
      ADD CONSTRAINT agent_runs_output_refs_array_check
      CHECK (pg_catalog.jsonb_typeof(output_refs) = 'array');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'agent_runs_time_order_check' AND conrelid = 'pavel.agent_runs'::regclass
  ) THEN
    ALTER TABLE pavel.agent_runs
      ADD CONSTRAINT agent_runs_time_order_check
      CHECK (finished_at IS NULL OR started_at IS NULL OR finished_at >= started_at);
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_agent_runs_set_updated_at ON pavel.agent_runs;
CREATE TRIGGER trg_agent_runs_set_updated_at
  BEFORE UPDATE ON pavel.agent_runs
  FOR EACH ROW EXECUTE FUNCTION pavel.set_updated_at();

-- 2. agent_assessments columns & constraints
ALTER TABLE pavel.agent_assessments
  ADD COLUMN IF NOT EXISTS assessor text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'agent_assessments_score_check' AND conrelid = 'pavel.agent_assessments'::regclass
  ) THEN
    ALTER TABLE pavel.agent_assessments
      ADD CONSTRAINT agent_assessments_score_check
      CHECK (score IS NULL OR (score >= 0::numeric AND score <= 1::numeric));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'agent_assessments_evidence_refs_array_check' AND conrelid = 'pavel.agent_assessments'::regclass
  ) THEN
    ALTER TABLE pavel.agent_assessments
      ADD CONSTRAINT agent_assessments_evidence_refs_array_check
      CHECK (pg_catalog.jsonb_typeof(evidence_refs) = 'array');
  END IF;
END $$;

-- 3. activity_log: link to agent_runs + index + ON DELETE RESTRICT on project_id + append-only trigger
ALTER TABLE pavel.activity_log
  ADD COLUMN IF NOT EXISTS agent_run_id uuid REFERENCES pavel.agent_runs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS activity_log_agent_run_id_idx
  ON pavel.activity_log (agent_run_id);

ALTER TABLE pavel.activity_log
  DROP CONSTRAINT IF EXISTS activity_log_project_id_fkey;
ALTER TABLE pavel.activity_log
  ADD CONSTRAINT activity_log_project_id_fkey
  FOREIGN KEY (project_id) REFERENCES pavel.projects(id) ON DELETE RESTRICT;

CREATE OR REPLACE FUNCTION pavel.prevent_activity_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'pavel.activity_log is append-only: % is not allowed', TG_OP
    USING ERRCODE = '55000';
END;
$$;

REVOKE ALL ON FUNCTION pavel.prevent_activity_log_mutation() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pavel.prevent_activity_log_mutation() TO service_role;

DROP TRIGGER IF EXISTS trg_activity_log_append_only ON pavel.activity_log;
CREATE TRIGGER trg_activity_log_append_only
  BEFORE UPDATE OR DELETE ON pavel.activity_log
  FOR EACH ROW EXECUTE FUNCTION pavel.prevent_activity_log_mutation();

-- 4. Provenance link created_by_run_id + covering FK indexes on 6 knowledge tables
ALTER TABLE pavel.artifacts
  ADD COLUMN IF NOT EXISTS created_by_run_id uuid REFERENCES pavel.agent_runs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS artifacts_created_by_run_id_idx
  ON pavel.artifacts (created_by_run_id);

ALTER TABLE pavel.evidence
  ADD COLUMN IF NOT EXISTS created_by_run_id uuid REFERENCES pavel.agent_runs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS evidence_created_by_run_id_idx
  ON pavel.evidence (created_by_run_id);

ALTER TABLE pavel.observations
  ADD COLUMN IF NOT EXISTS created_by_run_id uuid REFERENCES pavel.agent_runs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS observations_created_by_run_id_idx
  ON pavel.observations (created_by_run_id);

ALTER TABLE pavel.hypotheses
  ADD COLUMN IF NOT EXISTS created_by_run_id uuid REFERENCES pavel.agent_runs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS hypotheses_created_by_run_id_idx
  ON pavel.hypotheses (created_by_run_id);

ALTER TABLE pavel.decisions
  ADD COLUMN IF NOT EXISTS created_by_run_id uuid REFERENCES pavel.agent_runs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS decisions_created_by_run_id_idx
  ON pavel.decisions (created_by_run_id);

ALTER TABLE pavel.relations
  ADD COLUMN IF NOT EXISTS created_by_run_id uuid REFERENCES pavel.agent_runs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS relations_created_by_run_id_idx
  ON pavel.relations (created_by_run_id);
