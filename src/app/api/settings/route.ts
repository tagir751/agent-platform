import { NextResponse } from "next/server";
import { getSystemStatus } from "@/server/status";
import { listRecipes } from "@/server/recipes/loader";

export async function GET() {
  const status = await getSystemStatus();
  return NextResponse.json({
    status,
    recipes: listRecipes().map((recipe) => ({
      recipe_id: recipe.recipe_id,
      status: recipe.status,
      version: recipe.version,
      capabilities: recipe.required_capabilities,
    })),
    search: {
      snapshot: "подстрочный поиск по заголовку, описанию и карточке снимка",
      postgres: "русский FTS pavel.artifacts.search_tsv + заголовок",
    },
    secrets_exposed_to_browser: false,
  });
}
