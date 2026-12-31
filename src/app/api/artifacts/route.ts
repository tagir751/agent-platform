import { NextRequest, NextResponse } from "next/server";
import { getKnowledgeRepository } from "@/server/knowledge";

export async function GET(request: NextRequest) {
  const repo = await getKnowledgeRepository();
  const { searchParams } = request.nextUrl;
  const artifacts = await repo.listArtifacts({
    search: searchParams.get("q") || undefined,
    level: searchParams.get("level") || undefined,
    project_slug: searchParams.get("project") || undefined,
    include_content: false,
  });
  return NextResponse.json({ artifacts, knowledge_mode: repo.mode });
}
