# Сценарии СТО

## Локальный запуск

Открой терминал Ubuntu или WSL в корне проекта. Для этих сценариев Docker и Compose уже настроены, а корневой `.env` заполнен. Для Android также нужны настроенный `frontend/mobile/.env.wsl.local` и APK, уже установленный на эмулятор.

Если пользуешься Docker Desktop, запусти его в Windows и дождись готовности. Если Docker установлен как служба внутри WSL и остановлен, запусти её по [инструкции Android](../../frontend/mobile/README.md#3-подними-сервер-сто-и-проверь-доступ-из-windows).

| Что нужно сегодня | Сценарий |
|---|---|
| Проверить один сервис, например Users | [Один сервис](one-service.md) |
| Поднять несколько конкретных сервисов | [Выбранные сервисы](selected-services.md) |
| Поднять все серверные сервисы для работы с бэкендом | [Весь бэкенд](backend.md) |
| Открыть веб клиента или директора | [Бэкенд и веб](web.md) |
| Править веб с горячей перезагрузкой | [Бэкенд и Next.js в режиме разработки](web.md#веб-с-горячей-перезагрузкой) |
| Открыть веб и приложение инженера | [Бэкенд, веб и Android](mobile.md) |
| Проверить только приложение инженера | [Android без работы в браузере](mobile.md#только-приложение-инженера) |

После запуска `make ps` покажет состояние контейнеров. Чтобы посмотреть логи одного сервиса, используй, например, `make logs SVC=orders`. Чтобы завершить работу с контейнерами, используй `make stop`. Эта команда останавливает контейнеры, данные в томах сохраняются.

[Первая настройка проекта](../RUNNING.md#2-первая-настройка-один-раз) · [Первая настройка Android](../../frontend/mobile/README.md#первый-запуск-в-wsl-с-эмулятором-windows)

## Сценарии использования

| Сценарий | Диаграммы и правила | Приёмка |
| --- | --- | --- |
| Заявка клиента и прямой приём инженером | [Запись на сервис](../uml/sequence/sequence-book-service.drawio) · [Взятие заявки](../uml/sequence/sequence-claim-order.drawio) · [Прямой заказ](../uml/sequence/sequence-create-order.drawio) · [Заказы инженера и история ТС](../uml/sequence/sequence-engineer-orders.drawio) | [Заказ от заявки до выдачи](../tasks/evening-02.md#один-заказ-от-заявки-до-выдачи) |
| Подтверждение оплаты, списание, выдача и справка | [Диаграмма оплаты](../uml/sequence/sequence-pay-order.drawio) · [Справка](../uml/sequence/sequence-certificate.drawio) · [ADR-043](../adr/architecture/ADR-043-manual-payment-stock-gate.md) | [Три роли](../tasks/evening-02.md) · [Отказы и переход со старой схемы](../tasks/evening-05.md) |
| Каталоги и просмотр заказа директором | [Каталог услуг](../uml/sequence/sequence-catalog-services.drawio) · [Каталог товаров](../uml/sequence/sequence-catalog-items.drawio) · [Заказы директора](../uml/sequence/sequence-director-orders.drawio) | [Другие пути и регрессии](../tasks/evening-02.md#другие-пути-и-регрессии) |
| Собственный профиль, настройки и сессия | [Диаграмма профиля](../uml/sequence/sequence-profile.drawio) · [OpenAPI](../../api/openapi.yaml) | [Другие пути и регрессии](../tasks/evening-02.md#другие-пути-и-регрессии) |
| Чат по заказу, чат директора с инженером, поддержка и push | [Чат по заказу и восстановление связи](../uml/sequence/sequence-chat-client.drawio) · [ADR-018](../adr/architecture/ADR-018-chat-websocket-exception.md) · [ADR-044](../adr/architecture/ADR-044-order-chat-access.md) · [ADR-045](../adr/architecture/ADR-045-android-push.md) | [Чаты и push](../tasks/evening-04.md) |
| Отчёты и статистика сотрудников | [Контракт обмена Reports](reports-delivery.md) · [JSON-схема сообщений](reports-messages.schema.json) · [Диаграммы последовательности](../uml/sequence/reports.md) · [Макеты директора](../design/web-director/director-web-design-extensions.md) | [Reports и статистика сотрудников](../tasks/evening-03.md) |

[Исходные диаграммы для сверки](../uml/reference/README.md) содержат ранние варианты модели и сценариев.
