import { NextRequest, NextResponse } from "next/server";
import { createTaskRun } from "@/server/tasks/runner";

export async function POST(request: NextRequest) {
  const body = await request.json();
  if (!body.task || typeof body.task !== "string") {
    return NextResponse.json({ error: "Нужна формулировка задачи" }, { status: 400 });
  }
  const run = await createTaskRun({
    task: body.task,
    task_type: body.task_type,
    recipe_id: body.recipe_id,
    project_slug: body.project_slug,
    release_code: body.release_code,
    preview_mode: Boolean(body.preview_mode),
  });
  return NextResponse.json({ run });
}
