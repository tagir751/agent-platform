# Модель знаний

Живая память: Supabase `pavel-lab`, схема `pavel`, PostgreSQL 17.

## Проекты

- `tagir-methodology` — ядро, методики, применения.
- `pavel-rabinovich` — совместная лаборатория.
- `intelligence-trainer` — параллельная практика развития мышления человека.
- `tagir-trajectory` — путь автора.

## Уровни

- **L1** — ядро: неопределённость и X.
- **L2** — методики и инструменты.
- **L3** — практические кейсы.
- **trajectory** — материалы пути автора. Они не входят в 55 документов редакции v0.8, но доступны в базе знаний.

Уровни не смешиваются. Неудача кейса L3 не опровергает автоматически L1/L2.

## Доказательность

`FACT / IMPLEMENTED / TESTED / OBSERVED / HYPOTHESIS / PROPOSAL / UNKNOWN`.

Документы Интеллект-тренера v0.2 в редакции v0.8 помечены как `HYPOTHESIS`: это проект пилота, не подтверждённый кейс.

## Редакции

`methodology_releases` хранит `draft` и `published`. Публикация требует `approved_by` и `published_at`. Сейчас опубликована `TAGIR-METHODOLOGY v0.8` из 55 документов.

Локальный снимок дополнительно содержит вымышленный для проверки код `TAGIR-METHODOLOGY v0.9-draft`. В production этой редакции нет.

## Связи

Таблица `relations` хранит типы `derived_from`, `applies`, `evidences`, `tests`, `supersedes`, `contradicts`, `based_on`, `parallel_project`. Context Builder обходит связи артефакт–артефакт с потолком расширения.

## Локальный снимок

`knowledge/fixtures/local_snapshot.json` собирается из:

- `knowledge/methodology-releases/TAGIR-METHODOLOGY-v0.8-published.json`
- `knowledge/import-manifests/stage3_fulltext_manifest.json`
- обезличенных метаданных артефактов и связей

Полные тексты в публичный снимок не выгружаются.
