# Процесс миграций и воспроизводимость (`pavel-lab`)

## 1. Структура миграций

Все изменения схемы `pavel` хранятся в `supabase/migrations/` в виде последовательных, идемпотентных и неразрушающих SQL-файлов:

| Файл | Назначение | Production | Чистая БД |
|---|---|---|---|
| `0001_baseline_pavel_schema.sql` | Полный DDL исходного состояния (14 таблиц, RLS, права) | Зарегистрирована как применённая без пересоздания таблиц | Выполняется первой |
| `0002_fk_indexes.sql` | 21 индекс на FK + 2 индекса обхода графа `relations` | Применена | Выполняется |
| `0003_status_checks_and_updated_at.sql` | Единая шкала `FACT..UNKNOWN`, статусы, триггер `set_updated_at()` | Применена | Выполняется |
| `0004_relations_integrity.sql` | Словарь 8 `relation_type`, валидация концов, `BEFORE DELETE` защита | Применена | Выполняется |
| `0005_agent_foundation.sql` | `agent_runs`, `agent_assessments`, append-only `activity_log`, `created_by_run_id` + индексы | Применена | Выполняется |
| `0006_access_model_docs.sql` | `COMMENT ON` на схему, 14 таблиц и ключевые колонки | Применена | Выполняется |
| `0007_releases_and_fts.sql` | Редакции методологии, FTS, поля Context Builder в `agent_runs` | Применена | Выполняется |
| `0008_transcripts_and_workbench_runs.sql` | Транскрипты, анализы и durable-поля Workbench в `agent_runs` | Подготовлена, этим циклом на production не применялась | Выполняется |

## 2. Правила создания новых миграций

1. **Никаких ручных правок DDL в SQL Editor в обход Git.** Каждое изменение оформляется новым файлом `NNNN_short_snake_name.sql` и коммитится в репозиторий.
2. **Неразрушающий принцип:** не удалять существующие таблицы, данные и связи на production без отдельного согласования и резервной копии.
3. **Идемпотентность:** использовать `CREATE INDEX IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS` и `DO $$ IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint ...) $$` для ограничений.
4. **Безопасность функций:** каждая новая функция обязана иметь `SECURITY INVOKER`, `SET search_path = ''`, явную квалификацию `pavel.` / `pg_catalog.`, `REVOKE ALL FROM PUBLIC` и явный `GRANT EXECUTE` нужной роли.
5. **Индексы на FK:** каждый новый внешний ключ создаётся **вместе** с покрывающим индексом в той же миграции.

## 3. Воспроизведение в чистом окружении (PostgreSQL 17)

```bash
# 1. Подготовить роли и чистую базу
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE ROLE service_role NOLOGIN BYPASSRLS;" || true
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS pavel_clean_test; CREATE DATABASE pavel_clean_test;"

# 2. Накатить все миграции по порядку
for f in supabase/migrations/000*.sql; do
  sudo -u postgres psql -d pavel_clean_test -v ON_ERROR_STOP=1 -f "$f"
done
```

## 4. Применение на production и пост-проверки

1. Сначала прогнать новую миграцию на чистом локальном PostgreSQL 17 и на тестовых сценариях.
2. Применить на production через Supabase MCP `apply_migration` (или `supabase db push` при подключённом CLI).
3. Выполнить пост-проверки:
   - `get_advisors` (`security` и `performance`): 0 `unindexed_foreign_keys`, 0 предупреждений по функциям/правам;
   - сверка счётчиков строк всех таблиц схемы `pavel`;
   - обновление `types/database.types.ts` через `generate_typescript_types` для схемы `["pavel"]`;
   - коммит в Git.
