import { NextResponse } from "next/server";
import { jsonError } from "@/server/http";
import { getRun } from "@/server/tasks/store";
import { getTranscript, listAnalyses } from "@/server/transcripts/store";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const transcript = await getTranscript(id);
    if (!transcript) return NextResponse.json({ error: "Транскрипт не найден" }, { status: 404 });
    const analyses = await listAnalyses(id);
    const runs = (
      await Promise.all(analyses.map((item) => (item.agent_run_id ? getRun(item.agent_run_id) : Promise.resolve(null))))
    ).filter(Boolean);
    return NextResponse.json({ transcript, analyses, runs });
  } catch (error) {
    return jsonError(error, 503);
  }
}
