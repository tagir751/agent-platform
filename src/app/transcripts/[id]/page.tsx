"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AnalysisResult } from "@/components/AnalysisResult";

export default function TranscriptDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/transcripts/${params.id}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.error) setError(json.error);
        setData(json);
      });
  }, [params.id]);

  async function rerun() {
    const response = await fetch(`/api/transcripts/${params.id}/rerun`, { method: "POST" });
    const json = await response.json();
    if (json.run?.id) router.push(`/inspector/${json.run.id}`);
  }

  if (error) return <p className="danger">{error}</p>;
  if (!data?.transcript) return <p>Загрузка транскрипта…</p>;
  const transcript = data.transcript;
  const latestRun = (data.runs || []).find((run: any) => run.status === "succeeded") || (data.runs || [])[0];
  return (
    <div className="workbench-page">
      <p className="muted"><Link href="/transcripts">К списку записей</Link></p>
      <h1>{transcript.title}</h1>
      <p className="muted">{transcript.project_slug || "без проекта"} · {new Date(transcript.created_at).toLocaleString("ru-RU")}</p>
      {transcript.notes && <p>{transcript.notes}</p>}
      <section className="analysis-section">
        <h2>Текст записи</h2>
        <div className="transcript-body">{transcript.transcript_text}</div>
      </section>
      {latestRun ? (
        <AnalysisResult run={latestRun} transcriptTitle={transcript.title} onRerun={rerun} />
      ) : (
        <p className="muted">Анализов ещё нет.</p>
      )}
    </div>
  );
}
