import { NextResponse } from "next/server";
import { getKnowledgeRepository } from "@/server/knowledge";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const repo = await getKnowledgeRepository();
  const artifact = await repo.getArtifact(id);
  if (!artifact) return NextResponse.json({ error: "Документ не найден" }, { status: 404 });
  const relations = await repo.listRelations({ artifact_id: id });
  return NextResponse.json({ artifact, relations, knowledge_mode: repo.mode });
}
