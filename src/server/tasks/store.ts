import fs from "node:fs";
import path from "node:path";
import { dataDir } from "../paths";
import type { TaskRun } from "../types";

function runsPath(): string {
  return path.join(dataDir(), "runs.json");
}

export function listRuns(): TaskRun[] {
  const file = runsPath();
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, "utf8")) as TaskRun[];
}

export function getRun(id: string): TaskRun | null {
  return listRuns().find((run) => run.id === id) ?? null;
}

export function saveRun(run: TaskRun): TaskRun {
  fs.mkdirSync(dataDir(), { recursive: true });
  const all = listRuns().filter((item) => item.id !== run.id);
  all.unshift(run);
  fs.writeFileSync(runsPath(), JSON.stringify(all, null, 2));
  return run;
}
