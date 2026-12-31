import fs from "node:fs";
import path from "node:path";
import { recipesDir } from "../paths";
import type { MethodologyLevel, RecipeDocument, RecipeStatus, RetrievalMode, TaskType } from "../types";

function parseYamlValue(raw: string): unknown {
  const value = raw.trim();
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "null") return null;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if ((value.startsWith("[") && value.endsWith("]")) || (value.startsWith("{") && value.endsWith("}"))) {
    return JSON.parse(value.replace(/'/g, '"'));
  }
  return value.replace(/^["']|["']$/g, "");
}

export function parseFrontmatter(markdown: string): { data: Record<string, unknown>; body: string } {
  if (!markdown.startsWith("---")) {
    throw new Error("Recipe is missing YAML frontmatter");
  }
  const end = markdown.indexOf("\n---", 3);
  if (end < 0) throw new Error("Recipe frontmatter is not closed");
  const yaml = markdown.slice(3, end).trim();
  const body = markdown.slice(end + 4).trim();
  const data: Record<string, unknown> = {};
  let currentList: string | null = null;
  for (const line of yaml.split("\n")) {
    if (!line.trim()) continue;
    const listItem = line.match(/^\s+-\s+(.*)$/);
    if (listItem && currentList) {
      const arr = (data[currentList] as unknown[]) || [];
      arr.push(parseYamlValue(listItem[1]));
      data[currentList] = arr;
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    currentList = null;
    if (kv[2] === "") {
      data[kv[1]] = [];
      currentList = kv[1];
    } else {
      data[kv[1]] = parseYamlValue(kv[2]);
    }
  }
  return { data, body };
}

function extractSectionItems(body: string, heading: string): string[] {
  const regex = new RegExp(`## ${heading}[\\s\\S]*?(?=\\n## |$)`, "i");
  const match = body.match(regex);
  if (!match) return [];
  return match[0]
    .split("\n")
    .map((line) => line.replace(/^\s*[-*]\s+/, "").replace(/^\s*\d+\.\s+/, "").trim())
    .filter((line) => line && !line.startsWith("#"));
}

export function loadRecipeFile(filePath: string): RecipeDocument {
  const markdown = fs.readFileSync(filePath, "utf8");
  const { data, body } = parseFrontmatter(markdown);
  const status = String(data.status) as RecipeStatus;
  if (status !== "draft" && status !== "published") {
    throw new Error(`Recipe ${filePath} has invalid status`);
  }
  return {
    recipe_id: String(data.recipe_id),
    version: String(data.version),
    status,
    task_type: String(data.task_type) as TaskType,
    description: String(data.description),
    required_levels: (data.required_levels as MethodologyLevel[]) || [],
    retrieval_modes: (data.retrieval_modes as RetrievalMode[]) || [],
    required_capabilities: (data.required_capabilities as string[]) || [],
    human_checkpoints: (data.human_checkpoints as string[]) || [],
    context_budget_chars: Number(data.context_budget_chars || 14000),
    context_budget_tokens_approx: Number(data.context_budget_tokens_approx || 3500),
    body,
    path: filePath,
    steps: extractSectionItems(body, "Процедура"),
    output_fields: extractSectionItems(body, "Контракт результата"),
    validation_checks: extractSectionItems(body, "Проверки"),
  };
}

export function listRecipes(): RecipeDocument[] {
  const root = recipesDir();
  if (!fs.existsSync(root)) return [];
  const recipes: RecipeDocument[] = [];
  for (const dir of fs.readdirSync(root)) {
    const file = path.join(root, dir, "recipe.md");
    if (fs.existsSync(file)) recipes.push(loadRecipeFile(file));
  }
  return recipes.sort((a, b) => a.recipe_id.localeCompare(b.recipe_id));
}

export function getRecipe(recipeId: string): RecipeDocument | null {
  return listRecipes().find((recipe) => recipe.recipe_id === recipeId) ?? null;
}
