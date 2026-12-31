export const EVIDENCE_STATUSES = [
  "FACT",
  "IMPLEMENTED",
  "TESTED",
  "OBSERVED",
  "HYPOTHESIS",
  "PROPOSAL",
  "UNKNOWN",
] as const;

export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];

export type MethodologyLevel = "L1_core" | "L2_methods_tools" | "L3_applications" | "trajectory";

export type ReleaseStatus = "draft" | "published" | "superseded" | "archived";

export type RecipeStatus = "draft" | "published";

export type TaskType = "edu_proposal" | "meeting_analysis" | "research" | "document_synthesis" | "transcript_analysis";

export type RetrievalMode = "direct" | "graph_augmented" | "global_synthesis" | "temporal_historical";

export type KnowledgeMode = "snapshot" | "postgres";

export type ProviderMode = "mock" | "openai_compatible" | "deepseek";

export type PersistenceMode = "postgres" | "json";

export type TranscriptSourceKind = "pasted_text" | "uploaded_text" | "audio";

export type TranscriptStatus = "pending" | "processing" | "ready" | "failed";

export type RootCause =
  | "knowledge_gap"
  | "recipe_gap"
  | "retrieval_gap"
  | "provider_gap"
  | "ambiguity"
  | "provenance_gap"
  | "runtime_error";

export interface ProjectRecord {
  id?: string;
  slug: string;
  name: string;
  status: string;
  purpose: string | null;
}

export interface WorkstreamRecord {
  project_slug: string;
  slug: string;
  title: string;
  status: string;
}

export interface ArtifactRecord {
  id: string;
  title: string;
  project_slug: string;
  workstream_slug: string | null;
  artifact_type: string | null;
  level: MethodologyLevel;
  evidence_status: EvidenceStatus;
  approval_status: string;
  status: string;
  version_label: string | null;
  content_hash: string | null;
  canonical_url: string | null;
  repo: string | null;
  path: string | null;
  branch: string | null;
  description: string | null;
  content_md: string | null;
  in_v08?: boolean;
  snapshot_kind?: string;
}

export interface RelationRecord {
  id: string;
  relation_type: string;
  from_type: string;
  from_id: string;
  to_type: string;
  to_id: string;
  project_slug: string;
  notes: string | null;
}

export interface ReleaseItemRecord {
  artifact_id: string;
  included_level: MethodologyLevel;
  version_label: string;
  content_hash: string | null;
  sort_order: number;
  notes: string | null;
  title?: string;
}

export interface ReleaseRecord {
  id: string;
  code: string;
  title: string;
  status: ReleaseStatus;
  approved_by: string | null;
  published_at: string | null;
  project_slug: string;
  notes?: string | null;
  items: ReleaseItemRecord[];
}

export interface RecipeFrontmatter {
  recipe_id: string;
  version: string;
  status: RecipeStatus;
  task_type: TaskType;
  description: string;
  required_levels: MethodologyLevel[];
  retrieval_modes: RetrievalMode[];
  required_capabilities: string[];
  human_checkpoints: string[];
  context_budget_chars: number;
  context_budget_tokens_approx: number;
}

export interface RecipeDocument extends RecipeFrontmatter {
  body: string;
  path: string;
  steps: string[];
  output_fields: string[];
  validation_checks: string[];
}

export interface ContextItem {
  artifact_id: string;
  title: string;
  level: MethodologyLevel;
  evidence_status: EvidenceStatus;
  approval_status: string;
  version_label: string | null;
  content_hash: string | null;
  source: string;
  summary: string;
  why_included: string;
  retrieval_mode: RetrievalMode;
  hop: number;
  relation_path: string[];
  included: boolean;
  excerpt?: string;
  char_count: number;
  token_estimate_approx: number;
}

