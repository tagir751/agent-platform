import { getPool } from "./pool";

export async function appendActivityLog(input: {
  project_id: string | null | undefined;
  entity_type: string;
  entity_id?: string | null;
  action: string;
  actor?: string;
  details?: Record<string, unknown>;
  agent_run_id?: string | null;
}): Promise<void> {
  if (!input.project_id) return;
  await getPool().query(
    `insert into pavel.activity_log (project_id, entity_type, entity_id, action, actor, details, agent_run_id)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [
      input.project_id,
      input.entity_type,
      input.entity_id ?? null,
      input.action,
      input.actor ?? "workbench",
      JSON.stringify(input.details ?? {}),
      input.agent_run_id ?? null,
    ],
  );
}

export async function lookupProjectId(slug: string | null | undefined): Promise<string | null> {
  if (!slug) return null;
  const result = await getPool().query(`select id from pavel.projects where slug = $1`, [slug]);
  const id = result.rows[0]?.id;
  if (!id) throw new Error(`Проект ${slug} не найден в pavel.projects`);
  return String(id);
}

export async function lookupWorkstreamId(
  projectSlug: string | null | undefined,
  workstreamSlug: string | null | undefined,
): Promise<string | null> {
  if (!workstreamSlug) return null;
  if (!projectSlug) throw new Error("Направление можно указать только вместе с проектом");
  const result = await getPool().query(
    `select w.id
     from pavel.workstreams w
     join pavel.projects p on p.id = w.project_id
     where p.slug = $1 and w.slug = $2`,
    [projectSlug, workstreamSlug],
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error(`Направление ${workstreamSlug} не найдено в проекте ${projectSlug}`);
  return String(id);
}

export async function lookupReleaseId(code: string | null | undefined): Promise<string | null> {
  if (!code) return null;
  const result = await getPool().query(`select id from pavel.methodology_releases where code = $1`, [code]);
  return result.rows[0]?.id ? String(result.rows[0].id) : null;
}
