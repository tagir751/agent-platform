import { persistenceStatus } from "./db/persistence";
import { getKnowledgeRepository, resolveKnowledgeMode } from "./knowledge";
import { SnapshotKnowledgeRepository } from "./knowledge/snapshot";
import { providerStatus } from "./providers";
import type { SystemStatus } from "./types";

export async function getSystemStatus(): Promise<SystemStatus> {
  const repo = await getKnowledgeRepository();
  const provider = providerStatus();
  const persistence = persistenceStatus();
  const [projects, artifacts, relations, releases, active] = await Promise.all([
    repo.listProjects(),
    repo.listArtifacts({ include_content: false }),
    repo.listRelations(),
    repo.listReleases(),
    repo.getActivePublishedRelease(),
  ]);
  let live = false;
  if (resolveKnowledgeMode() === "postgres" || process.env.DATABASE_URL) {
    live = repo.mode === "postgres";
  }
  return {
    knowledge_mode: repo.mode,
    knowledge_label: repo.label,
    provider_mode: provider.mode,
    provider_label: provider.label,
    provider_configured: provider.configured,
    provider_error: provider.error,
    live_db_reachable: live,
    snapshot_available: await new SnapshotKnowledgeRepository().ping(),
    persistence_mode: persistence.mode,
    persistence_label: persistence.label,
    persistence_durable: persistence.durable,
    persistence_error: persistence.error,
    active_release: active
      ? { code: active.code, status: active.status, approved_by: active.approved_by }
      : null,
    counts: {
      projects: projects.length,
      artifacts: artifacts.length,
      relations: relations.length,
      releases: releases.length,
    },
  };
}
