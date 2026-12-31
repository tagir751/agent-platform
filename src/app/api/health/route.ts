import { NextResponse } from "next/server";
import { redactSecrets } from "@/server/db/errors";
import { persistenceStatus } from "@/server/db/persistence";
import { hasDatabaseUrl, pingDatabase } from "@/server/db/pool";
import { getKnowledgeRepository, resolveKnowledgeMode } from "@/server/knowledge";
import { providerStatus } from "@/server/providers";

function safeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return redactSecrets(message).replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://[redacted]");
}

export async function GET() {
  const persistence = persistenceStatus();
  const provider = providerStatus();
  let dbReachable = false;
  let dbError: string | undefined;
  if (hasDatabaseUrl()) {
    try {
      dbReachable = await pingDatabase();
    } catch (error) {
      dbError = safeError(error);
    }
  }

  let knowledgeOk = false;
  try {
    const repo = await getKnowledgeRepository();
    knowledgeOk = await repo.ping();
  } catch (error) {
    dbError = dbError || safeError(error);
  }

  const productionNeedsDb = process.env.NODE_ENV === "production" || process.env.TAGIR_REQUIRE_DB === "true";
  const ok =
    knowledgeOk &&
    persistence.mode !== "unconfigured" &&
    (!productionNeedsDb || (persistence.durable && dbReachable));

  return NextResponse.json(
    {
      ok,
      app: "tagir-workbench",
      ready: ok,
      knowledge_mode: resolveKnowledgeMode(),
      knowledge_ok: knowledgeOk,
      persistence: {
        mode: persistence.mode,
        durable: persistence.durable,
        error: persistence.error,
      },
      database: {
        configured: hasDatabaseUrl(),
        reachable: dbReachable,
        error: dbError,
      },
      provider: {
        mode: provider.mode,
        label: provider.label,
        configured: provider.configured,
        error: provider.error,
      },
    },
    { status: ok ? 200 : 503 },
  );
}
