import { NextRequest, NextResponse } from "next/server";
import { confirmContextAndGenerate } from "@/server/tasks/runner";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  try {
    const run = await confirmContextAndGenerate(id, body.included_ids);
    return NextResponse.json({ run });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
