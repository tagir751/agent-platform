import type { ArtifactRecord, ReleaseRecord, RetrievalMode, TaskType } from "../types";

const PROFILE_BOOST: Record<TaskType, string[]> = {
  edu_proposal: ["принцип", "роль", "ии", "образовательн", "srl", "sdl", "элиф", "пилот", "субъектн"],
  meeting_analysis: ["наблюден", "интерпретац", "субъектн", "противореч", "протокол", "свидетельств", "двойн"],
  research: ["исследован", "свидетельств", "противореч", "гипотез", "доказатель", "unknown"],
  document_synthesis: ["ядро", "методик", "кейс", "синтез", "карта", "реестр"],
  transcript_analysis: ["наблюден", "интерпретац", "субъектн", "противореч", "протокол", "свидетельств", "двойн", "стенограмм"],
};

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-zа-яё0-9+]+/gi, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3);
}

export function scoreArtifact(artifact: ArtifactRecord, task: string, taskType: TaskType): number {
  const hay = `${artifact.title}\n${artifact.description || ""}\n${artifact.content_md || ""}\n${artifact.path || ""}`.toLowerCase();
  const tokens = tokenize(task);
  let score = 0;
  for (const token of tokens) {
    if (hay.includes(token)) score += artifact.title.toLowerCase().includes(token) ? 3 : 1;
  }
  for (const boost of PROFILE_BOOST[taskType]) {
    if (hay.includes(boost)) score += 1.5;
  }
  if (artifact.level === "L1_core") score += 2;
  return score;
}

export function selectByLevel(
  artifacts: ArtifactRecord[],
  release: ReleaseRecord,
  task: string,
  taskType: TaskType,
  mode: RetrievalMode,
): ArtifactRecord[] {
  const byId = new Map(artifacts.map((item) => [item.id, item]));
  const releaseItems = release.items
    .map((item) => byId.get(item.artifact_id))
    .filter((item): item is ArtifactRecord => Boolean(item));

  const l1 = releaseItems.filter((item) => item.level === "L1_core");
  const scored = (level: ArtifactRecord["level"], limit: number) =>
    releaseItems
      .filter((item) => item.level === level)
      .map((item) => ({ item, score: scoreArtifact(item, task, taskType) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((row) => row.item);

  const limits =
    mode === "global_synthesis"
      ? { l2: 8, l3: 6 }
      : mode === "temporal_historical"
        ? { l2: 5, l3: 4 }
        : { l2: 4, l3: 3 };

  const selected = [...l1, ...scored("L2_methods_tools", limits.l2), ...scored("L3_applications", limits.l3)];

  if (mode === "temporal_historical") {
    const trajectory = artifacts.filter((item) => item.level === "trajectory").slice(0, 3);
    selected.push(...trajectory);
  }

  if (mode === "global_synthesis") {
    const extras = releaseItems.filter((item) =>
      /contradiction|evidence_register|реестр свидетельств|противореч/i.test(`${item.title} ${item.path || ""}`),
    );
    selected.push(...extras);
  }

  const seen = new Set<string>();
  return selected.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}
