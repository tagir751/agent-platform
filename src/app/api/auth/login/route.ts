import { NextRequest, NextResponse } from "next/server";
import {
  authConfigured,
  createSessionCookieValue,
  loginRateLimit,
  passwordMatches,
  sessionCookieHeader,
} from "@/server/auth/session";

export async function POST(request: NextRequest) {
  if (!authConfigured()) {
    return NextResponse.json({ error: "Авторизация не настроена на сервере." }, { status: 503 });
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = loginRateLimit(ip);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Слишком много попыток входа. Повторите позже." },
      { status: 429, headers: { "retry-after": String(limit.retryAfterSec || 60) } },
    );
  }
  const body = await request.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";
  if (!passwordMatches(password)) {
    return NextResponse.json({ error: "Неверный пароль." }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true });
  response.headers.set("set-cookie", sessionCookieHeader(createSessionCookieValue()));
  return response;
}
