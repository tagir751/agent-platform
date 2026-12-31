import { NextResponse } from "next/server";
import { listRuns } from "@/server/tasks/store";

export async function GET() {
  return NextResponse.json({ runs: listRuns() });
}
