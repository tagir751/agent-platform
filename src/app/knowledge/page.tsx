"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const LEVELS = [
  { id: "", label: "Все" },
  { id: "L1_core", label: "L1 Ядро" },
  { id: "L2_methods_tools", label: "L2 Методики" },
  { id: "L3_applications", label: "L3 Применения" },
  { id: "trajectory", label: "Траектория" },
];

export default function KnowledgePage() {
  const [level, setLevel] = useState("");
  const [q, setQ] = useState("");
  const [artifacts, setArtifacts] = useState<any[]>([]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (level) params.set("level", level);
    if (q) params.set("q", q);
    fetch(`/api/artifacts?${params}`).then((r) => r.json()).then((json) => setArtifacts(json.artifacts || []));
  }, [level, q]);

  return (
    <div>
      <h1>База знаний</h1>
      <p className="muted">Документы разделены по уровням. Карточка показывает статус, доказательность, источник и версию.</p>
      <div className="row" style={{ margin: "16px 0" }}>
        {LEVELS.map((item) => (
          <button key={item.id} className={`btn ${level === item.id ? "" : "secondary"}`} onClick={() => setLevel(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <input placeholder="Поиск по базе" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="grid" style={{ marginTop: 16 }}>
        {artifacts.map((artifact) => (
          <article className="card" key={artifact.id}>
            <div className="row">
              <span className="badge">{artifact.level}</span>
              <span className="badge">{artifact.evidence_status}</span>
              <span className="badge">{artifact.approval_status}</span>
            </div>
            <h3><Link href={`/knowledge/${artifact.id}`}>{artifact.title}</Link></h3>
            <p className="muted">{artifact.project_slug} · {artifact.version_label || "без версии"} · {artifact.repo || "кураторский"}</p>
            <p>{artifact.description}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
