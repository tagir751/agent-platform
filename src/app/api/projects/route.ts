import { NextResponse } from "next/server";
import { getKnowledgeRepository } from "@/server/knowledge";

export async function GET() {
  const repo = await getKnowledgeRepository();
  const [projects, workstreams] = await Promise.all([repo.listProjects(), repo.listWorkstreams()]);
  return NextResponse.json({ projects, workstreams, knowledge_mode: repo.mode, knowledge_label: repo.label });
}
