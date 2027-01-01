# TAGIR Workbench & Agent Platform

Рабочий стол методологической памяти TAGIR. Живая база остаётся в закрытой схеме `pavel` проекта Supabase `pavel-lab`. Этот репозиторий хранит миграции, манифесты, рецепты, Context Builder 2.0 и интерфейс оператора.

Редакция `TAGIR-METHODOLOGY v0.8` уже опубликована: 55 документов, утвердил Tagir Ishkulov. Этот overnight-цикл её не откатывает.

Без секретов приложение работает на локальном снимке и `MockProvider`. Это честный демонстрационный режим, не живая генерация модели.

## 1. Локальный запуск

```bash
npm install
cp .env.example .env
npm run dev
```

Откройте `http://localhost:3000`. Карта системы: `http://localhost:3000/system-map.html`. Исходный файл `index.html` в корне репозитория не изменён.

## 2. Открыть с телефона в локальной сети

`npm run dev` слушает `0.0.0.0:3000`. Узнайте IP компьютера и откройте `http://<IP>:3000` на телефоне в той же сети. Production `npm run start` слушает только `127.0.0.1:3000`, чтобы внешний клиент не обходил Nginx. Интерфейс адаптирован под узкий экран: нижняя навигация и карточки.

## 3. Подключить провайдера модели

В `.env` на сервере:

```bash
TAGIR_PROVIDER=openai_compatible
OPENAI_COMPATIBLE_BASE_URL=https://api.openai.com/v1
OPENAI_COMPATIBLE_API_KEY=...
OPENAI_COMPATIBLE_MODEL=gpt-4o-mini
```

Ключ нельзя класть в `NEXT_PUBLIC_*` и нельзя коммитить. Если ключа нет, система остаётся на `MockProvider` и явно помечает ответы как mock.

Для живой базы задайте серверный `DATABASE_URL`. Браузер эту строку не получает.

DeepSeek подключается так:

```bash
TAGIR_PROVIDER=deepseek
DEEPSEEK_API_KEY=...
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
```

Ключ остаётся только на сервере. Если ключа нет, генерация останавливается с явной ошибкой и не маскируется под mock.

## 4. Проверить Context Builder

```bash
npm run context:build -- --task "Подготовь предложение для директора образовательного центра" --type edu_proposal --preview-mode
node services/context-builder/context_builder.mjs --task "Разбор встречи" --type meeting_analysis --emit-sql
```

В интерфейсе: «Постановка задач» → «Собрать контекст» → инспектор Stage 0–3.

## 5. Смотреть историю запусков

Раздел «История запусков» или `GET /api/runs`. При `DATABASE_URL` история пишется в `pavel.agent_runs`. Локальный `.data/runs.json` остаётся только запасным режимом разработки без базы и не коммитится. В production без `DATABASE_URL` запись не выполняется молча.

Модуль «Аудиозаписи и анализ»: вставьте транскрипт или загрузите `.txt`/`.md`. Аудио и STT появятся позже. Развёртывание на Beget: `docs/deploy-beget.md`. Проверка готовности: `GET /api/health`.

## 6. Добавить рецепт

Создайте `recipes/<id>/recipe.md` со `status: draft`. Опишите процедуру, контракт, проверки и сценарии. Пока рецепт черновик, запуск требует `preview_mode`. Подробности: `docs/PROCEDURAL_MEMORY.md`.

## 7. Добавить новую версию методологии

1. Не меняйте опубликованную `v0.8` задним числом.
2. Соберите новый состав как `draft`.
3. Проверьте его только с `preview_mode`.
4. Публикует редакцию только Тагир: `approved_by` + `published_at`.
5. Запишите изменение базы в `CHANGELOG.md`.

Локальный код `TAGIR-METHODOLOGY v0.9-draft` существует только в снимке для проверки guard.

## 8. Запустить тесты

```bash
npm test
npm run typecheck
npm run build
```

Тесты идут на локальном снимке и MockProvider, без секретов.

## Что уже было в репозитории

Миграции `supabase/migrations/0001`–`0007`, документы `docs/ACCESS_MODEL.md`, `docs/AGENT_PROTOCOL.md`, `docs/CONTEXT_BUILDER.md`, манифесты редакции v0.8 и карта `index.html` сохранены.
