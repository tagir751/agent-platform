"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

export default function TranscriptDetailPage() {
  const params = useParams<{ id: string }>();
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

  if (error) return <p style={{ color: "var(--danger)" }}>{error}</p>;
  if (!data?.transcript) return <p>Загрузка транскрипта…</p>;
  const transcript = data.transcript;
  return (
    <div>
      <h1>{transcript.title}</h1>
      <div className="row" style={{ marginBottom: 12 }}>
        <span className="badge">{transcript.source_kind}</span>
        <span className="badge">{transcript.transcript_status}</span>
        <span className="badge">{transcript.project_slug || "без проекта"}</span>
        {transcript.workstream_slug && <span className="badge">{transcript.workstream_slug}</span>}
      </div>
      {transcript.notes && <p className="muted">{transcript.notes}</p>}
      <section className="card">
        <h2>Текст записи</h2>
        <div className="pre">{transcript.transcript_text}</div>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Анализы</h2>
        {(data.analyses || []).length === 0 && <p className="muted">Анализов ещё нет.</p>}
        {(data.analyses || []).map((analysis: any) => (
          <article key={analysis.id} style={{ marginBottom: 16 }}>
            <div className="row">
              <span className="badge">{analysis.status}</span>
              <span className={`badge ${analysis.provider_mode === "mock" ? "mock" : ""}`}>{analysis.provider_label}</span>
              {analysis.model_name && <span className="badge">{analysis.model_name}</span>}
            </div>
            <p className="muted">
              {analysis.recipe_id}
              {analysis.total_tokens != null ? ` · ${analysis.total_tokens} ток.` : ""}
              {analysis.latency_ms != null ? ` · ${analysis.latency_ms} мс` : ""}
            </p>
            {analysis.agent_run_id && (
              <p>
                <Link href={analysis.status === "awaiting_context_confirmation" ? `/inspector/${analysis.agent_run_id}` : `/runs/${analysis.agent_run_id}`}>
                  Открыть запуск
                </Link>
              </p>
            )}
            {analysis.error_summary && <p style={{ color: "var(--danger)" }}>{analysis.error_summary}</p>}
            {analysis.output_markdown && <div className="pre">{analysis.output_markdown}</div>}
          </article>
        ))}
      </section>
    </div>
  );
}
