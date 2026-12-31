import type {
  ArtifactRecord,
  ProjectRecord,
  RelationRecord,
  ReleaseRecord,
  WorkstreamRecord,
} from "../types";

export interface ArtifactQuery {
  project_slug?: string;
  level?: string;
  search?: string;
  ids?: string[];
  include_content?: boolean;
}

export interface KnowledgeRepository {
  readonly mode: "snapshot" | "postgres";
  readonly label: string;
  listProjects(): Promise<ProjectRecord[]>;
  listWorkstreams(): Promise<WorkstreamRecord[]>;
  listArtifacts(query?: ArtifactQuery): Promise<ArtifactRecord[]>;
  getArtifact(id: string): Promise<ArtifactRecord | null>;
  listRelations(filter?: { artifact_id?: string; relation_type?: string }): Promise<RelationRecord[]>;
  listReleases(): Promise<ReleaseRecord[]>;
  getRelease(code: string): Promise<ReleaseRecord | null>;
  getActivePublishedRelease(): Promise<ReleaseRecord | null>;
  ping(): Promise<boolean>;
}
