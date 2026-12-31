"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function TasksPage() {
  const router = useRouter();
  const [task, setTask] = useState("Подготовь предложение для директора образовательного центра");
  const [recipe, setRecipe] = useState("auto");
  const [preview, setPreview] = useState(true);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/recipes").then((r) => r.json()).then((json) => setRecipes(json.recipes || []));
  }, []);

  async function submit() {
    setBusy(true);
    setError("");
    const response = await fetch("/api/tasks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        task,
        recipe_id: recipe,
        task_type: recipe === "auto" ? "auto" : recipe,
        preview_mode: preview,
      }),
    });
    const json = await response.json();
    setBusy(false);
    if (!response.ok || json.run?.status === "failed") {
      setError(json.error || json.run?.error_summary || "Не удалось собрать контекст");
      return;
    }
    router.push(`/inspector/${json.run.id}`);
  }

  return (
    <div>
      <h1>Постановка задач</h1>
      <p className="muted">Сначала собирается контекст. Генерация начинается только после проверки в инспекторе.</p>
      <div className="card grid">
        <div>
          <label>Задача на обычном русском языке</label>
          <textarea value={task} onChange={(e) => setTask(e.target.value)} />
        </div>
        <div>
          <label>Рецепт</label>
          <select value={recipe} onChange={(e) => setRecipe(e.target.value)}>
            <option value="auto">Автомаршрут</option>
            {recipes.map((item) => (
              <option key={item.recipe_id} value={item.recipe_id}>
                {item.recipe_id} · {item.status}
              </option>
            ))}
          </select>
        </div>
        <label className="row">
          <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} style={{ width: "auto" }} />
          preview_mode для черновиков рецептов и редакций
        </label>
        <p className="muted">Все текущие рецепты имеют статус draft, поэтому для запуска нужен preview_mode. Редакция v0.8 уже published.</p>
        {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
        <button className="btn" disabled={busy} onClick={submit}>{busy ? "Собираю контекст…" : "Собрать контекст"}</button>
      </div>
    </div>
  );
}
