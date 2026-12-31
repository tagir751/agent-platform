import type { RecipeDocument, TaskType } from "../types";
import { listRecipes } from "../recipes/loader";

const KEYWORDS: Record<TaskType, string[]> = {
  edu_proposal: [
    "предложен",
    "директор",
    "образовательн",
    "центр",
    "внедрен",
    "презентац",
    "пилот для",
    "колледж",
    "школ",
  ],
  meeting_analysis: [
    "встреч",
    "разбор",
    "стенограмм",
    "интервью",
    "собеседник",
    "сказал",
    "фрагмент",
    "наблюден",
  ],
  research: [
    "исслед",
    "свидетельств",
    "противореч",
    "гипотез",
    "обзор",
    "доказательн",
    "источник",
  ],
  document_synthesis: [
    "синтез",
    "сводк",
    "собери документ",
    "конспект",
    "суммар",
    "объедини",
    "несколько документ",
  ],
  transcript_analysis: [
    "транскрипт",
    "расшифров",
    "аудиозапис",
    "видеотекст",
    "стенограмм запис",
    "запись встреч",
  ],
};

export interface RoutingDecision {
  task_type: TaskType;
  recipe: RecipeDocument;
  reasons: string[];
  keywords: string[];
  scores: Record<TaskType, number>;
}

export function routeTask(task: string, explicitType?: string | null): RoutingDecision {
  const recipes = listRecipes();
  const text = task.toLowerCase();
  const scores = {
    edu_proposal: 0,
    meeting_analysis: 0,
    research: 0,
    document_synthesis: 0,
    transcript_analysis: 0,
  } as Record<TaskType, number>;
  const matched: Record<TaskType, string[]> = {
    edu_proposal: [],
    meeting_analysis: [],
    research: [],
    document_synthesis: [],
    transcript_analysis: [],
  };

  for (const [type, words] of Object.entries(KEYWORDS) as Array<[TaskType, string[]]>) {
    for (const word of words) {
      if (text.includes(word)) {
        scores[type] += 1;
        matched[type].push(word);
      }
    }
  }

  let taskType: TaskType = "research";
  const reasons: string[] = [];
  if (explicitType && explicitType !== "auto" && explicitType in scores) {
    taskType = explicitType as TaskType;
    reasons.push(`Тип задачи задан явно: ${taskType}.`);
  } else {
    const ranked = (Object.entries(scores) as Array<[TaskType, number]>).sort((a, b) => b[1] - a[1]);
    if (ranked[0][1] > 0) {
      taskType = ranked[0][0];
      reasons.push(`Автомаршрутизация выбрала ${taskType} по ключевым словам: ${matched[taskType].join(", ")}.`);
    } else {
      reasons.push("Явных маркеров типа задачи нет, выбран исследовательский маршрут research.");
    }
  }

  const recipe = recipes.find((item) => item.task_type === taskType);
  if (!recipe) {
    throw new Error(`Не найден рецепт для типа ${taskType}`);
  }
  reasons.push(`Рецепт ${recipe.recipe_id} v${recipe.version}, статус ${recipe.status}.`);
  reasons.push(`Уровни маршрута: ${recipe.required_levels.join(", ")}.`);
  reasons.push(`Режимы извлечения: ${recipe.retrieval_modes.join(", ")}.`);
  return { task_type: taskType, recipe, reasons, keywords: matched[taskType], scores };
}
