"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState(params.get("error") === "auth_not_configured" ? "На сервере не заданы WORKBENCH_PASSWORD и WORKBENCH_SESSION_SECRET." : "");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(json.error || "Не удалось войти");
      return;
    }
    router.push(params.get("next") || "/transcripts");
    router.refresh();
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <h1>Вход оператора</h1>
        <p className="muted">Рабочий стол закрыт паролем. Секреты остаются на сервере.</p>
        <label>Пароль</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        {error && <p className="danger">{error}</p>}
        <button className="btn" disabled={busy || !password}>{busy ? "Проверяю…" : "Войти"}</button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<p>Загрузка…</p>}>
      <LoginForm />
    </Suspense>
  );
}
