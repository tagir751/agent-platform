import pg from "pg";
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

const { Pool } = pg;

function asEvidence(value: string | null | undefined): EvidenceStatus {
  const allowed: EvidenceStatus[] = ["FACT", "IMPLEMENTED", "TESTED", "OBSERVED", "HYPOTHESIS", "PROPOSAL", "UNKNOWN"];
  return allowed.includes(value as EvidenceStatus) ? (value as EvidenceStatus) : "UNKNOWN";
}

function asLevel(value: string | null | undefined, workstream: string | null, project: string): MethodologyLevel {
  if (value === "L1_core" || value === "L2_methods_tools" || value === "L3_applications" || value === "trajectory") {
    return value;
  }
  if (workstream === "core") return "L1_core";
  if (workstream === "methodology-tools") return "L2_methods_tools";
  if (project === "tagir-trajectory") return "trajectory";
  return "L3_applications";
}

export class PostgresKnowledgeRepository implements KnowledgeRepository {
  readonly mode = "postgres" as const;
  readonly label = "Live PostgreSQL (schema pavel)";
  private pool: pg.Pool;

  constructor(connectionString = process.env.DATABASE_URL) {
    if (!connectionString) {
      throw new Error("DATABASE_URL is required for PostgresKnowledgeRepository");
    }
    this.pool = new Pool({
      connectionString,
      max: 4,
      ssl: connectionString.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
  }

  async ping(): Promise<boolean> {
    const result = await this.pool.query("select 1 as ok");
    return result.rows[0]?.ok === 1;
  }

  async listProjects(): Promise<ProjectRecord[]> {
    const result = await this.pool.query(
      `select id, slug, name, status, purpose from pavel.projects order by slug`,
    );
    return result.rows;
  }

  async listWorkstreams(): Promise<WorkstreamRecord[]> {
    const result = await this.pool.query(
      `select p.slug as project_slug, w.slug, w.title, w.status
       from pavel.workstreams w
       join pavel.projects p on p.id = w.project_id
       order by p.slug, w.slug`,
    );
    return result.rows;
  }

  async listArtifacts(query: ArtifactQuery = {}): Promise<ArtifactRecord[]> {
    const params: unknown[] = [];
    const where: string[] = ["a.approval_status <> 'superseded'"];
    if (query.project_slug) {
      params.push(query.project_slug);
      where.push(`p.slug = $${params.length}`);
    }
    if (query.ids?.length) {
      params.push(query.ids);
      where.push(`a.id = any($${params.length}::uuid[])`);
    }
    if (query.search?.trim()) {
      params.push(query.search.trim());
      where.push(`(a.search_tsv @@ websearch_to_tsquery('russian', $${params.length}) or a.title ilike '%' || $${params.length} || '%')`);
    }
    const contentSelect = query.include_content === false ? "null::text as content_md" : "a.content_md";
    const result = await this.pool.query(
      `select a.id, a.title, p.slug as project_slug, w.slug as workstream_slug, a.artifact_type,
              a.approval_status, a.status, a.version_label, a.content_hash, a.canonical_url,
              a.description, ${contentSelect},
              a.provenance->>'evidence_status' as evidence_status,
              a.provenance->>'repo' as repo,
              a.provenance->>'path' as path,
              a.provenance->>'branch' as branch,
              a.provenance->>'methodology_level' as methodology_level
       from pavel.artifacts a
       join pavel.projects p on p.id = a.project_id
       left join pavel.workstreams w on w.id = a.workstream_id
       where ${where.join(" and ")}
       order by a.title`,
      params,
    );
    return result.rows
      .map((row) => this.mapArtifact(row))
      .filter((row) => (query.level ? row.level === query.level : true));
  }

  async getArtifact(id: string): Promise<ArtifactRecord | null> {
    const rows = await this.listArtifacts({ ids: [id], include_content: true });
    return rows[0] ?? null;
  }

  async listRelations(filter: { artifact_id?: string; relation_type?: string } = {}): Promise<RelationRecord[]> {
    const params: unknown[] = [];
    const where: string[] = [];
    if (filter.relation_type) {
      params.push(filter.relation_type);
      where.push(`r.relation_type = $${params.length}`);
    }
    if (filter.artifact_id) {
      params.push(filter.artifact_id);
      where.push(`(r.from_id = $${params.length} or r.to_id = $${params.length})`);
    }
    const result = await this.pool.query(
      `select r.id, r.relation_type, r.from_type, r.from_id, r.to_type, r.to_id,
              p.slug as project_slug, r.notes
       from pavel.relations r
       join pavel.projects p on p.id = r.project_id
       ${where.length ? `where ${where.join(" and ")}` : ""}`,
      params,
    );
    return result.rows;
  }

  async listReleases(): Promise<ReleaseRecord[]> {
    const releases = await this.pool.query(
      `select r.id, r.code, r.title, r.status, r.approved_by, r.published_at, p.slug as project_slug, r.notes
       from pavel.methodology_releases r
       join pavel.projects p on p.id = r.project_id
       order by r.created_at`,
    );
    const items = await this.pool.query(
      `select ri.release_id, ri.artifact_id, ri.included_level, ri.version_label, ri.content_hash,
              ri.sort_order, ri.notes, a.title
       from pavel.methodology_release_items ri
       join pavel.artifacts a on a.id = ri.artifact_id
       order by ri.sort_order`,
    );
    return releases.rows.map((release) => ({
      ...release,
      published_at: release.published_at ? new Date(release.published_at).toISOString() : null,
      items: items.rows
        .filter((item) => item.release_id === release.id)
        .map((item) => ({
          artifact_id: item.artifact_id,
          included_level: item.included_level,
          version_label: item.version_label,
          content_hash: item.content_hash,
          sort_order: item.sort_order,
          notes: item.notes,
          title: item.title,
        })),
    }));
  }

  async getRelease(code: string): Promise<ReleaseRecord | null> {
    const all = await this.listReleases();
    return all.find((release) => release.code === code) ?? null;
  }

  async getActivePublishedRelease(): Promise<ReleaseRecord | null> {
    const all = await this.listReleases();
    return all.find((release) => release.status === "published") ?? null;
  }

  private mapArtifact(row: Record<string, unknown>): ArtifactRecord {
    return {
      id: String(row.id),
      title: String(row.title),
      project_slug: String(row.project_slug),
      workstream_slug: (row.workstream_slug as string) ?? null,
      artifact_type: (row.artifact_type as string) ?? null,
      level: asLevel(row.methodology_level as string, (row.workstream_slug as string) ?? null, String(row.project_slug)),
      evidence_status: asEvidence(row.evidence_status as string),
      approval_status: String(row.approval_status),
      status: String(row.status),
      version_label: (row.version_label as string) ?? null,
      content_hash: (row.content_hash as string) ?? null,
      canonical_url: (row.canonical_url as string) ?? null,
      repo: (row.repo as string) ?? null,
      path: (row.path as string) ?? null,
      branch: (row.branch as string) ?? null,
      description: (row.description as string) ?? null,
      content_md: (row.content_md as string) ?? null,
    };
  }
}
