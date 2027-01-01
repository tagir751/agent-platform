"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function TranscriptsPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [notes, setNotes] = useState("");
  const [project, setProject] = useState("");
  const [recipe, setRecipe] = useState("transcript_analysis");
  const [filename, setFilename] = useState("");
  const [projects, setProjects] = useState<any[]>([]);
  const [transcripts, setTranscripts] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/projects").then((r) => r.json()),
      fetch("/api/transcripts").then((r) => r.json()),
    ]).then(([projectJson, transcriptJson]) => {
      setProjects(projectJson.projects || []);
      setTranscripts(transcriptJson.transcripts || []);
      if (transcriptJson.error) setError(transcriptJson.error);
    });
  }, []);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(txt|md|markdown)$/i.test(file.name)) {
      setError("Можно загрузить только .txt или .md.");
      return;
    }
    const content = await file.text();
    setText(content);
    setFilename(file.name);
    if (!title) setTitle(file.name.replace(/\.(txt|md|markdown)$/i, ""));
    setError("");
  }

  async function submit() {
    setBusy(true);
    setError("");
    const response = await fetch("/api/transcripts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title,
        transcript_text: text,
        notes,
        project_slug: project || null,
        recipe_id: recipe,
        preview_mode: true,
        source_kind: filename ? "uploaded_text" : "pasted_text",
        original_filename: filename || null,
      }),
    });
    const json = await response.json();
    setBusy(false);
    if (!response.ok || json.run?.status === "failed") {
      setError(json.error || json.run?.error_summary || "Не удалось сохранить транскрипт и собрать контекст");
      return;
    }
    router.push(`/inspector/${json.run.id}`);
  }

  return (
    <div className="workbench-page">
      <div className="topbar">
        <div>
          <h1>Аудиозаписи и анализ</h1>
          <p className="muted">Вставьте готовый транскрипт или загрузите `.txt` / `.md`. Сначала проверяется контекст, затем строится разбор.</p>
        </div>
      </div>

      <div className="split">
        <section className="panel">
          <label>Название записи</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Встреча с руководителем, 12 марта" />
          <label>Транскрипт</label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Вставьте расшифрованный текст встречи, интервью или видео"
            style={{ minHeight: 220 }}
          />
          <label>Или загрузите .txt / .md</label>
          <input type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" onChange={(e) => onFile(e.target.files?.[0])} />
          {filename && <p className="muted">Файл: {filename}</p>}
          <div className="grid cols-2">
            <div>
              <label>Проект</label>
              <select value={project} onChange={(e) => setProject(e.target.value)}>
                <option value="">Без проекта</option>
                {projects.map((item) => (
                  <option key={item.slug} value={item.slug}>{item.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Режим анализа</label>
              <select value={recipe} onChange={(e) => setRecipe(e.target.value)}>
                <option value="transcript_analysis">Разбор записи</option>
                <option value="meeting_analysis">Разбор встречи</option>
              </select>
            </div>
          </div>
          <label>Заметки</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Цель разбора и ограничения" />
          {error && <p className="danger">{error}</p>}
          <button className="btn" disabled={busy} onClick={submit}>{busy ? "Собираю контекст…" : "Сохранить и собрать контекст"}</button>
        </section>

        <section className="panel">
          <h2>Прошлые записи</h2>
          {transcripts.length === 0 && <p className="muted">Транскриптов ещё нет.</p>}
          {transcripts.map((item) => (
            <article key={item.id} className="history-item">
              <strong><Link href={`/transcripts/${item.id}`}>{item.title}</Link></strong>
              <div className="muted">{item.project_slug || "без проекта"} · {new Date(item.created_at).toLocaleString("ru-RU")}</div>
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
