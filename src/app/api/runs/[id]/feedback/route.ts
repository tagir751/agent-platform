import { NextRequest, NextResponse } from "next/server";
import { createFeedbackProposal } from "@/server/validation/feedback";
import { getRun } from "@/server/tasks/store";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const run = getRun(id);
  if (!run) return NextResponse.json({ error: "Запуск не найден" }, { status: 404 });
  const body = await request.json();
  if (!body.correction) return NextResponse.json({ error: "Нужен текст исправления" }, { status: 400 });
  const proposal = createFeedbackProposal(id, String(body.correction));
  return NextResponse.json({ proposal });
}
