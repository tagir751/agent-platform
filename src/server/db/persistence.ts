import { PersistenceError } from "./errors";
import { hasDatabaseUrl } from "./pool";

export type PersistenceMode = "postgres" | "json";

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === "production" || process.env.TAGIR_REQUIRE_DB === "true";
}

export function resolvePersistenceMode(): PersistenceMode {
  const requested = (process.env.TAGIR_PERSISTENCE || "auto").toLowerCase();
  const liveWriteFlag = process.env.TAGIR_LIVE_WRITE_RUNS;
  if (requested === "json") {
    if (isProductionRuntime() && process.env.TAGIR_ALLOW_JSON_PERSISTENCE !== "true") {
      throw new PersistenceError(
        "В production нельзя хранить историю запусков в локальном JSON. Задайте DATABASE_URL и TAGIR_PERSISTENCE=postgres.",
        "json_persistence_forbidden",
      );
    }
    return "json";
  }
  if (requested === "postgres") {
    if (!hasDatabaseUrl()) {
      throw new PersistenceError(
        "TAGIR_PERSISTENCE=postgres требует серверный DATABASE_URL. Строка подключения не должна попадать в браузер.",
        "database_url_missing",
      );
    }
    return "postgres";
  }
  if (liveWriteFlag === "false" && !isProductionRuntime()) {
    return "json";
  }
  if (hasDatabaseUrl()) return "postgres";
  if (isProductionRuntime()) {
    throw new PersistenceError(
      "Production требует DATABASE_URL: история запусков и транскрипты должны сохраняться в Supabase, а не в локальный JSON.",
      "database_url_missing",
    );
  }
  return "json";
}

export function persistenceStatus(): {
  mode: PersistenceMode | "unconfigured";
  label: string;
  durable: boolean;
  error?: string;
} {
  try {
    const mode = resolvePersistenceMode();
    if (mode === "postgres") {
      return { mode, label: "Supabase / PostgreSQL (schema pavel)", durable: true };
    }
    return {
      mode,
      label: "Local JSON fallback (.data). Только для локальной разработки без DATABASE_URL.",
      durable: false,
    };
  } catch (error) {
    return {
      mode: "unconfigured",
      label: "Persistence is not configured",
      durable: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
