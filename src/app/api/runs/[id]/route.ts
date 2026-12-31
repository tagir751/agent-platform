import { NextResponse } from "next/server";
import { jsonError } from "@/server/http";
import { getRun } from "@/server/tasks/store";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const run = await getRun(id);
    if (!run) return NextResponse.json({ error: "Запуск не найден" }, { status: 404 });
    return NextResponse.json({ run });
  } catch (error) {
    return jsonError(error, 503);
  }
}
