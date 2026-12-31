-- 0004_relations_integrity.sql
-- Enforces closed relation_type vocabulary, valid entity types, no self-links,
-- polymorphic endpoint existence validation (allowing cross-project relations),
-- and BEFORE DELETE protection against dangling links.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'relations_relation_type_check' AND conrelid = 'pavel.relations'::regclass
  ) THEN
    ALTER TABLE pavel.relations
      ADD CONSTRAINT relations_relation_type_check
      CHECK (relation_type IN (
        'derived_from',
        'applies',
        'evidences',
        'tests',
        'supersedes',
        'contradicts',
        'based_on',
        'parallel_project'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'relations_from_type_check' AND conrelid = 'pavel.relations'::regclass
  ) THEN
    ALTER TABLE pavel.relations
      ADD CONSTRAINT relations_from_type_check
      CHECK (from_type IN (
        'projects', 'workstreams', 'research_questions', 'sources', 'evidence',
        'observations', 'hypotheses', 'experiments', 'decisions', 'artifacts',
        'agent_runs', 'agent_assessments', 'activity_log'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'relations_to_type_check' AND conrelid = 'pavel.relations'::regclass
  ) THEN
    ALTER TABLE pavel.relations
      ADD CONSTRAINT relations_to_type_check
      CHECK (to_type IN (
        'projects', 'workstreams', 'research_questions', 'sources', 'evidence',
        'observations', 'hypotheses', 'experiments', 'decisions', 'artifacts',
        'agent_runs', 'agent_assessments', 'activity_log'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'relations_no_self_link_check' AND conrelid = 'pavel.relations'::regclass
  ) THEN
    ALTER TABLE pavel.relations
      ADD CONSTRAINT relations_no_self_link_check
      CHECK (NOT (from_type = to_type AND from_id = to_id));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION pavel.entity_exists(p_entity_type text, p_entity_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  CASE p_entity_type
    WHEN 'projects' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.projects WHERE id = p_entity_id);
    WHEN 'workstreams' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.workstreams WHERE id = p_entity_id);
    WHEN 'research_questions' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.research_questions WHERE id = p_entity_id);
    WHEN 'sources' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.sources WHERE id = p_entity_id);
    WHEN 'evidence' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.evidence WHERE id = p_entity_id);
    WHEN 'observations' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.observations WHERE id = p_entity_id);
    WHEN 'hypotheses' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.hypotheses WHERE id = p_entity_id);
    WHEN 'experiments' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.experiments WHERE id = p_entity_id);
    WHEN 'decisions' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.decisions WHERE id = p_entity_id);
    WHEN 'artifacts' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.artifacts WHERE id = p_entity_id);
    WHEN 'agent_runs' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.agent_runs WHERE id = p_entity_id);
    WHEN 'agent_assessments' THEN
      RETURN EXISTS (SELECT 1 FROM pavel.agent_assessments WHERE id = p_entity_id);
    ELSE
      RETURN false;
  END CASE;
END;
$$;

REVOKE ALL ON FUNCTION pavel.entity_exists(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pavel.entity_exists(text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION pavel.validate_relation_endpoints()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NOT pavel.entity_exists(NEW.from_type, NEW.from_id) THEN
    RAISE EXCEPTION 'pavel.relations: from_type=% from_id=% does not exist', NEW.from_type, NEW.from_id
      USING ERRCODE = '23503';
  END IF;

  IF NOT pavel.entity_exists(NEW.to_type, NEW.to_id) THEN
    RAISE EXCEPTION 'pavel.relations: to_type=% to_id=% does not exist', NEW.to_type, NEW.to_id
      USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION pavel.validate_relation_endpoints() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pavel.validate_relation_endpoints() TO service_role;

DROP TRIGGER IF EXISTS trg_relations_validate_endpoints ON pavel.relations;
CREATE TRIGGER trg_relations_validate_endpoints
  BEFORE INSERT OR UPDATE OF from_type, from_id, to_type, to_id ON pavel.relations
  FOR EACH ROW EXECUTE FUNCTION pavel.validate_relation_endpoints();

CREATE OR REPLACE FUNCTION pavel.prevent_delete_referenced_by_relations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pavel.relations r
    WHERE (r.from_type = TG_TABLE_NAME AND r.from_id = OLD.id)
       OR (r.to_type = TG_TABLE_NAME AND r.to_id = OLD.id)
  ) THEN
    RAISE EXCEPTION 'Cannot delete %.% (id=%): still referenced by pavel.relations',
      TG_TABLE_SCHEMA, TG_TABLE_NAME, OLD.id
      USING ERRCODE = '23503';
  END IF;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION pavel.prevent_delete_referenced_by_relations() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pavel.prevent_delete_referenced_by_relations() TO service_role;

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'projects', 'workstreams', 'research_questions', 'sources', 'evidence',
    'observations', 'hypotheses', 'experiments', 'decisions', 'artifacts',
    'agent_runs', 'agent_assessments'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE pg_catalog.format('DROP TRIGGER IF EXISTS trg_%I_prevent_delete_if_related ON pavel.%I', t, t);
    EXECUTE pg_catalog.format(
      'CREATE TRIGGER trg_%I_prevent_delete_if_related BEFORE DELETE ON pavel.%I FOR EACH ROW EXECUTE FUNCTION pavel.prevent_delete_referenced_by_relations()',
      t, t
    );
  END LOOP;
END $$;
