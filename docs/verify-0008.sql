-- Pre-apply and post-apply checks for 0008_transcripts_and_workbench_runs.sql
-- Run against pavel-lab. Do not paste secrets into the repository.

-- PRE-APPLY
-- 1. Live schema still has the 16 known tables and published v0.8.
select count(*) as table_count
from information_schema.tables
where table_schema = 'pavel' and table_type = 'BASE TABLE';

select code, status, approved_by,
       (select count(*) from pavel.methodology_release_items i where i.release_id = r.id) as items
from pavel.methodology_releases r
where code = 'TAGIR-METHODOLOGY v0.8';

select count(*) as projects from pavel.projects;
select count(*) as artifacts from pavel.artifacts;
select count(*) as relations from pavel.relations;

-- 2. New tables must be absent before the first apply.
select to_regclass('pavel.transcripts') as transcripts, to_regclass('pavel.transcript_analyses') as analyses;

-- POST-APPLY
-- 3. New tables exist, RLS is on, client roles have no grants.
select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'pavel' and c.relname in ('transcripts', 'transcript_analyses');

select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'pavel'
  and table_name in ('transcripts', 'transcript_analyses')
  and grantee in ('PUBLIC', 'anon', 'authenticated');

-- 4. Existing methodology and append-only log are intact.
select code, status, approved_by from pavel.methodology_releases where code = 'TAGIR-METHODOLOGY v0.8';
select tgname from pg_trigger where tgname = 'trg_activity_log_append_only';

-- 5. Workbench columns exist on agent_runs.
select column_name
from information_schema.columns
where table_schema = 'pavel' and table_name = 'agent_runs'
  and column_name in ('workbench_payload', 'usage', 'transcript_id', 'recipe_id', 'provider_mode');
