export class PersistenceError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code = "persistence_error", status = 503) {
    super(message);
    this.name = "PersistenceError";
    this.code = code;
    this.status = status;
  }
}

export class ProviderConfigError extends Error {
  readonly code = "provider_not_configured";
  readonly status = 503;

  constructor(message: string) {
    super(message);
    this.name = "ProviderConfigError";
  }
}

export function redactSecrets(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer [redacted]")
    .replace(/(api[_-]?key|authorization|password|secret)\s*[:=]\s*\S+/gi, "$1=[redacted]");
}

export function isMissingRelationError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /relation .* does not exist|column .* does not exist/i.test(message);
}

export function missingMigrationMessage(): string {
  return "В схеме pavel нет таблиц модуля транскриптов. Примените миграцию supabase/migrations/0008_transcripts_and_workbench_runs.sql к проекту pavel-lab.";
}
