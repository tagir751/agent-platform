"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

export default function RunDetailPage() {
  const params = useParams<{ id: string }>();
  const [run, setRun] = useState<any>(null);
  const [correction, setCorrection] = useState("");
  const [proposal, setProposal] = useState<any>(null);

  useEffect(() => {
    fetch(`/api/runs/${params.id}`).then((r) => r.json()).then((json) => setRun(json.run));
  }, [params.id]);

  async function sendFeedback() {
    const response = await fetch(`/api/runs/${params.id}/feedback`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ correction }),
    });
    const json = await response.json();
    setProposal(json.proposal);
  }

  if (!run) return <p>Загрузка запуска…</p>;
  return (
    <div>
      <h1>Результат запуска</h1>
      <div className="row">
        <span className="badge">{run.status}</span>
        <span className={`badge ${run.provider_mode === "mock" ? "mock" : ""}`}>{run.provider_label}</span>
        <span className="badge">{run.knowledge_mode}</span>
      </div>
      {run.mock_disclaimer && <p className="card" style={{ marginTop: 12 }}>{run.mock_disclaimer}</p>}
      {run.error_summary && <p className="card" style={{ marginTop: 12, color: "var(--danger)" }}>{run.error_summary}</p>}
      {run.transcript_id && (
        <p style={{ marginTop: 12 }}>
          <Link href={`/transcripts/${run.transcript_id}`}>Открыть транскрипт</Link>
        </p>
      )}
      {run.usage && (
        <p className="muted">
          Модель: {run.model_name || "UNKNOWN"} · токены: {run.usage.total_tokens ?? "UNKNOWN"} · время: {run.usage.latency_ms ?? "UNKNOWN"} мс
        </p>
      )}
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Markdown</h2>
        <div className="pre">{run.output_markdown || "Результата ещё нет."}</div>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Структурированный результат</h2>
        <div className="pre">{JSON.stringify(run.output_structured || {}, null, 2)}</div>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Проверки валидатора</h2>
        {(run.validation?.metrics || []).map((metric: any) => (
          <p key={metric.name}><strong>{metric.name}</strong>: {metric.score} · {metric.passed ? "ok" : "review"}</p>
        ))}
        {(run.validation?.checks || []).map((check: any) => (
          <p key={check.id}>{check.passed ? "✓" : "✗"} {check.id}: {check.detail}</p>
        ))}
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Provenance</h2>
        <div className="pre">{JSON.stringify(run.provenance || {}, null, 2)}</div>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Предложить исправление</h2>
        <textarea value={correction} onChange={(e) => setCorrection(e.target.value)} placeholder="Что исправить и почему" />
        <button className="btn" onClick={sendFeedback} style={{ marginTop: 8 }}>Создать черновик предложения</button>
        {proposal && (
          <div className="pre" style={{ marginTop: 12 }}>
            Причина: {proposal.root_cause}{"\n"}
            Статус: {proposal.status}{"\n"}
            Автопубликация: {String(proposal.auto_published)}{"\n"}
            {proposal.proposed_change}
          </div>
        )}
      </section>
    </div>
  );
}
