import { NextResponse } from "next/server";
import { getRun } from "@/server/tasks/store";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const run = getRun(id);
  if (!run) return NextResponse.json({ error: "Запуск не найден" }, { status: 404 });
  return NextResponse.json({ run });
}
