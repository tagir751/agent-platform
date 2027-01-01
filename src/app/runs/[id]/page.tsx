"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AnalysisResult } from "@/components/AnalysisResult";

export default function RunDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [run, setRun] = useState<any>(null);
  const [title, setTitle] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/runs/${params.id}`)
      .then((r) => r.json())
      .then(async (json) => {
        setRun(json.run);
        if (json.run?.transcript_id) {
          const detail = await fetch(`/api/transcripts/${json.run.transcript_id}`).then((r) => r.json());
          setTitle(detail.transcript?.title || json.run.task || null);
        } else {
          setTitle(json.run?.task || null);
        }
      });
  }, [params.id]);

  async function rerun() {
    if (!run?.transcript_id) return;
    const response = await fetch(`/api/transcripts/${run.transcript_id}/rerun`, { method: "POST" });
    const json = await response.json();
    if (json.run?.id) router.push(`/inspector/${json.run.id}`);
  }

  if (!run) return <p>Загрузка запуска…</p>;
  return <AnalysisResult run={run} transcriptTitle={title} onRerun={run.transcript_id ? rerun : undefined} />;
}
