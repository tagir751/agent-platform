import { NextRequest, NextResponse } from "next/server";
import { authConfigured, authRequired, SESSION_COOKIE, verifySessionCookieValue } from "@/server/auth/session";

export async function GET(request: NextRequest) {
  const required = authRequired();
  const authenticated = !required || verifySessionCookieValue(request.cookies.get(SESSION_COOKIE)?.value);
  return NextResponse.json({
    required,
    configured: authConfigured(),
    authenticated,
  });
}
