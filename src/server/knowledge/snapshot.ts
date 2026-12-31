import fs from "node:fs";
import { snapshotPath } from "../paths";
import type {
  ArtifactRecord,
  EvidenceStatus,
  MethodologyLevel,
  ProjectRecord,
  RelationRecord,
  ReleaseRecord,
  WorkstreamRecord,
} from "../types";
import type { ArtifactQuery, KnowledgeRepository } from "./repository";

interface SnapshotFile {
  label: string;
  honesty: string;
  projects: ProjectRecord[];
  workstreams: WorkstreamRecord[];
  releases: ReleaseRecord[];
  artifacts: ArtifactRecord[];
  relations: RelationRecord[];
}

function asEvidence(value: string | null | undefined): EvidenceStatus {
  const allowed: EvidenceStatus[] = ["FACT", "IMPLEMENTED", "TESTED", "OBSERVED", "HYPOTHESIS", "PROPOSAL", "UNKNOWN"];
  return allowed.includes(value as EvidenceStatus) ? (value as EvidenceStatus) : "UNKNOWN";
}

function asLevel(value: string | null | undefined): MethodologyLevel {
  if (value === "L1_core" || value === "L2_methods_tools" || value === "L3_applications" || value === "trajectory") {
    return value;
  }
  return "L3_applications";
}

export class SnapshotKnowledgeRepository implements KnowledgeRepository {
  readonly mode = "snapshot" as const;
  readonly label = "Local Snapshot / Fixture repository";
  private data: SnapshotFile;

  constructor(filePath = snapshotPath()) {
    this.data = JSON.parse(fs.readFileSync(filePath, "utf8")) as SnapshotFile;
  }

  async ping(): Promise<boolean> {
    return this.data.artifacts.length > 0;
  }

  async listProjects(): Promise<ProjectRecord[]> {
    return this.data.projects;
  }

  async listWorkstreams(): Promise<WorkstreamRecord[]> {
    return this.data.workstreams;
  }

  async listArtifacts(query: ArtifactQuery = {}): Promise<ArtifactRecord[]> {
    let rows = this.data.artifacts.map((row) => this.normalize(row, query.include_content !== false));
    if (query.project_slug) rows = rows.filter((row) => row.project_slug === query.project_slug);
    if (query.level) rows = rows.filter((row) => row.level === query.level);
    if (query.ids?.length) {
      const set = new Set(query.ids);
      rows = rows.filter((row) => set.has(row.id));
    }
    if (query.search?.trim()) {
      const needle = query.search.trim().toLowerCase();
      rows = rows.filter((row) =>
        [row.title, row.description, row.content_md, row.path, row.repo]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle)),
      );
    }
    return rows;
  }

  async getArtifact(id: string): Promise<ArtifactRecord | null> {
    const row = this.data.artifacts.find((item) => item.id === id);
    return row ? this.normalize(row, true) : null;
  }

  async listRelations(filter: { artifact_id?: string; relation_type?: string } = {}): Promise<RelationRecord[]> {
    return this.data.relations.filter((rel) => {
      if (filter.relation_type && rel.relation_type !== filter.relation_type) return false;
      if (filter.artifact_id && rel.from_id !== filter.artifact_id && rel.to_id !== filter.artifact_id) return false;
      return true;
    });
  }

  async listReleases(): Promise<ReleaseRecord[]> {
    return this.data.releases;
  }

  async getRelease(code: string): Promise<ReleaseRecord | null> {
    return this.data.releases.find((release) => release.code === code) ?? null;
  }

  async getActivePublishedRelease(): Promise<ReleaseRecord | null> {
    return this.data.releases.find((release) => release.status === "published") ?? null;
  }

  private normalize(row: ArtifactRecord, includeContent: boolean): ArtifactRecord {
    return {
      ...row,
      level: asLevel(row.level),
      evidence_status: asEvidence(row.evidence_status),
      content_md: includeContent ? row.content_md : null,
    };
  }
}
