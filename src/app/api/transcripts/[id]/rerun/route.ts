import { NextResponse } from "next/server";
import { jsonError } from "@/server/http";
import { createTaskRun } from "@/server/tasks/runner";
import { getTranscript } from "@/server/transcripts/store";

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const transcript = await getTranscript(id);
    if (!transcript) return NextResponse.json({ error: "Транскрипт не найден" }, { status: 404 });
    const run = await createTaskRun({
      task: `Повторный разбор транскрипта: ${transcript.title}`,
      task_type: "transcript_analysis",
      recipe_id: "transcript_analysis",
      project_slug: transcript.project_slug,
      workstream_slug: transcript.workstream_slug,
      preview_mode: true,
      transcript_id: transcript.id,
      retrieval_text: transcript.transcript_text,
    });
    return NextResponse.json({ run });
  } catch (error) {
    return jsonError(error, 400);
  }
}
