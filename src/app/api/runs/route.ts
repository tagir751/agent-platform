import { NextResponse } from "next/server";
import { jsonError } from "@/server/http";
import { listRuns } from "@/server/tasks/store";

export async function GET() {
  try {
    return NextResponse.json({ runs: await listRuns() });
  } catch (error) {
    return jsonError(error, 503);
  }
}
