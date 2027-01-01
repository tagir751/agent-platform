export interface TranscriptSegment {
  id: "full" | "beginning" | "middle" | "end";
  text: string;
}

export function extractThematicQueries(text: string): TranscriptSegment[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [{ id: "full", text: "" }];
  if (normalized.length <= 2400) {
    return [{ id: "full", text: normalized }];
  }
  const third = Math.floor(normalized.length / 3);
  const overlap = Math.min(400, Math.floor(third / 4));
  return [
    { id: "full", text: normalized },
    { id: "beginning", text: normalized.slice(0, third + overlap) },
    { id: "middle", text: normalized.slice(Math.max(0, third - overlap), third * 2 + overlap) },
    { id: "end", text: normalized.slice(Math.max(0, third * 2 - overlap)) },
  ];
}

export function retrievalCorpus(task: string, retrievalText?: string | null): string {
  const extra = (retrievalText || "").trim();
  if (!extra) return task;
  if (task.includes(extra.slice(0, 80))) return extra.length > task.length ? extra : task;
  return `${task}\n${extra}`;
}
