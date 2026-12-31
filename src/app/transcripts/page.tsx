"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

export default function TranscriptsPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [notes, setNotes] = useState("");
  const [project, setProject] = useState("");
  const [workstream, setWorkstream] = useState("");
  const [recipe, setRecipe] = useState("transcript_analysis");
  const [preview, setPreview] = useState(true);
  const [filename, setFilename] = useState("");
  const [projects, setProjects] = useState<any[]>([]);
  const [workstreams, setWorkstreams] = useState<any[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [transcripts, setTranscripts] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/projects").then((r) => r.json()),
      fetch("/api/recipes").then((r) => r.json()),
      fetch("/api/transcripts").then((r) => r.json()),
    ]).then(([projectJson, recipeJson, transcriptJson]) => {
      setProjects(projectJson.projects || []);
      setWorkstreams(projectJson.workstreams || []);
      setRecipes(recipeJson.recipes || []);
      setTranscripts(transcriptJson.transcripts || []);
      if (transcriptJson.error) setError(transcriptJson.error);
    });
  }, []);

  const visibleWorkstreams = useMemo(
    () => workstreams.filter((item) => !project || item.project_slug === project),
    [workstreams, project],
  );

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(txt|md|markdown)$/i.test(file.name)) {
      setError("В MVP можно загрузить только .txt или .md. Аудио появится позже.");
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
        workstream_slug: workstream || null,
        recipe_id: recipe,
        preview_mode: preview,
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
    <div>
      <div className="topbar">
        <div>
          <h1>Аудиозаписи и анализ</h1>
          <p className="muted">
            MVP принимает уже расшифрованный текст. Загрузка аудио и STT будут добавлены отдельно, без ломки текущих карточек.
          </p>
        </div>
      </div>

      <div className="grid cols-2">
        <section className="card grid">
          <div>
            <label>Название записи</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Встреча с руководителем, 12 марта" />
          </div>
          <div>
            <label>Транскрипт</label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Вставьте расшифрованный текст встречи, интервью или видео"
              style={{ minHeight: 220 }}
            />
          </div>
          <div>
            <label>Или загрузите .txt / .md</label>
            <input type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" onChange={(e) => onFile(e.target.files?.[0])} />
            {filename && <p className="muted">Файл: {filename}</p>}
          </div>
          <div className="grid cols-2">
            <div>
              <label>Проект</label>
              <select value={project} onChange={(e) => { setProject(e.target.value); setWorkstream(""); }}>
                <option value="">Без проекта</option>
                {projects.map((item) => (
                  <option key={item.slug} value={item.slug}>{item.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Направление</label>
              <select value={workstream} onChange={(e) => setWorkstream(e.target.value)} disabled={!project}>
                <option value="">Не выбрано</option>
                {visibleWorkstreams.map((item) => (
                  <option key={`${item.project_slug}-${item.slug}`} value={item.slug}>{item.title}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label>Режим анализа</label>
            <select value={recipe} onChange={(e) => setRecipe(e.target.value)}>
              <option value="transcript_analysis">transcript_analysis · разбор записи</option>
              <option value="meeting_analysis">meeting_analysis · разбор встречи</option>
              {recipes
                .filter((item) => !["transcript_analysis", "meeting_analysis"].includes(item.recipe_id))
                .map((item) => (
                  <option key={item.recipe_id} value={item.recipe_id}>{item.recipe_id} · {item.status}</option>
                ))}
            </select>
          </div>
          <div>
            <label>Заметки</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Контекст записи, цель разбора, ограничения" />
          </div>
          <label className="row">
            <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} style={{ width: "auto" }} />
            preview_mode для черновиков рецептов
          </label>
          <p className="muted">Сначала сохраняется транскрипт и собирается контекст. Генерация DeepSeek начинается только после проверки в инспекторе.</p>
          {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
          <button className="btn" disabled={busy} onClick={submit}>{busy ? "Сохраняю и собираю контекст…" : "Сохранить и собрать контекст"}</button>
        </section>

        <section className="card">
          <h2>Прошлые записи</h2>
          {transcripts.length === 0 && <p className="muted">Транскриптов ещё нет.</p>}
          {transcripts.map((item) => (
            <article key={item.id} style={{ marginBottom: 14 }}>
              <strong><Link href={`/transcripts/${item.id}`}>{item.title}</Link></strong>
              <div className="muted">
                {item.source_kind} · {item.transcript_status} · {item.project_slug || "без проекта"} · {item.created_at}
              </div>
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
