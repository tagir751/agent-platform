# Модуль «Аудиозаписи и анализ»

MVP разбирает уже расшифрованный текст встречи, интервью или видео. Загрузка аудио и STT зарезервированы в схеме, но в этом релизе не выполняются.

## Поток

1. Оператор вставляет текст или загружает `.txt` / `.md`.
2. Сервер сохраняет транскрипт в `pavel.transcripts` либо в локальный JSON только при разработке без `DATABASE_URL`.
3. Context Builder собирает Stage 0–3 по рецепту `transcript_analysis` или выбранному режиму.
4. Запуск останавливается в `awaiting_context_confirmation`.
5. После проверки человек подтверждает контекст.
6. DeepSeek или другой выбранный провайдер пишет структурированный разбор.
7. Результат, модель, токены, время и validation сохраняются в `pavel.agent_runs` и `pavel.transcript_analyses`.

MockProvider по-прежнему явно помечается как демонстрация. Ответ mock нельзя выдавать за DeepSeek.

## Поля на будущее

В `pavel.transcripts` уже есть `source_kind=audio`, `audio_storage_bucket`, `audio_storage_path`, `audio_duration_ms`, `audio_mime_type` и `transcript_status=pending|processing|ready|failed`. Текущий MVP пишет `pasted_text`/`uploaded_text` и `ready`.
