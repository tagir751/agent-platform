-- 0002_fk_indexes.sql
-- Adds 21 covering indexes for all unindexed foreign keys in schema `pavel`
-- (eliminating all 21 Supabase Performance Advisor `unindexed_foreign_keys` findings)
-- plus 2 composite indexes for polymorphic graph traversal on `pavel.relations`.

-- 1. activity_log (covers activity_log_project_id_fkey + chronological queries)
CREATE INDEX IF NOT EXISTS activity_log_project_id_created_at_idx
  ON pavel.activity_log (project_id, created_at DESC);

-- 2-4. agent_assessments (covers all 3 FKs)
CREATE INDEX IF NOT EXISTS agent_assessments_project_id_idx
  ON pavel.agent_assessments (project_id);
CREATE INDEX IF NOT EXISTS agent_assessments_agent_run_id_idx
  ON pavel.agent_assessments (agent_run_id);
CREATE INDEX IF NOT EXISTS agent_assessments_assessed_artifact_id_idx
  ON pavel.agent_assessments (assessed_artifact_id);

-- 5. agent_runs (covers agent_runs_project_id_fkey + recent runs queries)
CREATE INDEX IF NOT EXISTS agent_runs_project_id_created_at_idx
  ON pavel.agent_runs (project_id, created_at DESC);

-- 6-7. artifacts (composite covers project_id FK + workstream filter; single covers workstream_id FK)
CREATE INDEX IF NOT EXISTS artifacts_project_id_workstream_id_idx
  ON pavel.artifacts (project_id, workstream_id);
CREATE INDEX IF NOT EXISTS artifacts_workstream_id_idx
  ON pavel.artifacts (workstream_id);

-- 8-9. decisions
CREATE INDEX IF NOT EXISTS decisions_project_id_workstream_id_idx
  ON pavel.decisions (project_id, workstream_id);
CREATE INDEX IF NOT EXISTS decisions_workstream_id_idx
  ON pavel.decisions (workstream_id);

-- 10-12. evidence
CREATE INDEX IF NOT EXISTS evidence_project_id_idx
  ON pavel.evidence (project_id);
CREATE INDEX IF NOT EXISTS evidence_source_id_idx
  ON pavel.evidence (source_id);
CREATE INDEX IF NOT EXISTS evidence_research_question_id_idx
  ON pavel.evidence (research_question_id);

-- 13-14. experiments
CREATE INDEX IF NOT EXISTS experiments_project_id_idx
  ON pavel.experiments (project_id);
CREATE INDEX IF NOT EXISTS experiments_hypothesis_id_idx
  ON pavel.experiments (hypothesis_id);

-- 15-16. hypotheses
CREATE INDEX IF NOT EXISTS hypotheses_project_id_workstream_id_idx
  ON pavel.hypotheses (project_id, workstream_id);
CREATE INDEX IF NOT EXISTS hypotheses_workstream_id_idx
  ON pavel.hypotheses (workstream_id);

-- 17-18. observations
CREATE INDEX IF NOT EXISTS observations_project_id_workstream_id_idx
  ON pavel.observations (project_id, workstream_id);
CREATE INDEX IF NOT EXISTS observations_workstream_id_idx
  ON pavel.observations (workstream_id);

-- 19-20. research_questions
CREATE INDEX IF NOT EXISTS research_questions_project_id_workstream_id_idx
  ON pavel.research_questions (project_id, workstream_id);
CREATE INDEX IF NOT EXISTS research_questions_workstream_id_idx
  ON pavel.research_questions (workstream_id);

-- 21. sources
CREATE INDEX IF NOT EXISTS sources_project_id_idx
  ON pavel.sources (project_id);

-- Graph traversal indexes on pavel.relations (non-FK; UNIQUE index leads with project_id)
CREATE INDEX IF NOT EXISTS relations_from_idx
  ON pavel.relations (from_type, from_id);
CREATE INDEX IF NOT EXISTS relations_to_idx
  ON pavel.relations (to_type, to_id);
