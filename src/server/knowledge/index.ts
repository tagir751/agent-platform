import { PostgresKnowledgeRepository } from "./postgres";
import { SnapshotKnowledgeRepository } from "./snapshot";
import type { KnowledgeRepository } from "./repository";

let cached: KnowledgeRepository | null = null;

export function resolveKnowledgeMode(): "snapshot" | "postgres" {
  const mode = (process.env.TAGIR_KNOWLEDGE_MODE || "auto").toLowerCase();
  if (mode === "snapshot") return "snapshot";
  if (mode === "postgres") return "postgres";
  return process.env.DATABASE_URL ? "postgres" : "snapshot";
}

export async function getKnowledgeRepository(): Promise<KnowledgeRepository> {
  if (cached) return cached;
  const mode = resolveKnowledgeMode();
  if (mode === "postgres") {
    try {
      const repo = new PostgresKnowledgeRepository();
      await repo.ping();
      cached = repo;
      return repo;
    } catch (error) {
      if ((process.env.TAGIR_KNOWLEDGE_MODE || "auto") === "postgres") {
        throw error;
      }
      cached = new SnapshotKnowledgeRepository();
      return cached;
    }
  }
  cached = new SnapshotKnowledgeRepository();
  return cached;
}

export function resetKnowledgeRepositoryCache(): void {
  cached = null;
}

export type { KnowledgeRepository };
