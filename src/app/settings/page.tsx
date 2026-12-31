"use client";

import { useEffect, useState } from "react";

export default function SettingsPage() {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(setData);
  }, []);
  if (!data) return <p>Загрузка настроек…</p>;
  const status = data.status;
  return (
    <div>
      <h1>Настройки</h1>
      <div className="grid cols-2">
        <section className="card">
          <h2>Провайдер</h2>
          <p>{status.provider_label}</p>
          <p className="muted">Режим: {status.provider_mode}</p>
          <p className="muted">Ключ на сервере задан: {status.provider_configured ? "да" : "нет"}</p>
          {status.provider_error && <p style={{ color: "var(--danger)" }}>{status.provider_error}</p>}
          <p className="muted">Браузер не получает секреты и DATABASE_URL.</p>
        </section>
        <section className="card">
          <h2>Хранение истории</h2>
          <p>{status.persistence_label}</p>
          <p className="muted">Режим: {status.persistence_mode}</p>
          <p className="muted">Надёжное хранение: {status.persistence_durable ? "да" : "нет, локальный JSON только для разработки"}</p>
          {status.persistence_error && <p style={{ color: "var(--danger)" }}>{status.persistence_error}</p>}
        </section>
        <section className="card">
          <h2>Знания</h2>
          <p>{status.knowledge_label}</p>
          <p className="muted">Живая БД доступна: {status.live_db_reachable ? "да" : "нет"}</p>
          <p className="muted">Снимок доступен: {status.snapshot_available ? "да" : "нет"}</p>
        </section>
        <section className="card">
          <h2>Поиск</h2>
          <p>Снимок: {data.search.snapshot}</p>
          <p>PostgreSQL: {data.search.postgres}</p>
        </section>
        <section className="card">
          <h2>Рецепты и возможности</h2>
          {data.recipes.map((recipe: any) => (
            <p key={recipe.recipe_id}>{recipe.recipe_id} v{recipe.version} · {recipe.status} · {recipe.capabilities.join(", ")}</p>
          ))}
        </section>
      </div>
    </div>
  );
}
