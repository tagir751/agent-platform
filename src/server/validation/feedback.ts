import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { dataDir } from "../paths";
import type { FeedbackProposal, RootCause } from "../types";

const RULES: Array<{ cause: RootCause; needles: string[] }> = [
  { cause: "knowledge_gap", needles: ["нет в базе", "не хватило знания", "документ отсутствует", "не нашлось"] },
  { cause: "recipe_gap", needles: ["рецепт", "процедур", "шаг пропущен", "не тот порядок"] },
  { cause: "retrieval_gap", needles: ["не тот документ", "контекст", "не извлек", "релевант"] },
  { cause: "provider_gap", needles: ["модель", "провайдер", "галлюцин", "mock"] },
  { cause: "provenance_gap", needles: ["источник", "hash", "происхожд", "ссылк"] },
  { cause: "runtime_error", needles: ["ошибка сервера", "упал", "timeout", "исключен"] },
  { cause: "ambiguity", needles: ["неясно", "двусмысл", "можно понять", "неоднознач"] },
];

export function classifyCorrection(text: string): RootCause {
  const lower = text.toLowerCase();
  for (const rule of RULES) {
    if (rule.needles.some((needle) => lower.includes(needle))) return rule.cause;
  }
  return "ambiguity";
}

function proposalsPath(): string {
  return path.join(dataDir(), "proposals.json");
}

export function listProposals(): FeedbackProposal[] {
  const file = proposalsPath();
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, "utf8")) as FeedbackProposal[];
}

export function createFeedbackProposal(runId: string, correction: string): FeedbackProposal {
  const root = classifyCorrection(correction);
  const proposal: FeedbackProposal = {
    id: randomUUID(),
    run_id: runId,
    correction,
    root_cause: root,
    status: "draft",
    auto_published: false,
    proposed_change: `Черновик минимального изменения по причине ${root}. Публикация только после решения автора.`,
    regression_test_candidate: `Проверить, что повторный запуск не воспроизводит исходную ошибку: ${correction.slice(0, 180)}`,
    created_at: new Date().toISOString(),
  };
  fs.mkdirSync(dataDir(), { recursive: true });
  const all = listProposals();
  all.unshift(proposal);
  fs.writeFileSync(proposalsPath(), JSON.stringify(all, null, 2));
  return proposal;
}
