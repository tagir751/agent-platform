"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function RunsPage() {
  const [runs, setRuns] = useState<any[]>([]);
  useEffect(() => {
    fetch("/api/runs").then((r) => r.json()).then((json) => setRuns(json.runs || []));
  }, []);
  return (
    <div>
      <h1>Результаты и история запусков</h1>
      {runs.length === 0 && <p className="muted">История пуста.</p>}
      <div className="grid">
        {runs.map((run) => (
          <article className="card" key={run.id}>
            <div className="row">
              <span className="badge">{run.status}</span>
              <span className={`badge ${run.provider_mode === "mock" ? "mock" : ""}`}>{run.provider_label}</span>
            </div>
            <h3><Link href={run.status === "awaiting_context_confirmation" ? `/inspector/${run.id}` : `/runs/${run.id}`}>{run.task}</Link></h3>
            <p className="muted">{run.recipe_id} · {run.release_code} · {run.created_at}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
