# Модель доступа к схеме `pavel` (`pavel-lab`)

Проект: `pavel-lab` (`exdpabnwsggwrinkjcap`, PostgreSQL 17.12).

## 1. Текущее состояние (закрытая серверная схема)

Схема `pavel` — **приватная база знаний, методологии и исполнения агентов**. Она **не открыта** в публичном Data API (PostgREST) и недоступна клиентским ролям.

| Роль | `USAGE` на схему `pavel` | Права на таблицы (16 сейчас, 18 после `0008`) | Права на функции (5) | Обход RLS | Назначение |
|---|---|---|---|---|---|
| `anon` | Нет | Нет | Нет | Нет | Заблокировано полностью |
| `authenticated` | Нет | Нет | Нет | Нет | Заблокировано полностью |
| `PUBLIC` | Нет | Нет | Нет | Нет | Все права отозваны явно |
| `service_role` | Да | `ALL` | `EXECUTE` | Да (`BYPASSRLS`) | Серверные бэкенды и авторизованные агенты |
| `postgres` | Да (`CREATE`) | Владелец | Владелец | Да (`BYPASSRLS`) | Миграции и администрирование |

### Инварианты безопасности
1. **RLS включён на всех таблицах схемы `pavel`** без разрешающих политик (default-deny). Сейчас в live-базе 16 таблиц; миграция `0008` добавляет `transcripts` и `transcript_analyses` с тем же default-deny. Замечание Supabase Security Advisor `rls_enabled_no_policy` — ожидаемое и корректное состояние закрытой схемы.
2. **`service_role` и секретные ключи никогда не используются в публичном клиентском коде** (браузер, мобильные приложения, `NEXT_PUBLIC_*`, публичные репозитории).
3. **Все 5 функций схемы `pavel`** (`set_updated_at`, `entity_exists`, `validate_relation_endpoints`, `prevent_delete_referenced_by_relations`, `prevent_activity_log_mutation`) работают как `SECURITY INVOKER` с `SET search_path = ''` и явной квалификацией объектов (`pavel.`, `pg_catalog.`). `EXECUTE` отозван у `PUBLIC` и выдан только `service_role`.
4. **Аудит неизменяем**: `pavel.activity_log` защищён append-only триггером (запрет `UPDATE` и `DELETE`) и внешним ключом `ON DELETE RESTRICT` на `pavel.projects`.
5. **Realtime-публикация** `supabase_realtime` не содержит таблиц схемы `pavel`.

## 2. Модель доступа для агентов (сейчас и в перспективе)

- Агенты работают строго на сервере через `service_role` (или в будущем через выделенную сервисную роль `pavel_agent` без `BYPASSRLS`, с явными грантами `SELECT, INSERT, UPDATE` и без `DELETE` на `activity_log`).
- Каждый значимый запуск агента регистрируется в `pavel.agent_runs` (`agent_name`, `task`, `status`, `initiated_by`, `input_refs`, `output_refs`, `model_name`, `started_at`, `finished_at`, `error_summary`).
- Созданные агентом сущности (`artifacts`, `evidence`, `observations`, `hypotheses`, `decisions`, `relations`) ссылаются на запуск через `created_by_run_id`.
- Значимые действия фиксируются в `pavel.activity_log` с указанием `agent_run_id`, `actor`, `action` и `details`.
- Оценки качества артефактов записываются в `pavel.agent_assessments` со шкалой `score` в диапазоне `[0, 1]` и ссылками `evidence_refs`.

## 3. Целевая модель при появлении пользовательского доступа (будущее расширение)

Если в будущем появится веб-интерфейс или прямой доступ пользователей (`authenticated`), **запрещено** добавлять общие разрешающие политики вида `USING (true)` или `TO authenticated` без проверки владения. Необходимые шаги:

1. Добавить таблицу членства `pavel.project_members (project_id uuid, user_id uuid, role text CHECK (role IN ('owner', 'editor', 'viewer')), PRIMARY KEY (project_id, user_id))` с индексом на `(user_id, project_id)`.
2. Выдать `authenticated` минимальные права: `USAGE` на схему (или выделенный BFF/API-слой) и только нужные `SELECT`/`INSERT`/`UPDATE` на конкретные таблицы. `anon` остаётся полностью закрытым.
3. Написать строгие RLS-политики на каждую таблицу:
   - `SELECT`: `TO authenticated USING (EXISTS (SELECT 1 FROM pavel.project_members pm WHERE pm.project_id = <tbl>.project_id AND pm.user_id = (SELECT auth.uid())))`
   - `INSERT` / `UPDATE`: проверять роль `IN ('owner', 'editor')` в **обоих** выражениях `USING` и `WITH CHECK`, чтобы исключить перенос строки в чужой проект.
   - `activity_log`: только `SELECT` для участников проекта; запись — только через серверный контур.
   - Никогда не использовать `user_metadata` из JWT для авторизации и не применять `SECURITY DEFINER` для обхода RLS.
