import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { authConfigured, authRequired, SESSION_COOKIE, verifySessionCookieValue } from "@/server/auth/session";

export const runtime = "nodejs";

const PUBLIC_PATHS = ["/login", "/api/health", "/api/auth/login", "/api/auth/session", "/manifest.webmanifest"];

function isPublic(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  if (pathname.startsWith("/_next/")) return true;
  if (pathname.startsWith("/favicon")) return true;
  return false;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!authRequired()) return NextResponse.next();
  if (isPublic(pathname)) return NextResponse.next();

  if (!authConfigured()) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Задайте WORKBENCH_PASSWORD и WORKBENCH_SESSION_SECRET на сервере. Рабочие маршруты закрыты." },
        { status: 503 },
      );
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("error", "auth_not_configured");
    return NextResponse.redirect(url);
  }

  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (verifySessionCookieValue(cookie)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Нужна авторизация оператора." }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|ico|webmanifest)$).*)"],
};
