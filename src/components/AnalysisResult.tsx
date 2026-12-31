"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

function asAnalysis(value: any) {
  if (!value || value.schema !== "transcript_analysis") return null;
  return value;
}

export function AnalysisResult({
  run,
  transcriptTitle,
  onRerun,
}: {
  run: any;
  transcriptTitle?: string | null;
  onRerun?: () => void;
}) {
  const analysis = asAnalysis(run.output_structured);
  const [note, setNote] = useState(run.operator_note || "");
  const [saved, setSaved] = useState("");
  const markdown = run.output_markdown || "";

  const heading = transcriptTitle || run.task;

  const copy = async () => {
    await navigator.clipboard.writeText(markdown || analysis?.summary || "");
    setSaved("Результат скопирован");
  };

  const download = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(heading || "analiz").slice(0, 40)}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const saveNote = async () => {
    const response = await fetch(`/api/runs/${run.id}/feedback`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ correction: note }),
    });
    const json = await response.json();
    setSaved(json.error || "Заметка сохранена как черновик");
  };

  const artifacts = useMemo(() => run.context?.items || [], [run.context]);

  return (
    <div className="analysis">
      <header className="analysis-header">
        <div>
          <p className="eyebrow">Разбор записи</p>
          <h1>{heading}</h1>
          <p className="muted">
            {run.release_code} · {run.model_name || run.provider_label} · {new Date(run.updated_at || run.created_at).toLocaleString("ru-RU")}
          </p>
        </div>
        <div className="row">
          <span className={`badge ${run.status === "failed" ? "warn" : ""}`}>{statusLabel(run.status)}</span>
          <span className={`badge ${run.provider_mode === "mock" ? "mock" : ""}`}>{run.provider_label}</span>
        </div>
      </header>

      {run.mock_disclaimer && <p className="notice">{run.mock_disclaimer}</p>}
      {run.error_summary && <p className="danger">{run.error_summary}</p>}

      <div className="row analysis-actions">
        <button className="btn secondary" onClick={copy}>Скопировать результат</button>
        <button className="btn secondary" onClick={download}>Скачать Markdown</button>
        {run.transcript_id && <Link className="btn secondary" href={`/transcripts/${run.transcript_id}`}>Открыть транскрипт</Link>}
        {onRerun && <button className="btn secondary" onClick={onRerun}>Повторить анализ</button>}
      </div>

      {analysis ? (
        <>
          <section className="analysis-section">
            <h2>Краткое содержание</h2>
            <p className="lead">{analysis.summary}</p>
          </section>
          <Section title="Наблюдения" hint="OBSERVED" items={analysis.observations} render={(item: any) => (
            <>
              <p>{item.text}</p>
              <blockquote>{item.fragment}</blockquote>
            </>
          )} />
          <Section title="Значимые высказывания" items={analysis.quotes} render={(item: any) => (
            <>
              <blockquote>«{item.quote}»</blockquote>
              <p className="muted">{item.speaker || "Говорящий не указан"}</p>
            </>
          )} />
          <Section title="Интерпретации" hint="HYPOTHESIS" items={analysis.interpretations} render={(item: any) => (
            <>
              <p>{item.text}</p>
              <blockquote>{item.fragment}</blockquote>
            </>
          )} />
          <section className="analysis-section">
            <h2>Альтернативные объяснения</h2>
            <ol>{(analysis.alternative_explanations || []).map((item: string) => <li key={item}>{item}</li>)}</ol>
          </section>
          <section className="analysis-section">
            <h2>Противоречия и напряжения</h2>
            <ul>{(analysis.contradictions || []).map((item: string) => <li key={item}>{item}</li>)}</ul>
          </section>
          <section className="analysis-section">
            <h2>Решения и договорённости</h2>
            {(analysis.decisions || []).length === 0 && <p>UNKNOWN: явные решения в транскрипте не названы.</p>}
            <ul>{(analysis.decisions || []).map((item: any) => <li key={item.text}>{item.text}</li>)}</ul>
          </section>
          <section className="analysis-section">
            <h2>Следующие действия</h2>
            <ul>
              {(analysis.next_actions || []).map((item: any, index: number) => (
                <li key={`${item.task}-${index}`}>{item.task} · владелец: {item.owner} · срок: {item.deadline}</li>
              ))}
            </ul>
          </section>
          <section className="analysis-section">
            <h2>Связь с методологией TAGIR</h2>
            <ul className="method-links">
              {(analysis.methodology_links || []).map((item: any) => {
                const artifact = artifacts.find((row: any) => row.artifact_id === item.artifact_id);
                return (
                  <li key={item.artifact_id}>
                    <Link href={`/knowledge/${item.artifact_id}`}>{artifact?.title || item.principle}</Link>
                    <div className="muted">{artifact?.level} · {artifact?.evidence_status} · {artifact?.source}</div>
                    <p>{item.why}</p>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="analysis-section">
            <h2>Неизвестное</h2>
            <ul>{(analysis.unknowns || []).map((item: string) => <li key={item}>{item}</li>)}</ul>
          </section>
        </>
      ) : (
        <section className="analysis-section">
          <h2>Результат</h2>
          <p>{run.output_markdown || "Результата ещё нет."}</p>
        </section>
      )}

      <section className="analysis-section">
        <h2>Заметка или исправление</h2>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Что уточнить или исправить" />
        <button className="btn" onClick={saveNote} style={{ marginTop: 8 }}>Сохранить заметку</button>
        {saved && <p className="muted">{saved}</p>}
      </section>

      <details className="tech">
        <summary>Техническая информация</summary>
        <p>Модель: {run.model_name || "UNKNOWN"}</p>
        <p>Токены: {run.usage?.total_tokens ?? "UNKNOWN"} · время: {run.usage?.latency_ms ?? "UNKNOWN"} мс</p>
        <p>Режим знаний: {run.knowledge_mode}</p>
        <pre>{JSON.stringify({ validation: run.validation, provenance: run.provenance, structured: run.output_structured }, null, 2)}</pre>
      </details>
    </div>
  );
}

function Section({ title, hint, items, render }: { title: string; hint?: string; items: any[]; render: (item: any) => React.ReactNode }) {
  return (
    <section className="analysis-section">
      <h2>{title}{hint ? <span className="hint">{hint}</span> : null}</h2>
      {(items || []).map((item, index) => <div className="analysis-item" key={index}>{render(item)}</div>)}
    </section>
  );
}

function statusLabel(status: string) {
  const map: Record<string, string> = {
    awaiting_context_confirmation: "ожидает проверки контекста",
    succeeded: "готово",
    failed: "ошибка",
    running: "выполняется",
  };
  return map[status] || status;
}
