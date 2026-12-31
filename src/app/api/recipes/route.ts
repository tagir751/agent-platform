import { NextResponse } from "next/server";
import { listRecipes } from "@/server/recipes/loader";

export async function GET() {
  return NextResponse.json({
    recipes: listRecipes().map((recipe) => ({
      recipe_id: recipe.recipe_id,
      version: recipe.version,
      status: recipe.status,
      task_type: recipe.task_type,
      description: recipe.description,
    })),
  });
}
