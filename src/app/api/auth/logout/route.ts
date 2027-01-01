import { NextResponse } from "next/server";
import { sessionCookieHeader } from "@/server/auth/session";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.headers.set("set-cookie", sessionCookieHeader("", true));
  return response;
}
