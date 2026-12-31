---
recipe_id: research
version: 0.1.0
status: draft
task_type: research
description: Исследовательский разбор с опорой на доказательную карту, противоречия и честный UNKNOWN.
required_levels:
  - L1_core
  - L2_methods_tools
  - L3_applications
retrieval_modes:
  - global_synthesis
  - graph_augmented
  - temporal_historical
required_capabilities:
  - contradiction_detection
  - temporal_lookup
  - honest_unknown
human_checkpoints:
  - confirm_context_before_generation
  - review_open_questions
context_budget_chars: 16000
context_budget_tokens_approx: 4000
---

# Рецепт: исследование

Черновик процедуры. Не публикуется автоматически.

## Процедура

1. Сформулировать исследовательский вопрос и активную редакцию.
2. Загрузить Stage 0 и маршрутизацию research.
3. Собрать глобальный синтез: ядро, методики, реестры свидетельств, CONTRADICTIONS.
4. При вопросе об истории включить temporal_historical и связи supersedes.
5. После подтверждения контекста отделить известное, спорное и UNKNOWN.
6. Искать опровергающие свидетельства, а не только подтверждения.

## Контракт результата

- Вопрос исследования
- Что известно и на каких артефактах
- Противоречия
- UNKNOWN и открытые вопросы
- Редакция и provenance

## Проверки

- Нет автоматического повышения гипотезы до принципа
- Противоречия не сглажены
- При отсутствии данных стоит UNKNOWN

## Исключения

- Если вопрос требует закрытых персональных материалов, не извлекать их в публичный контур.
- Если источники расходятся, показать обе линии, не выбирать победителя без автора.

## Тестовые сценарии

- Запрос про противоречия находит CONTRADICTIONS и реестр свидетельств.
- Запрос про отсутствующую метрику возвращает UNKNOWN.
