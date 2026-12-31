/**
 * Live checklist after DATABASE_URL, migration 0008 and DEEPSEEK_API_KEY are configured.
 * Does not print secrets. Run on the Beget host:
 *   npm run verify:live
 */
export {};

const base = process.env.WORKBENCH_BASE_URL || "http://127.0.0.1:3000";

async function check(name: string, ok: boolean, detail: string) {
  console.log(`${ok ? "OK" : "FAIL"}  ${name}: ${detail}`);
  if (!ok) process.exitCode = 1;
}

const health = await fetch(`${base}/api/health`).then((r) => r.json());
await check("health", Boolean(health.ok), `ready=${health.ready} db=${health.database?.reachable}`);
await check("no-db-url-leak", !JSON.stringify(health).includes("postgresql://"), "health payload has no connection string");

if (process.env.WORKBENCH_PASSWORD) {
  const login = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: process.env.WORKBENCH_PASSWORD }),
  });
  await check("login", login.ok, `status=${login.status}`);
}

console.log("Дальше вручную: вставить транскрипт, подтвердить контекст, убедиться что provider_mode=deepseek и цитаты есть в исходном тексте.");
console.log("Не запускайте этот скрипт с секретами в argv. Ключи только в серверном env.");
