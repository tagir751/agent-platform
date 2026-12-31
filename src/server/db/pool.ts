import pg from "pg";

const { Pool } = pg;

let pool: pg.Pool | null = null;
let testClient: SqlClient | null = null;

export function setSqlClientForTests(client: SqlClient | null): void {
  testClient = client;
}

export function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function getPool(): pg.Pool {
  if (testClient) return testClient as unknown as pg.Pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required for PostgreSQL persistence");
  }
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 6,
      ssl: connectionString.includes("localhost") || connectionString.includes("127.0.0.1")
        ? undefined
        : { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function pingDatabase(): Promise<boolean> {
  if (!hasDatabaseUrl() && !testClient) return false;
  const result = await getPool().query("select 1 as ok");
  return result.rows[0]?.ok === 1;
}

export async function closePool(): Promise<void> {
  if (!pool) return;
  const current = pool;
  pool = null;
  await current.end();
}

export type SqlClient = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;
};
