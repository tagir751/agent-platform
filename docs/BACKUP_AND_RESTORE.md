# Резервное копирование и восстановление базы `pavel-lab` (схема 3-2-1)

## Почему это критично
Тариф Supabase Free (500 МБ БД, 1 ГБ Storage) **не включает автоматические ежедневные бэкапы** и допускает приостановку проекта после недели низкой активности. Поэтому резервное копирование организовано независимо от платформы.

## Схема хранения 3-2-1
1. **Основная копия (1):** рабочая БД Supabase `pavel-lab` (`exdpabnwsggwrinkjcap`, PostgreSQL 17.12, `eu-central-1`).
2. **Независимая копия (2):** логический экспорт (`data_dump.sql`, `metadata.json`, `migrations.json`, `SHA256SUMS.txt`) + SQL-миграции `0001`–`0007` на локальном сервере/рабочей машине в `/workspace/pavel-lab/backups/` (сжатие `gzip` + шифрование `age`/`gpg` перед выгрузкой вовне).
3. **Удалённая / офлайн-копия (3):** зашифрованный архив во внешнем хранилище вне Supabase (Яндекс Диск / S3 в РФ / офлайн-носитель) + код и миграции в приватном Git-репозитории (без секретов и без ПДн).

## Политика ротации (целевая)
- **7** ежедневных копий;
- **4** еженедельные копии;
- **6** ежемесячных копий.
- Дополнительно: ручной снимок перед каждой миграцией или массовым импортом (пример: `backups/2026-12-31_stage0/` и `backups/2026-12-31_post_import/`).
- **Важно:** при появлении файлов в Supabase Storage их нужно бэкапить отдельно — дамп PostgreSQL сохраняет только метаданные.

## Что входит в каждый снимок
- `supabase/migrations/0001_*.sql .. 0007_*.sql` (полная схема, индексы, триггеры, RLS);
- `data_dump.sql` (все 16 таблиц схемы `pavel` в порядке FK через `jsonb_populate_recordset`, включая `OVERRIDING SYSTEM VALUE` для `activity_log` и `setval` для последовательности);
- `metadata.json` (размер БД, точные счётчики строк, версия PostgreSQL, дата выгрузки);
- `migrations.json` (реестр применённых миграций);
- `SHA256SUMS.txt` (контрольные суммы всех файлов снимка).

## Проверенная инструкция восстановления на чистом PostgreSQL 17
```bash
# 1. Проверить контрольные суммы
cd /workspace/pavel-lab/backups/2026-12-31_post_import && sha256sum -c SHA256SUMS.txt

# 2. Создать чистую БД и базовые роли Supabase
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE DATABASE pavel_restore_check;"
sudo -u postgres psql -d pavel_restore_check -v ON_ERROR_STOP=1 -c "
  CREATE ROLE anon NOLOGIN;
  CREATE ROLE authenticated NOLOGIN;
  CREATE ROLE service_role NOLOGIN BYPASSRLS;
"

# 3. Накатить все миграции по порядку
for f in /workspace/pavel-lab/supabase/migrations/000*.sql; do
  sudo -u postgres psql -d pavel_restore_check -v ON_ERROR_STOP=1 -f "$f"
done

# 4. Загрузить данные
sudo -u postgres psql -d pavel_restore_check -v ON_ERROR_STOP=1 -f data_dump.sql

# 5. Проверить счётчики, целостность relations и русский FTS
sudo -u postgres psql -d pavel_restore_check -c "
  SELECT count(*) AS artifacts, sum(char_length(content_md)) AS chars FROM pavel.artifacts;
  SELECT count(*) AS relations FROM pavel.relations;
  SELECT title FROM pavel.artifacts WHERE search_tsv @@ websearch_to_tsquery('russian', 'генеративная методология') LIMIT 3;
"
```
