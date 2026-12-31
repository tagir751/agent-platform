import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/server/http";
import { createFeedbackProposal } from "@/server/validation/feedback";
import { getRun, saveRun } from "@/server/tasks/store";
import { persistTranscriptAnalysisFromRun } from "@/server/transcripts/analysis";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const run = await getRun(id);
    if (!run) return NextResponse.json({ error: "Запуск не найден" }, { status: 404 });
    const body = await request.json();
    if (!body.correction) return NextResponse.json({ error: "Нужен текст исправления" }, { status: 400 });
    const proposal = createFeedbackProposal(id, String(body.correction));
    run.operator_note = String(body.correction);
    await saveRun(run);
    await persistTranscriptAnalysisFromRun(run);
    return NextResponse.json({ proposal, operator_note: run.operator_note });
  } catch (error) {
    return jsonError(error, 503);
  }
}
