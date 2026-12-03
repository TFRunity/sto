# Reports и статистика сотрудников

Сценарии директора используют общие маршруты создания, списка и чтения.
Reports сохраняет результат каждого запроса, чтобы повторное открытие
показывало те же данные. [Обмен данными](../../scenarios/reports-delivery.md).

## Выручка за период

```mermaid
sequenceDiagram
    actor D as Директор
    participant G as Gateway
    participant R as Reports
    participant Q as RabbitMQ
    participant O as Orders
    D->>G: Создать отчёт revenue с периодом
    G->>R: POST /director/reports
    R->>R: Создать pending и команду Orders одной транзакцией
    R-->>D: 202 через Gateway
    R->>Q: ReportDataRequested для Orders
    Q->>O: Доставить команду
    O->>O: Найти оплаченные в периоде заказы и взять сохранённые цены
    O->>Q: ReportDataProvided из outbox
    Q->>R: Ответ Orders
    R->>R: Проверить попытку и дедлайн, сохранить разбивку по московским дням
    D->>G: Открыть отчёт
    G->>R: GET /director/reports/{id}
    R-->>D: received и сохранённая выручка через Gateway
```

## Отчёт по сотрудникам

```mermaid
sequenceDiagram
    actor D as Директор
    participant G as Gateway
    participant R as Reports
    participant Q as RabbitMQ
    participant O as Orders
    participant U as Users
    D->>G: Создать отчёт engineers с периодом
    G->>R: POST /director/reports
    R->>R: Создать pending и две команды одной транзакцией
    R-->>D: 202 через Gateway
    par Заказы и исполнители
        R->>Q: Команда для Orders
        Q->>O: Доставить команду
        O->>Q: Ответ Orders из outbox
        Q->>R: Сохранить ответ Orders
    and Состав сотрудников
        R->>Q: Команда для Users
        Q->>U: Доставить команду
        U->>Q: Ответ Users из outbox
        Q->>R: Доставить ответ Users
        R->>U: GET /users по ID для имён
        U-->>R: Имена, включая исторических сотрудников
        R->>R: Сохранить ответ Users и имена
    end
    opt Истёк дедлайн, источник ещё не ответил
        R->>R: Увеличить attempt или выполнить переход в failed
        R->>Q: При новой попытке отправить команды отсутствующим источникам
    end
    R->>R: При двух ответах распределить копейки и сохранить received
    D->>G: Открыть отчёт
    G->>R: GET /director/reports/{id}
    R-->>D: Состояние и сохранённые строки через Gateway
```

## Справки и заказы

```mermaid
sequenceDiagram
    actor D as Директор
    participant G as Gateway
    participant R as Reports
    participant Q as RabbitMQ
    participant O as Orders
    D->>G: Создать отчёт certificates_orders с периодом
    G->>R: POST /director/reports
    R->>R: Создать pending и команду Orders
    R-->>D: 202 через Gateway
    R->>Q: ReportDataRequested для Orders
    Q->>O: Доставить команду
    O->>O: Выбрать заказы или справки, созданные в периоде
    O->>Q: Ответ Orders из outbox
    Q->>R: Доставить строки заказов и справок
    R->>R: Проверить попытку и дедлайн; сохранить снапшот и received
    D->>G: Открыть отчёт
    G->>R: GET /director/reports/{id}
    R-->>D: Состояние и сохранённые строки через Gateway
```

## Список и повторное чтение

```mermaid
sequenceDiagram
    actor D as Директор
    participant G as Gateway
    participant R as Reports
    participant DB as PostgreSQL Reports
    D->>G: Открыть список, выбрать тип и страницу
    G->>R: GET /director/reports?type&limit&offset
    R->>DB: Прочитать запросы, новые первыми
    DB-->>R: Страница запросов
    R-->>D: 200 через Gateway
    D->>G: Открыть отчёт из списка
    G->>R: GET /director/reports/{id}
    R->>DB: Прочитать запрос и снапшот для received
    alt Запрос существует
        R-->>D: 200 и состояние через Gateway
    else Запрос отсутствует
        R-->>D: 404 через Gateway
    end
```

## Статистика сотрудников

```mermaid
sequenceDiagram
    actor D as Директор
    participant W as Веб директора
    participant G as Gateway
    participant R as Reports
    D->>W: Открыть «Сотрудники», выбрать месяц
    W->>G: Запросить историю reports с type=engineers
    G->>R: GET /director/reports?type=engineers
    R-->>W: Запросы через Gateway
    opt Директор запрашивает обновление
        D->>W: Сформировать отчёт за месяц
        W->>G: POST /director/reports с type=engineers
        G->>R: Создать запрос
        R-->>W: 202 и ID через Gateway
    end
    W->>G: GET /director/reports/{id}
    G->>R: Прочитать состояние и снапшот
    R-->>W: Статистика и заказы через Gateway
    D->>W: Развернуть карточку инженера
    W-->>D: Показать заказы из сохранённого снапшота
```
