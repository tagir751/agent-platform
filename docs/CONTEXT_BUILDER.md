# Context Builder — сборщик методологического контекста TAGIR

Актуальная сборка контекста описана в `docs/CONTEXT_ENGINE.md`. Этот файл сохраняет контракт прототипа Stage 7 и CLI `--emit-sql`.

**Расположение:** `services/context-builder/context_builder.mjs`
**Зависимости:** только стандартная библиотека Node.js (и `psql` при прямом запуске с `DATABASE_URL`).

## Принцип работы
1. Принимает формулировку задачи (`--task`), тип задания (`--type`: `edu_proposal`, `meeting_analysis`, `research`) и код редакции (`--release`, по умолчанию `TAGIR-METHODOLOGY v0.8`).
2. Формирует многоуровневый SQL-запрос по `pavel.methodology_release_items` и русскому полнотекстовому индексу `pavel.artifacts.search_tsv` (GIN, конфигурация `pg_catalog.russian`, веса A/B/C):
   - **L1 (Ядро):** всегда включаются базовые артефакты ядра (`X` и работа с неопределённостью).
   - **L2 (Методики и инструменты):** отбираются топ-документы по взвешенному `ts_rank_cd` (запрос пользователя × 2 + профильный буст типа задачи).
   - **L3 (Практические кейсы):** отбираются наиболее релевантные кейсы с их `evidence_status`.
   - Устаревшие версии (`approval_status = 'superseded'`) автоматически исключаются.
3. Собирает компактный Markdown-пакет с рабочим контрактом агента, ID/версиями/хешами документов и доказательными статусами.
4. Логирует каждый запуск в `pavel.agent_runs` (`release_id`, `task_type`, `input_refs`, `output_refs`, `context_payload`).

## Примеры запуска
```bash
# Получить SQL-запрос контекста для предложения образовательному центру
node services/context-builder/context_builder.mjs \
  --task "Подготовь предложение для директора образовательного центра" \
  --type edu_proposal \
  --emit-sql

# Выполнить напрямую против PostgreSQL / Supabase (при заданном DATABASE_URL)
DATABASE_URL="postgresql://..." node services/context-builder/context_builder.mjs \
  --task "Разбор встречи с руководителем образовательного центра" \
  --type meeting_analysis
```
