import type { RecipeDocument, ReleaseRecord } from "../types";

export class ReleaseGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReleaseGuardError";
  }
}

export function assertReleaseAllowed(release: ReleaseRecord | null, previewMode: boolean): ReleaseRecord {
  if (!release) {
    throw new ReleaseGuardError("Редакция методологии не найдена.");
  }
  if (release.status === "published") {
    if (!release.approved_by) {
      throw new ReleaseGuardError("Опубликованная редакция без approved_by отклонена.");
    }
    return release;
  }
  if (release.status === "draft") {
    if (!previewMode) {
      throw new ReleaseGuardError(
        `Черновик редакции ${release.code} нельзя выдавать как утверждённый выпуск. Включите preview_mode для явного просмотра.`,
      );
    }
    return release;
  }
  throw new ReleaseGuardError(`Редакция ${release.code} имеет статус ${release.status} и не может использоваться.`);
}

export function assertRecipeAllowed(recipe: RecipeDocument | null, previewMode: boolean): RecipeDocument {
  if (!recipe) {
    throw new ReleaseGuardError("Рецепт не найден.");
  }
  if (recipe.status === "published") return recipe;
  if (recipe.status === "draft") {
    if (!previewMode) {
      throw new ReleaseGuardError(
        `Черновик рецепта ${recipe.recipe_id} нельзя запускать без preview_mode. Черновик не должен выглядеть как опубликованная процедура.`,
      );
    }
    return recipe;
  }
  throw new ReleaseGuardError(`Рецепт ${recipe.recipe_id} имеет недопустимый статус.`);
}

export function canAgentPublish(): false {
  return false;
}
