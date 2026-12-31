import { NextResponse } from "next/server";
import { getKnowledgeRepository } from "@/server/knowledge";

export async function GET() {
  const repo = await getKnowledgeRepository();
  const releases = await repo.listReleases();
  return NextResponse.json({
    releases: releases.map((release) => ({
      id: release.id,
      code: release.code,
      title: release.title,
      status: release.status,
      approved_by: release.approved_by,
      published_at: release.published_at,
      item_count: release.items.length,
    })),
  });
}
