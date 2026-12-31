"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

export default function ArtifactPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch(`/api/artifacts/${params.id}`).then((r) => r.json()).then(setData);
  }, [params.id]);

  if (!data?.artifact) return <p>Загрузка документа…</p>;
  const artifact = data.artifact;
  return (
    <div>
      <div className="row">
        <span className="badge">{artifact.level}</span>
        <span className="badge">{artifact.evidence_status}</span>
        <span className="badge">{artifact.approval_status}</span>
      </div>
      <h1>{artifact.title}</h1>
      <p className="muted">{artifact.id} · {artifact.version_label} · hash {artifact.content_hash || "curated"}</p>
      <p className="muted">Источник: {artifact.repo || artifact.project_slug} {artifact.path || ""}</p>
      <article className="card pre">{artifact.content_md || artifact.description}</article>
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Связи</h2>
        {(data.relations || []).length === 0 && <p className="muted">Связей нет.</p>}
        {(data.relations || []).map((rel: any) => (
          <p key={rel.id}>{rel.relation_type}: {rel.from_type}:{rel.from_id} → {rel.to_type}:{rel.to_id}</p>
        ))}
      </section>
    </div>
  );
}
