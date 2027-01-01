import type { ArtifactRecord, RelationRecord } from "../types";

const ALLOWED_EDGES = new Set([
  "derived_from",
  "applies",
  "evidences",
  "tests",
  "supersedes",
  "contradicts",
  "based_on",
  "parallel_project",
]);

export interface GraphHop {
  artifact: ArtifactRecord;
  hop: number;
  relation_type: string;
  from_id: string;
  path: string[];
}

export function expandGraph(options: {
  seeds: ArtifactRecord[];
  artifacts: ArtifactRecord[];
  relations: RelationRecord[];
  allowTwoHop: boolean;
  cap: number;
  allowedIds?: Set<string>;
}): { hops: GraphHop[]; edges: Array<{ from_id: string; to_id: string; relation_type: string; hop: number }>; capped: boolean } {
  const allowed = options.allowedIds;
  const eligible = options.artifacts.filter((item) => {
    if (item.approval_status === "superseded" || item.status === "superseded") return false;
    if (allowed && !allowed.has(item.id)) return false;
    return true;
  });
  const byId = new Map(eligible.map((item) => [item.id, item]));
  const seedIds = new Set(options.seeds.filter((item) => byId.has(item.id)).map((item) => item.id));
  const artifactRelations = options.relations.filter(
    (rel) =>
      ALLOWED_EDGES.has(rel.relation_type) &&
      rel.from_type === "artifacts" &&
      rel.to_type === "artifacts",
  );

  const hops: GraphHop[] = [];
  const edges: Array<{ from_id: string; to_id: string; relation_type: string; hop: number }> = [];
  const visited = new Set(seedIds);

  const neighbors = (id: string) =>
    artifactRelations.flatMap((rel) => {
      if (rel.from_id === id) return [{ other: rel.to_id, rel }];
      if (rel.to_id === id) return [{ other: rel.from_id, rel }];
      return [];
    });

  const walk = (fromIds: string[], hop: number) => {
    for (const fromId of fromIds) {
      for (const { other, rel } of neighbors(fromId)) {
        if (visited.has(other)) continue;
        const artifact = byId.get(other);
        if (!artifact) continue;
        if (hops.length >= options.cap) return true;
        visited.add(other);
        hops.push({
          artifact,
          hop,
          relation_type: rel.relation_type,
          from_id: fromId,
          path: [fromId, rel.relation_type, other],
        });
        edges.push({ from_id: fromId, to_id: other, relation_type: rel.relation_type, hop });
      }
    }
    return hops.length >= options.cap;
  };

  let capped = walk([...seedIds], 1);
  if (!capped && options.allowTwoHop) {
    capped = walk(
      hops.filter((item) => item.hop === 1).map((item) => item.artifact.id),
      2,
    );
  }
  return { hops, edges, capped };
}