export interface ContextPacket {
  release: {
    id: string;
    code: string;
    status: ReleaseStatus;
    approved_by: string | null;
    preview_mode: boolean;
  };
  recipe: {
    recipe_id: string;
    version: string;
    status: RecipeStatus;
    task_type: TaskType;
  };
  task: string;
  task_type: TaskType;
  project_slug: string | null;
  preview_mode: boolean;
  knowledge_mode: KnowledgeMode;
  stages: {
    stage0_core: string;
    stage1_routing: {
      task_type: TaskType;
      recipe_id: string;
      reasons: string[];
      keywords: string[];
    };
    stage2_toc: ContextItem[];
    stage3_expanded: ContextItem[];
  };
  items: ContextItem[];
  budget: {
    chars_used: number;
    chars_limit: number;
    tokens_approx: number;
    tokens_limit_approx: number;
    label: string;
  };
  graph: {
    hops_used: number;
    edges: Array<{ from_id: string; to_id: string; relation_type: string; hop: number }>;
    capped: boolean;
  };
  markdown: string;
}

export interface ValidationMetric {
  name:
    | "retrieval_relevance"
    | "source_completeness"
    | "procedure_compliance"
    | "epistemic_discipline"
    | "output_validity"
    | "needs_human_review";
  score: number;
  passed: boolean;
  details: string[];
}

export interface ValidationReport {
  metrics: ValidationMetric[];
  checks: Array<{ id: string; passed: boolean; detail: string }>;
  blocked: boolean;
  needs_human_review: boolean;
}

export interface FeedbackProposal {
  id: string;
  run_id: string;
  correction: string;
  root_cause: RootCause;
  status: "draft";
  auto_published: false;
  proposed_change: string;
  regression_test_candidate: string;
  created_at: string;
}

export interface RunStep {
  id: string;
  name: string;
  kind: "deterministic" | "llm" | "human_checkpoint";
  status: "pending" | "running" | "paused" | "succeeded" | "failed" | "skipped";
  started_at?: string;
  finished_at?: string;
  detail?: string;
}

export interface TaskRun {
  id: string;
  created_at: string;
  updated_at: string;
  task: string;
  task_type: TaskType;
  recipe_id: string;
  project_slug: string | null;
  release_code: string;
  preview_mode: boolean;
  knowledge_mode: KnowledgeMode;
  provider_mode: ProviderMode;
  provider_label: string;
  status: "queued" | "awaiting_context_confirmation" | "running" | "succeeded" | "failed" | "cancelled";
  steps: RunStep[];
  context?: ContextPacket;
  output_markdown?: string;
  output_structured?: Record<string, unknown>;
  validation?: ValidationReport;
  provenance?: Record<string, unknown>;
  error_summary?: string;
  mock_disclaimer?: string;
  transcript_id?: string | null;
  retrieval_text?: string | null;
  workstream_slug?: string | null;
  operator_note?: string | null;
  model_name?: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    latency_ms?: number;
  };
}

export interface TranscriptRecord {
  id: string;
  title: string;
  notes: string | null;
  project_slug: string | null;
  workstream_slug: string | null;
  source_kind: TranscriptSourceKind;
  original_filename: string | null;
  mime_type: string | null;
  transcript_text: string;
  transcript_status: TranscriptStatus;
  language: string | null;
  content_hash: string | null;
  audio_storage_bucket: string | null;
  audio_storage_path: string | null;
  audio_duration_ms: number | null;
  audio_mime_type: string | null;
  created_by_run_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TranscriptAnalysisRecord {
  id: string;
  transcript_id: string;
  agent_run_id: string | null;
  recipe_id: string;
  analysis_mode: string;
  status: TaskRun["status"];
  output_markdown: string | null;
  output_structured: Record<string, unknown>;
  context_payload: Record<string, unknown>;
  validation: Record<string, unknown>;
  model_name: string | null;
  provider_mode: string | null;
  provider_label: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  total_tokens: number | null;
  latency_ms: number | null;
  error_summary: string | null;
  release_id: string | null;
  selected_artifact_ids: string[];
  operator_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface SystemStatus {
  knowledge_mode: KnowledgeMode;
  knowledge_label: string;
  provider_mode: ProviderMode;
  provider_label: string;
  provider_configured: boolean;
  live_db_reachable: boolean;
  snapshot_available: boolean;
  persistence_mode: PersistenceMode | "unconfigured";
  persistence_label: string;
  persistence_durable: boolean;
  provider_error?: string;
  persistence_error?: string;
  active_release: { code: string; status: ReleaseStatus; approved_by: string | null } | null;
  counts: {
    projects: number;
    artifacts: number;
    relations: number;
    releases: number;
  };
}
