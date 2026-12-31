import path from "node:path";

export function repoRoot(): string {
  return process.cwd();
}

export function dataDir(): string {
  return path.resolve(repoRoot(), process.env.TAGIR_DATA_DIR || ".data");
}

export function snapshotPath(): string {
  return path.resolve(repoRoot(), "knowledge/fixtures/local_snapshot.json");
}

export function recipesDir(): string {
  return path.resolve(repoRoot(), "recipes");
}
