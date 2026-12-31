-- 0003_status_checks_and_updated_at.sql
-- Enforces the unified evidence scale (FACT..UNKNOWN), lifecycle status vocabularies,
-- and adds a hardened SECURITY INVOKER updated_at trigger on tables with updated_at.
-- Note: artifacts.artifact_type is intentionally left unconstrained.

-- Align defaults with unified evidence scale
ALTER TABLE pavel.evidence
  ALTER COLUMN verification_status SET DEFAULT 'UNKNOWN'::text;

ALTER TABLE pavel.hypotheses
  ALTER COLUMN status SET DEFAULT 'HYPOTHESIS'::text;

-- Idempotent CHECK constraints
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'projects_status_check' AND conrelid = 'pavel.projects'::regclass
  ) THEN
    ALTER TABLE pavel.projects
      ADD CONSTRAINT projects_status_check
      CHECK (status IN ('active', 'paused', 'completed', 'closed', 'archived'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'workstreams_status_check' AND conrelid = 'pavel.workstreams'::regclass
  ) THEN
    ALTER TABLE pavel.workstreams
      ADD CONSTRAINT workstreams_status_check
      CHECK (status IN ('planned', 'active', 'paused', 'completed', 'closed', 'archived'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'research_questions_status_check' AND conrelid = 'pavel.research_questions'::regclass
  ) THEN
    ALTER TABLE pavel.research_questions
      ADD CONSTRAINT research_questions_status_check
      CHECK (status IN ('open', 'in_progress', 'answered', 'closed', 'archived'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'sources_source_status_check' AND conrelid = 'pavel.sources'::regclass
  ) THEN
    ALTER TABLE pavel.sources
      ADD CONSTRAINT sources_source_status_check
      CHECK (source_status IN ('unreviewed', 'identified', 'reviewed', 'verified', 'user-provided', 'archived'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'evidence_verification_status_check' AND conrelid = 'pavel.evidence'::regclass
  ) THEN
    ALTER TABLE pavel.evidence
      ADD CONSTRAINT evidence_verification_status_check
      CHECK (verification_status IN ('FACT', 'IMPLEMENTED', 'TESTED', 'OBSERVED', 'HYPOTHESIS', 'PROPOSAL', 'UNKNOWN'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'evidence_evidence_type_check' AND conrelid = 'pavel.evidence'::regclass
  ) THEN
    ALTER TABLE pavel.evidence
      ADD CONSTRAINT evidence_evidence_type_check
      CHECK (evidence_type IN ('supporting', 'contradicting', 'contextual', 'limiting', 'neutral'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'observations_sensitivity_check' AND conrelid = 'pavel.observations'::regclass
  ) THEN
    ALTER TABLE pavel.observations
      ADD CONSTRAINT observations_sensitivity_check
      CHECK (sensitivity IN ('public', 'normal', 'internal', 'restricted'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'hypotheses_status_check' AND conrelid = 'pavel.hypotheses'::regclass
  ) THEN
    ALTER TABLE pavel.hypotheses
      ADD CONSTRAINT hypotheses_status_check
      CHECK (status IN ('FACT', 'IMPLEMENTED', 'TESTED', 'OBSERVED', 'HYPOTHESIS', 'PROPOSAL', 'UNKNOWN'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'experiments_status_check' AND conrelid = 'pavel.experiments'::regclass
  ) THEN
    ALTER TABLE pavel.experiments
      ADD CONSTRAINT experiments_status_check
      CHECK (status IN ('planned', 'proposed', 'active', 'running', 'completed', 'closed', 'archived', 'cancelled'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'artifacts_status_check' AND conrelid = 'pavel.artifacts'::regclass
  ) THEN
    ALTER TABLE pavel.artifacts
      ADD CONSTRAINT artifacts_status_check
      CHECK (status IN ('draft', 'proposed', 'active', 'completed', 'closed', 'archived'));
  END IF;
END $$;

-- Hardened updated_at trigger function (SECURITY INVOKER, fixed search_path)
CREATE OR REPLACE FUNCTION pavel.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION pavel.set_updated_at() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pavel.set_updated_at() TO service_role;

DROP TRIGGER IF EXISTS trg_projects_set_updated_at ON pavel.projects;
CREATE TRIGGER trg_projects_set_updated_at
  BEFORE UPDATE ON pavel.projects
  FOR EACH ROW EXECUTE FUNCTION pavel.set_updated_at();

DROP TRIGGER IF EXISTS trg_workstreams_set_updated_at ON pavel.workstreams;
CREATE TRIGGER trg_workstreams_set_updated_at
  BEFORE UPDATE ON pavel.workstreams
  FOR EACH ROW EXECUTE FUNCTION pavel.set_updated_at();

DROP TRIGGER IF EXISTS trg_research_questions_set_updated_at ON pavel.research_questions;
CREATE TRIGGER trg_research_questions_set_updated_at
  BEFORE UPDATE ON pavel.research_questions
  FOR EACH ROW EXECUTE FUNCTION pavel.set_updated_at();

DROP TRIGGER IF EXISTS trg_hypotheses_set_updated_at ON pavel.hypotheses;
CREATE TRIGGER trg_hypotheses_set_updated_at
  BEFORE UPDATE ON pavel.hypotheses
  FOR EACH ROW EXECUTE FUNCTION pavel.set_updated_at();

DROP TRIGGER IF EXISTS trg_artifacts_set_updated_at ON pavel.artifacts;
CREATE TRIGGER trg_artifacts_set_updated_at
  BEFORE UPDATE ON pavel.artifacts
  FOR EACH ROW EXECUTE FUNCTION pavel.set_updated_at();
