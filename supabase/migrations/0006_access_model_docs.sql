-- 0006_access_model_docs.sql
-- Documents the private access model and entity semantics directly in Postgres catalog metadata.

COMMENT ON SCHEMA pavel IS
  'Private knowledge, methodology, and agent-execution schema for pavel-lab. Not exposed via public Data API; accessible only to postgres and server-side service_role. RLS is enabled on all 14 tables with default-deny (no anon/authenticated policies).';

COMMENT ON TABLE pavel.projects IS 'Top-level workspaces/projects (e.g. tagir-methodology, pavel-rabinovich, tagir-trajectory).';
COMMENT ON TABLE pavel.workstreams IS 'Structured tracks/levels within a project (unique slug per project).';
COMMENT ON TABLE pavel.research_questions IS 'Open and resolved research questions scoped to a project/workstream.';
COMMENT ON TABLE pavel.sources IS 'Primary and secondary sources (repositories, documents, user context) with provenance metadata.';
COMMENT ON TABLE pavel.evidence IS 'Atomic claims extracted from sources with locator, excerpt, limitations, and unified verification_status (FACT..UNKNOWN).';
COMMENT ON TABLE pavel.observations IS 'Field observations with context, interpretation, alternative explanations, and sensitivity level.';
COMMENT ON TABLE pavel.hypotheses IS 'Testable hypotheses with assumptions, disconfirming evidence, and unified evidence status (FACT..UNKNOWN).';
COMMENT ON TABLE pavel.experiments IS 'Practical trials/pilots testing hypotheses with explicit success criteria and lifecycle status.';
COMMENT ON TABLE pavel.decisions IS 'Recorded decisions with rationale, alternatives considered, decision maker, and review date.';
COMMENT ON TABLE pavel.artifacts IS 'Canonical semantic cards and documents with provenance JSONB and lifecycle status (separate from evidence status).';
COMMENT ON TABLE pavel.relations IS 'Typed directed knowledge graph links between entities (cross-project links allowed; endpoints validated by trigger).';
COMMENT ON TABLE pavel.agent_runs IS 'Registry of autonomous agent executions with status, input/output refs, model metadata, timing, and errors.';
COMMENT ON TABLE pavel.agent_assessments IS 'Structured quality/evidence evaluations produced for artifacts (score in [0, 1]).';
COMMENT ON TABLE pavel.activity_log IS 'Append-only audit trail of changes and agent actions. UPDATE/DELETE forbidden by trigger; project deletion restricted.';

COMMENT ON COLUMN pavel.evidence.verification_status IS 'Unified epistemic scale: FACT, IMPLEMENTED, TESTED, OBSERVED, HYPOTHESIS, PROPOSAL, UNKNOWN.';
COMMENT ON COLUMN pavel.hypotheses.status IS 'Unified epistemic scale: FACT, IMPLEMENTED, TESTED, OBSERVED, HYPOTHESIS, PROPOSAL, UNKNOWN.';
COMMENT ON COLUMN pavel.artifacts.status IS 'Lifecycle state of the artifact/case (draft, proposed, active, completed, closed, archived), separate from epistemic provenance.evidence_status.';
COMMENT ON COLUMN pavel.artifacts.provenance IS 'JSONB provenance object (repo, branch, paths, evidence_status, dates, external links).';
COMMENT ON COLUMN pavel.relations.relation_type IS 'Closed vocabulary: derived_from, applies, evidences, tests, supersedes, contradicts, based_on, parallel_project.';
COMMENT ON COLUMN pavel.agent_assessments.score IS 'Normalized assessment score in range [0, 1] (nullable when qualitative only).';
COMMENT ON COLUMN pavel.activity_log.agent_run_id IS 'Optional link to pavel.agent_runs(id) for actions performed during an agent run.';
COMMENT ON COLUMN pavel.artifacts.created_by_run_id IS 'Optional provenance link to the pavel.agent_runs(id) that created this record.';
COMMENT ON COLUMN pavel.evidence.created_by_run_id IS 'Optional provenance link to the pavel.agent_runs(id) that created this record.';
COMMENT ON COLUMN pavel.observations.created_by_run_id IS 'Optional provenance link to the pavel.agent_runs(id) that created this record.';
COMMENT ON COLUMN pavel.hypotheses.created_by_run_id IS 'Optional provenance link to the pavel.agent_runs(id) that created this record.';
COMMENT ON COLUMN pavel.decisions.created_by_run_id IS 'Optional provenance link to the pavel.agent_runs(id) that created this record.';
COMMENT ON COLUMN pavel.relations.created_by_run_id IS 'Optional provenance link to the pavel.agent_runs(id) that created this record.';
