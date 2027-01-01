"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function WorkbenchPage() {
  const [status, setStatus] = useState<any>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);

  useEffect(() => {
    Promise.all([
      fetch("/api/status").then((r) => r.json()),
      fetch("/api/projects").then((r) => r.json()),
      fetch("/api/runs").then((r) => r.json()),
    ]).then(([statusJson, projectsJson, runsJson]) => {
      setStatus(statusJson);
      setProjects(projectsJson.projects || []);
      setRuns((runsJson.runs || []).slice(0, 6));
    });
  }, []);

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Рабочий стол</h1>
          <p className="muted">Четыре проекта, активная редакция и последние запуски. Режим системы виден сразу.</p>
        </div>
        {status && (
          <div className="row">
            <span className="badge">{status.knowledge_label}</span>
            <span className={`badge ${status.provider_mode === "mock" ? "mock" : ""}`}>{status.provider_label}</span>
          </div>
        )}
      </div>

      {status && (
        <div className="grid cols-4" style={{ marginBottom: 16 }}>
          <div className="card"><div className="muted">Проекты</div><strong>{status.counts.projects}</strong></div>
          <div className="card"><div className="muted">Артефакты</div><strong>{status.counts.artifacts}</strong></div>
          <div className="card"><div className="muted">Связи</div><strong>{status.counts.relations}</strong></div>
          <div className="card">
            <div className="muted">Активная редакция</div>
            <strong>{status.active_release?.code || "нет"}</strong>
            <div className="muted">{status.active_release?.status} · {status.active_release?.approved_by}</div>
          </div>
        </div>
      )}

      <div className="grid cols-2">
        <section className="card">
          <h2>Проекты</h2>
          {projects.map((project) => (
            <article key={project.slug} style={{ marginBottom: 12 }}>
              <strong>{project.name}</strong>
              <div className="muted">{project.slug} · {project.status}</div>
              <p>{project.purpose}</p>
            </article>
          ))}
        </section>
        <section className="card">
          <h2>Последние запуски</h2>
          {runs.length === 0 && <p className="muted">Запусков ещё нет. Начните с постановки задачи.</p>}
          {runs.map((run) => (
            <p key={run.id}>
              <Link href={run.status === "awaiting_context_confirmation" ? `/inspector/${run.id}` : `/runs/${run.id}`}>
                {run.task.slice(0, 80)}
              </Link>
              <span className="muted"> · {run.status}</span>
            </p>
          ))}
          <div className="row">
            <Link className="btn" href="/transcripts">Разобрать запись</Link>
            <Link className="btn secondary" href="/tasks">Поставить задачу</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
