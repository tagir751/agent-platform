export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  pavel: {
    Tables: {
      activity_log: {
        Row: {
          action: string
          actor: string
          agent_run_id: string | null
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string
          id: number
          project_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string
          agent_run_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type: string
          id?: never
          project_id: string
        }
        Update: {
          action?: string
          actor?: string
          agent_run_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string
          id?: never
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_log_agent_run_id_fkey"
            columns: ["agent_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_assessments: {
        Row: {
          agent_run_id: string | null
          assessed_artifact_id: string | null
          assessment: string
          assessor: string | null
          created_at: string
          dimension: string
          evidence_refs: NonNullable<Json>
          id: string
          project_id: string
          score: number | null
        }
        ComputedFields: never
        Insert: {
          agent_run_id?: string | null
          assessed_artifact_id?: string | null
          assessment: string
          assessor?: string | null
          created_at?: string
          dimension: string
          evidence_refs?: NonNullable<Json>
          id?: string
          project_id: string
          score?: number | null
        }
        Update: {
          agent_run_id?: string | null
          assessed_artifact_id?: string | null
          assessment?: string
          assessor?: string | null
          created_at?: string
          dimension?: string
          evidence_refs?: NonNullable<Json>
          id?: string
          project_id?: string
          score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_assessments_agent_run_id_fkey"
            columns: ["agent_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_assessments_assessed_artifact_id_fkey"
            columns: ["assessed_artifact_id"]
            isOneToOne: false
            referencedRelation: "artifacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_assessments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_runs: {
        Row: {
          agent_name: string
          context_payload: NonNullable<Json>
          created_at: string
          error_summary: string | null
          finished_at: string | null
          id: string
          initiated_by: string | null
          input_refs: NonNullable<Json>
          model_name: string | null
          output_refs: NonNullable<Json>
          project_id: string | null
          provider_label: string | null
          provider_mode: string | null
          recipe_id: string | null
          release_id: string | null
          started_at: string | null
          status: string
          task: string
          task_type: string | null
          transcript_id: string | null
          updated_at: string
          usage: NonNullable<Json>
          workbench_payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          agent_name: string
          context_payload?: NonNullable<Json>
          created_at?: string
          error_summary?: string | null
          finished_at?: string | null
          id?: string
          initiated_by?: string | null
          input_refs?: NonNullable<Json>
          model_name?: string | null
          output_refs?: NonNullable<Json>
          project_id?: string | null
          provider_label?: string | null
          provider_mode?: string | null
          recipe_id?: string | null
          release_id?: string | null
          started_at?: string | null
          status?: string
          task: string
          task_type?: string | null
          transcript_id?: string | null
          updated_at?: string
          usage?: NonNullable<Json>
          workbench_payload?: NonNullable<Json>
        }
        Update: {
          agent_name?: string
          context_payload?: NonNullable<Json>
          created_at?: string
          error_summary?: string | null
          finished_at?: string | null
          id?: string
          initiated_by?: string | null
          input_refs?: NonNullable<Json>
          model_name?: string | null
          output_refs?: NonNullable<Json>
          project_id?: string | null
          provider_label?: string | null
          provider_mode?: string | null
          recipe_id?: string | null
          release_id?: string | null
          started_at?: string | null
          status?: string
          task?: string
          task_type?: string | null
          transcript_id?: string | null
          updated_at?: string
          usage?: NonNullable<Json>
          workbench_payload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_release_id_fkey"
            columns: ["release_id"]
            isOneToOne: false
            referencedRelation: "methodology_releases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_transcript_id_fkey"
            columns: ["transcript_id"]
            isOneToOne: false
            referencedRelation: "transcripts"
            referencedColumns: ["id"]
          },
        ]
      }
      artifacts: {
        Row: {
          approval_status: string
          artifact_type: string
          canonical_url: string | null
          content_hash: string | null
          content_md: string | null
          created_at: string
          created_by_run_id: string | null
          description: string | null
          id: string
          project_id: string
          provenance: NonNullable<Json>
          published_at: string | null
          search_tsv: unknown
          source_commit_sha: string | null
          status: string
          storage_bucket: string | null
          storage_path: string | null
          supersedes_artifact_id: string | null
          title: string
          updated_at: string
          version_label: string | null
          workstream_id: string | null
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          artifact_type?: string
          canonical_url?: string | null
          content_hash?: string | null
          content_md?: string | null
          created_at?: string
          created_by_run_id?: string | null
          description?: string | null
          id?: string
          project_id: string
          provenance?: NonNullable<Json>
          published_at?: string | null
          search_tsv?: unknown
          source_commit_sha?: string | null
          status?: string
          storage_bucket?: string | null
          storage_path?: string | null
          supersedes_artifact_id?: string | null
          title: string
          updated_at?: string
          version_label?: string | null
          workstream_id?: string | null
        }
        Update: {
          approval_status?: string
          artifact_type?: string
          canonical_url?: string | null
          content_hash?: string | null
          content_md?: string | null
          created_at?: string
          created_by_run_id?: string | null
          description?: string | null
          id?: string
          project_id?: string
          provenance?: NonNullable<Json>
          published_at?: string | null
          search_tsv?: unknown
          source_commit_sha?: string | null
          status?: string
          storage_bucket?: string | null
          storage_path?: string | null
          supersedes_artifact_id?: string | null
          title?: string
          updated_at?: string
          version_label?: string | null
          workstream_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "artifacts_created_by_run_id_fkey"
            columns: ["created_by_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artifacts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artifacts_supersedes_artifact_id_fkey"
            columns: ["supersedes_artifact_id"]
            isOneToOne: false
            referencedRelation: "artifacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artifacts_workstream_id_fkey"
            columns: ["workstream_id"]
            isOneToOne: false
            referencedRelation: "workstreams"
            referencedColumns: ["id"]
          },
        ]
      }
      decisions: {
        Row: {
          alternatives: NonNullable<Json>
          created_by_run_id: string | null
          decided_at: string
          decided_by: string | null
          decision: string
          id: string
          project_id: string
          rationale: string | null
          review_at: string | null
          title: string
          workstream_id: string | null
        }
        ComputedFields: never
        Insert: {
          alternatives?: NonNullable<Json>
          created_by_run_id?: string | null
          decided_at?: string
          decided_by?: string | null
          decision: string
          id?: string
          project_id: string
          rationale?: string | null
          review_at?: string | null
          title: string
          workstream_id?: string | null
        }
        Update: {
          alternatives?: NonNullable<Json>
          created_by_run_id?: string | null
          decided_at?: string
          decided_by?: string | null
          decision?: string
          id?: string
          project_id?: string
          rationale?: string | null
          review_at?: string | null
          title?: string
          workstream_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "decisions_created_by_run_id_fkey"
            columns: ["created_by_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decisions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decisions_workstream_id_fkey"
            columns: ["workstream_id"]
            isOneToOne: false
            referencedRelation: "workstreams"
            referencedColumns: ["id"]
          },
        ]
      }
      evidence: {
        Row: {
          claim: string
          confidence: number | null
          created_at: string
          created_by_run_id: string | null
          evidence_type: string
          excerpt: string | null
          id: string
          limitations: string | null
          locator: string | null
          project_id: string
          research_question_id: string | null
          source_id: string | null
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          claim: string
          confidence?: number | null
          created_at?: string
          created_by_run_id?: string | null
          evidence_type?: string
          excerpt?: string | null
          id?: string
          limitations?: string | null
          locator?: string | null
          project_id: string
          research_question_id?: string | null
          source_id?: string | null
          verification_status?: string
        }
        Update: {
          claim?: string
          confidence?: number | null
          created_at?: string
          created_by_run_id?: string | null
          evidence_type?: string
          excerpt?: string | null
          id?: string
          limitations?: string | null
          locator?: string | null
          project_id?: string
          research_question_id?: string | null
          source_id?: string | null
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "evidence_created_by_run_id_fkey"
            columns: ["created_by_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evidence_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evidence_research_question_id_fkey"
            columns: ["research_question_id"]
            isOneToOne: false
            referencedRelation: "research_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evidence_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      experiments: {
        Row: {
          completed_at: string | null
          created_at: string
          hypothesis_id: string | null
          id: string
          interpretation: string | null
          method: string | null
          project_id: string
          question: string | null
          results: string | null
          started_at: string | null
          status: string
          success_criteria: NonNullable<Json>
          title: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          hypothesis_id?: string | null
          id?: string
          interpretation?: string | null
          method?: string | null
          project_id: string
          question?: string | null
          results?: string | null
          started_at?: string | null
          status?: string
          success_criteria?: NonNullable<Json>
          title: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          hypothesis_id?: string | null
          id?: string
          interpretation?: string | null
          method?: string | null
          project_id?: string
          question?: string | null
          results?: string | null
          started_at?: string | null
          status?: string
          success_criteria?: NonNullable<Json>
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "experiments_hypothesis_id_fkey"
            columns: ["hypothesis_id"]
            isOneToOne: false
            referencedRelation: "hypotheses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "experiments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      hypotheses: {
        Row: {
          assumptions: NonNullable<Json>
          confidence: number | null
          created_at: string
          created_by_run_id: string | null
          disconfirming_evidence: string | null
          id: string
          project_id: string
          rationale: string | null
          statement: string
          status: string
          title: string
          updated_at: string
          workstream_id: string | null
        }
        ComputedFields: never
        Insert: {
          assumptions?: NonNullable<Json>
          confidence?: number | null
          created_at?: string
          created_by_run_id?: string | null
          disconfirming_evidence?: string | null
          id?: string
          project_id: string
          rationale?: string | null
          statement: string
          status?: string
          title: string
          updated_at?: string
          workstream_id?: string | null
        }
        Update: {
          assumptions?: NonNullable<Json>
          confidence?: number | null
          created_at?: string
          created_by_run_id?: string | null
          disconfirming_evidence?: string | null
          id?: string
          project_id?: string
          rationale?: string | null
          statement?: string
          status?: string
          title?: string
          updated_at?: string
          workstream_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hypotheses_created_by_run_id_fkey"
            columns: ["created_by_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hypotheses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hypotheses_workstream_id_fkey"
            columns: ["workstream_id"]
            isOneToOne: false
            referencedRelation: "workstreams"
            referencedColumns: ["id"]
          },
        ]
      }
      methodology_release_items: {
        Row: {
          artifact_id: string
          content_hash: string | null
          created_at: string
          id: string
          included_level: string
          notes: string | null
          release_id: string
          sort_order: number
          version_label: string
        }
        ComputedFields: never
        Insert: {
          artifact_id: string
          content_hash?: string | null
          created_at?: string
          id?: string
          included_level: string
          notes?: string | null
          release_id: string
          sort_order?: number
          version_label: string
        }
        Update: {
          artifact_id?: string
          content_hash?: string | null
          created_at?: string
          id?: string
          included_level?: string
          notes?: string | null
          release_id?: string
          sort_order?: number
          version_label?: string
        }
        Relationships: [
          {
            foreignKeyName: "methodology_release_items_artifact_id_fkey"
            columns: ["artifact_id"]
            isOneToOne: false
            referencedRelation: "artifacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "methodology_release_items_release_id_fkey"
            columns: ["release_id"]
            isOneToOne: false
            referencedRelation: "methodology_releases"
            referencedColumns: ["id"]
          },
        ]
      }
      methodology_releases: {
        Row: {
          approved_by: string | null
          changelog: string | null
          code: string
          created_at: string
          id: string
          notes: string | null
          project_id: string
          published_at: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          changelog?: string | null
          code: string
          created_at?: string
          id?: string
          notes?: string | null
          project_id: string
          published_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          approved_by?: string | null
          changelog?: string | null
          code?: string
          created_at?: string
          id?: string
          notes?: string | null
          project_id?: string
          published_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "methodology_releases_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      observations: {
        Row: {
          alternative_explanations: string | null
          author: string | null
          context: string | null
          created_at: string
          created_by_run_id: string | null
          id: string
          interpretation: string | null
          observation: string
          observed_at: string | null
          project_id: string
          sensitivity: string
          workstream_id: string | null
        }
        ComputedFields: never
        Insert: {
          alternative_explanations?: string | null
          author?: string | null
          context?: string | null
          created_at?: string
          created_by_run_id?: string | null
          id?: string
          interpretation?: string | null
          observation: string
          observed_at?: string | null
          project_id: string
          sensitivity?: string
          workstream_id?: string | null
        }
        Update: {
          alternative_explanations?: string | null
          author?: string | null
          context?: string | null
          created_at?: string
          created_by_run_id?: string | null
          id?: string
          interpretation?: string | null
          observation?: string
          observed_at?: string | null
          project_id?: string
          sensitivity?: string
          workstream_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "observations_created_by_run_id_fkey"
            columns: ["created_by_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "observations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "observations_workstream_id_fkey"
            columns: ["workstream_id"]
            isOneToOne: false
            referencedRelation: "workstreams"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          current_state: string | null
          id: string
          name: string
          principles: NonNullable<Json>
          purpose: string | null
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_state?: string | null
          id?: string
          name: string
          principles?: NonNullable<Json>
          purpose?: string | null
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_state?: string | null
          id?: string
          name?: string
          principles?: NonNullable<Json>
          purpose?: string | null
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      relations: {
        Row: {
          created_at: string
          created_by_run_id: string | null
          from_id: string
          from_type: string
          id: string
          notes: string | null
          project_id: string
          relation_type: string
          to_id: string
          to_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_run_id?: string | null
          from_id: string
          from_type: string
          id?: string
          notes?: string | null
          project_id: string
          relation_type: string
          to_id: string
          to_type: string
        }
        Update: {
          created_at?: string
          created_by_run_id?: string | null
          from_id?: string
          from_type?: string
          id?: string
          notes?: string | null
          project_id?: string
          relation_type?: string
          to_id?: string
          to_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "relations_created_by_run_id_fkey"
            columns: ["created_by_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      research_questions: {
        Row: {
          created_at: string
          id: string
          project_id: string
          question: string
          rationale: string | null
          status: string
          updated_at: string
          workstream_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          project_id: string
          question: string
          rationale?: string | null
          status?: string
          updated_at?: string
          workstream_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          project_id?: string
          question?: string
          rationale?: string | null
          status?: string
          updated_at?: string
          workstream_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "research_questions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "research_questions_workstream_id_fkey"
            columns: ["workstream_id"]
            isOneToOne: false
            referencedRelation: "workstreams"
            referencedColumns: ["id"]
          },
        ]
      }
      sources: {
        Row: {
          accessed_at: string | null
          authors: string | null
          created_at: string
          id: string
          license: string | null
          notes: string | null
          project_id: string
          published_at: string | null
          publisher: string | null
          repository: string | null
          source_status: string
          source_type: string
          title: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          accessed_at?: string | null
          authors?: string | null
          created_at?: string
          id?: string
          license?: string | null
          notes?: string | null
          project_id: string
          published_at?: string | null
          publisher?: string | null
          repository?: string | null
          source_status?: string
          source_type?: string
          title: string
          url?: string | null
        }
        Update: {
          accessed_at?: string | null
          authors?: string | null
          created_at?: string
          id?: string
          license?: string | null
          notes?: string | null
          project_id?: string
          published_at?: string | null
          publisher?: string | null
          repository?: string | null
          source_status?: string
          source_type?: string
          title?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sources_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      transcript_analyses: {
        Row: {
          agent_run_id: string | null
          analysis_mode: string
          completion_tokens: number | null
          context_payload: NonNullable<Json>
          created_at: string
          error_summary: string | null
          id: string
          latency_ms: number | null
          model_name: string | null
          output_markdown: string | null
          output_structured: NonNullable<Json>
          project_id: string | null
          prompt_tokens: number | null
          provider_label: string | null
          provider_mode: string | null
          recipe_id: string
          status: string
          total_tokens: number | null
          transcript_id: string
          updated_at: string
          validation: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          agent_run_id?: string | null
          analysis_mode?: string
          completion_tokens?: number | null
          context_payload?: NonNullable<Json>
          created_at?: string
          error_summary?: string | null
          id?: string
          latency_ms?: number | null
          model_name?: string | null
          output_markdown?: string | null
          output_structured?: NonNullable<Json>
          project_id?: string | null
          prompt_tokens?: number | null
          provider_label?: string | null
          provider_mode?: string | null
          recipe_id: string
          status?: string
          total_tokens?: number | null
          transcript_id: string
          updated_at?: string
          validation?: NonNullable<Json>
        }
        Update: {
          agent_run_id?: string | null
          analysis_mode?: string
          completion_tokens?: number | null
          context_payload?: NonNullable<Json>
          created_at?: string
          error_summary?: string | null
          id?: string
          latency_ms?: number | null
          model_name?: string | null
          output_markdown?: string | null
          output_structured?: NonNullable<Json>
          project_id?: string | null
          prompt_tokens?: number | null
          provider_label?: string | null
          provider_mode?: string | null
          recipe_id?: string
          status?: string
          total_tokens?: number | null
          transcript_id?: string
          updated_at?: string
          validation?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "transcript_analyses_agent_run_id_fkey"
            columns: ["agent_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transcript_analyses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transcript_analyses_transcript_id_fkey"
            columns: ["transcript_id"]
            isOneToOne: false
            referencedRelation: "transcripts"
            referencedColumns: ["id"]
          },
        ]
      }
      transcripts: {
        Row: {
          audio_duration_ms: number | null
          audio_mime_type: string | null
          audio_storage_bucket: string | null
          audio_storage_path: string | null
          content_hash: string | null
          created_at: string
          created_by_run_id: string | null
          id: string
          language: string | null
          mime_type: string | null
          notes: string | null
          original_filename: string | null
          project_id: string | null
          source_kind: string
          title: string
          transcript_status: string
          transcript_text: string
          updated_at: string
          workstream_id: string | null
        }
        ComputedFields: never
        Insert: {
          audio_duration_ms?: number | null
          audio_mime_type?: string | null
          audio_storage_bucket?: string | null
          audio_storage_path?: string | null
          content_hash?: string | null
          created_at?: string
          created_by_run_id?: string | null
          id?: string
          language?: string | null
          mime_type?: string | null
          notes?: string | null
          original_filename?: string | null
          project_id?: string | null
          source_kind?: string
          title: string
          transcript_status?: string
          transcript_text: string
          updated_at?: string
          workstream_id?: string | null
        }
        Update: {
          audio_duration_ms?: number | null
          audio_mime_type?: string | null
          audio_storage_bucket?: string | null
          audio_storage_path?: string | null
          content_hash?: string | null
          created_at?: string
          created_by_run_id?: string | null
          id?: string
          language?: string | null
          mime_type?: string | null
          notes?: string | null
          original_filename?: string | null
          project_id?: string | null
          source_kind?: string
          title?: string
          transcript_status?: string
          transcript_text?: string
          updated_at?: string
          workstream_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transcripts_created_by_run_id_fkey"
            columns: ["created_by_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transcripts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transcripts_workstream_id_fkey"
            columns: ["workstream_id"]
            isOneToOne: false
            referencedRelation: "workstreams"
            referencedColumns: ["id"]
          },
        ]
      }

      workstreams: {
        Row: {
          created_at: string
          description: string | null
          id: string
          priority: number | null
          project_id: string
          slug: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          priority?: number | null
          project_id: string
          slug: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          priority?: number | null
          project_id?: string
          slug?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workstreams_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      entity_exists: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  pavel: {
    Enums: {},
  },
} as const

