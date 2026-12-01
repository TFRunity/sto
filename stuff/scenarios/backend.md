# Весь бэкенд

Для работы с серверной частью запусти Gateway. Compose подтянет Users, Orders, Vehicle, Inventory, Services и Chat вместе с БД, RabbitMQ и Gotenberg.

```sh
make up SVC=gateway
make ps
```

Дождись `healthy` у Gateway и серверных сервисов. Если один из них перезапускается или стал `unhealthy`, открой его логи, например `make logs SVC=gateway`.

Gateway в этом режиме доступен внутри Docker. Если после предыдущего запуска остались `nginx` и `web`, их можно остановить командой `make stop SVC="nginx web"`. Для входа через браузер или приложение инженера подними [стенд с nginx](web.md).

Сценарий использует стандартный набор Compose. БД Reports относится к отдельному профилю `reports`. [Compose](../../docker-compose.yml)

[К списку сценариев](README.md)
