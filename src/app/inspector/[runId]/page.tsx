"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

export default function InspectorPage() {
  const params = useParams<{ runId: string }>();
  const router = useRouter();
  const [run, setRun] = useState<any>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/runs/${params.runId}`).then((r) => r.json()).then((json) => {
      setRun(json.run);
      const next: Record<string, boolean> = {};
      for (const item of json.run?.context?.stages?.stage3_expanded || []) next[item.artifact_id] = item.included;
      setSelected(next);
    });
  }, [params.runId]);

  const includedIds = useMemo(() => Object.entries(selected).filter(([, on]) => on).map(([id]) => id), [selected]);

  async function confirm() {
    setBusy(true);
    const response = await fetch(`/api/runs/${params.runId}/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ included_ids: includedIds }),
    });
    const json = await response.json();
    setBusy(false);
    if (json.run?.status === "failed") {
      setRun(json.run);
      return;
    }
    if (!response.ok) {
      setRun((prev: any) => ({ ...prev, error_summary: json.error || "Не удалось запустить генерацию" }));
      return;
    }
    if (json.run) router.push(`/runs/${json.run.id}`);
  }

  if (!run?.context) return <p>Загрузка инспектора…</p>;
  const packet = run.context;
  return (
    <div>
      <h1>Инспектор контекста</h1>
      <p className="muted">Проверьте редакцию, рецепт и каждый документ до генерации.</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <span className="badge">{packet.release.code} · {packet.release.status}</span>
        <span className="badge warn">{packet.recipe.recipe_id} · {packet.recipe.status}</span>
        <span className="badge">{packet.knowledge_mode}</span>
        {packet.preview_mode && <span className="badge warn">preview_mode</span>}
      </div>
      <div className="grid cols-2">
        <section className="card">
          <h2>Stage 0 — ядро</h2>
          <div className="pre">{packet.stages.stage0_core}</div>
        </section>
        <section className="card">
          <h2>Stage 1 — маршрутизация</h2>
          {packet.stages.stage1_routing.reasons.map((reason: string) => <p key={reason}>{reason}</p>)}
          <p className="muted">{packet.budget.label}</p>
          <p>Бюджет: {packet.budget.chars_used} / {packet.budget.chars_limit} символов, ≈ {packet.budget.tokens_approx} токенов.</p>
          <p>Граф: hops={packet.graph.hops_used}, рёбер={packet.graph.edges.length}{packet.graph.capped ? ", достигнут лимит" : ""}.</p>
        </section>
      </div>
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Stage 2–3 — документы</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Вкл.</th>
              <th>Документ</th>
              <th>Почему включён</th>
            </tr>
          </thead>
          <tbody>
            {packet.stages.stage3_expanded.map((item: any) => (
              <tr key={item.artifact_id}>
                <td>
                  <input
                    type="checkbox"
                    checked={Boolean(selected[item.artifact_id])}
                    onChange={(e) => setSelected((prev) => ({ ...prev, [item.artifact_id]: e.target.checked }))}
                    style={{ width: "auto" }}
                  />
                </td>
                <td>
                  <strong>{item.title}</strong>
                  <div className="muted">{item.level} · {item.evidence_status} · hop {item.hop}</div>
                  <div className="muted">{item.source}</div>
                  <div className="muted">{item.artifact_id}</div>
                </td>
                <td>{item.why_included}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {run.error_summary && <p style={{ color: "var(--danger)" }}>{run.error_summary}</p>}
        <button className="btn" disabled={busy} onClick={confirm} style={{ marginTop: 12 }}>
          {busy ? "Запускаю…" : "Подтвердить и запустить"}
        </button>
      </section>
    </div>
  );
}
