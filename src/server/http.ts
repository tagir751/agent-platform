import { NextResponse } from "next/server";
import { PersistenceError, ProviderConfigError } from "./db/errors";

export function jsonError(error: unknown, fallbackStatus = 400) {
  if (error instanceof PersistenceError || error instanceof ProviderConfigError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : String(error);
  return NextResponse.json({ error: message }, { status: fallbackStatus });
}
