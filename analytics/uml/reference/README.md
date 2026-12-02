# Исходные диаграммы для сверки

Полные [диаграмма классов](class-diagram-full.drawio) и [диаграмма прецедентов](use-case-diagram-v4-full.drawio) показывают проектную модель периода, когда Chat и Reports были вынесены из первого выпуска. При обновлении основной модели сверяйте их с действующими ADR, OpenAPI и реализацией.

| Диаграммы | Что сверять |
| --- | --- |
| [Чат директора](sequence-chat-director.drawio) и [чат инженера](sequence-chat-engineer.drawio) | Эскизы используют ранние пути `/dialogs` и `/dialogs/open`. Текущие HTTP-маршруты и WebSocket описаны в [OpenAPI](../../../api/openapi.yaml). Общий цикл доставки и восстановления связи показан в [актуальной sequence чата](../sequence/sequence-chat-client.drawio). |
| [Отчёт](sequence-report.drawio) и [статистика сотрудников](sequence-employee-stats.drawio) | Эскизы показывают общий поток. Корреляцию по источнику и номеру попытки, дедлайн и повторы сверяйте с [контрактом Reports](../../scenarios/reports-delivery.md). Диаграммы трёх типов отчётов и интеграция экрана сотрудников входят в [приёмку Reports](../../tasks/evening-03.md). |
