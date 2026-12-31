import { NextRequest, NextResponse } from "next/server";
import { rebuildContext } from "@/server/tasks/runner";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  try {
    const packet = await rebuildContext(id, body.included_ids);
    return NextResponse.json({ packet });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
