# Корневой Makefile монорепо (ADR-014, ADR-036, I-08).
# Те же цели вызывает CI — локальная проверка и CI не расходятся.
#
# Источники переменных окружения зависят от цели.
#   .env в корне — Docker Compose читает его при запуске из корня,
#   а цели run, dev и dev-up загружают его в оболочку перед запуском сервиса.
#   frontend/mobile/.env.wsl.local — Make подключает его через -include,
#   если файл существует. Здесь задаются MOBILE_ADB, MOBILE_DEVICE и MOBILE_METRO_PORT.
#
# Один модуль:  make test MODULE=orders
# Все модули:   make test
#
# Окружение (SVC — сервисы docker-compose.yml, можно несколько):
#   make up                       сервисы без профиля
#   make up SVC=users             users + то, от чего он зависит (users-db)
#   make up SVC="users gateway"
#   make up SVC=reports           Reports и его БД из профиля reports
#   make infra                    только БД, RabbitMQ, Gotenberg
#   make stop SVC=inventory       остановить, не удаляя (сценарий дедлайна)
#   make logs SVC=orders · make ps · make down
#
# Веб на хосте: make web          Next.js dev server (после установки зависимостей)
# Сборка веба:  make build-web    Production-сборка Next.js через Webpack
# Android (WSL + Windows): frontend/mobile/README.md
#   make mobile-devices          список устройств Windows ADB
#   make mobile-sdk              установить Linux SDK
#   make mobile-deps             зависимости по lock-файлу
#   make mobile-build            development APK для x86_64
#   make mobile-rebuild          пересоздать android/ и собрать APK
#   make mobile-install          установить APK на выбранный эмулятор
#   make mobile-metro            запустить Metro в отдельном терминале
#   make mobile-open             подключить Metro и открыть приложение
#   make mobile                  запустить Expo с автооткрытием через ADB
# Типы клиентов: make generate-frontend-api
#
# Сервис на хосте (ADR-040): сначала make infra, потом
#   make run SVC=users            go run с переменными из .env и хостовыми адресами
#   make dev SVC=users            то же, но LOG_LEVEL=debug и логи через jq

MODULES  := chassis gateway users orders vehicle inventory services chat reports
MODULE   ?=
TARGETS  := $(if $(MODULE),$(MODULE),$(MODULES))

# Инструменты запускаются через `go run pkg@version`: версия зафиксирована здесь,
# глобальная установка не нужна, golangci-lint собирается текущим Go.
# Любой можно переопределить: make generate SQLC=sqlc
# sqlc собирается с CGO (pg_query_go) — нужен gcc. Нет gcc — sqlc из Docker:
#   make generate SQLC='docker run --rm -v $(CURDIR):/src -w /src/$$m sqlc/sqlc:1.29.0'
#   ($$m — каталог модуля из цикла в цели generate; Docker запускается в нём)
SQLC         ?= go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.29.0
OAPI_CODEGEN ?= go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.5.0
GOLANGCI     ?= go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0

SVC   ?=
WEB_PORT ?= 3001
INFRA := users-db orders-db inventory-db rabbitmq gotenberg

# Локальные настройки задаются в WSL, по образцу frontend/mobile/.env.wsl.example.
MOBILE_DIR := frontend/mobile
-include $(MOBILE_DIR)/.env.wsl.local
MOBILE_SDK         ?= $(HOME)/Android/Sdk
MOBILE_SDK_ARCHIVE ?=
MOBILE_SDK_SHA256  ?=
MOBILE_ADB         ?= adb.exe
MOBILE_DEVICE      ?=
MOBILE_APK         := $(MOBILE_DIR)/android/app/build/outputs/apk/debug/app-debug.apk
MOBILE_METRO_PORT  ?= 8081
MOBILE_FOOJAY_FILE := $(MOBILE_DIR)/node_modules/@react-native/gradle-plugin/settings.gradle.kts
export MOBILE_SDK MOBILE_SDK_ARCHIVE MOBILE_SDK_SHA256 MOBILE_ADB MOBILE_DEVICE

# Хостовые адреса для make run (ADR-040). Остальное (JWT_SECRET, LOG_LEVEL, …) — из .env.
# Сервис слушает только 127.0.0.1; соседи — тоже на хосте.
# $$VAR — это $VAR для шелла (одиночный $ съедает Make); раскрывается после чтения .env.
RUN_SERVICES := gateway users orders inventory
AMQP_URL := amqp://$$RABBITMQ_USER:$$RABBITMQ_PASSWORD@127.0.0.1:5672/

RUN_ENV_gateway   := HTTP_ADDR=127.0.0.1:8080 \
	USERS_URL=http://127.0.0.1:8081 ORDERS_URL=http://127.0.0.1:8082 INVENTORY_URL=http://127.0.0.1:8083
RUN_ENV_users     := HTTP_ADDR=127.0.0.1:8081 \
	DATABASE_URL="postgres://$$USERS_DB_USER:$$USERS_DB_PASSWORD@127.0.0.1:5433/users?sslmode=disable" \
	RABBITMQ_URL="$(AMQP_URL)"
RUN_ENV_orders    := HTTP_ADDR=127.0.0.1:8082 \
	DATABASE_URL="postgres://$$ORDERS_DB_USER:$$ORDERS_DB_PASSWORD@127.0.0.1:5434/orders?sslmode=disable" \
	RABBITMQ_URL="$(AMQP_URL)" \
	INVENTORY_URL=http://127.0.0.1:8083 USERS_URL=http://127.0.0.1:8081 GOTENBERG_URL=http://127.0.0.1:3000
RUN_ENV_inventory := HTTP_ADDR=127.0.0.1:8083 \
	DATABASE_URL="postgres://$$INVENTORY_DB_USER:$$INVENTORY_DB_PASSWORD@127.0.0.1:5435/inventory?sslmode=disable" \
	RABBITMQ_URL="$(AMQP_URL)"

.PHONY: generate generate-frontend-api build build-web test lint up infra stop logs ps down run dev web mobile
.PHONY: mobile-devices mobile-sdk mobile-deps mobile-build mobile-rebuild
.PHONY: mobile-check-device mobile-install mobile-metro mobile-open

# sqlc — модули с sqlc.yaml; oapi-codegen — модули с oapi-codegen.yaml
# (конфиг генерации по своей части api/openapi.yaml, ADR-028).
generate:
	@set -e; for m in $(TARGETS); do \
		if [ -f $$m/sqlc.yaml ]; then \
			echo "sqlc: $$m"; (cd $$m && $(SQLC) generate); \
		fi; \
		if [ -f $$m/oapi-codegen.yaml ]; then \
			echo "oapi-codegen: $$m"; (cd $$m && $(OAPI_CODEGEN) -config oapi-codegen.yaml ../api/openapi.yaml); \
		fi; \
	done

generate-frontend-api:
	npm --prefix frontend/web run generate:api

build:
	@set -e; for m in $(TARGETS); do \
		echo "build: $$m"; (cd $$m && go build ./...); \
	done

test:
	@set -e; for m in $(TARGETS); do \
		echo "test: $$m"; (cd $$m && go test ./...); \
	done

# Конфиг .golangci.yml в корне — golangci-lint находит его, поднимаясь по каталогам.
lint:
	@set -e; for m in $(TARGETS); do \
		echo "lint: $$m"; (cd $$m && $(GOLANGCI) run ./...); \
	done

# Зависимости из depends_on compose поднимает сам.
up:
	docker compose up -d --build $(SVC)

web:
	npm --prefix frontend/web run dev -- --port $(WEB_PORT)

build-web:
	npm --prefix frontend/web run build -- --webpack

mobile:
	npm --prefix $(MOBILE_DIR) run android

# Показывает идентификаторы устройств, которые можно указать в MOBILE_DEVICE.
mobile-devices:
	"$$MOBILE_ADB" devices -l

# Устанавливает Linux SDK в WSL с интерактивным подтверждением лицензий.
# https://developer.android.com/tools/sdkmanager
mobile-sdk:
	sh $(MOBILE_DIR)/scripts/install-sdk.sh

# Устанавливает JS-зависимости из package-lock.json.
mobile-deps:
	npm ci --prefix $(MOBILE_DIR)

# mobile-rebuild удаляет android/ вместе с локальными правками перед генерацией.
mobile-rebuild: MOBILE_PREBUILD_FLAGS := --clean
mobile-rebuild: mobile-build

# Expo подготавливает android/, затем Gradle собирает debug APK для эмулятора.
# Foojay 0.5.0 использует IBM_SEMERU, удалённый в Gradle 9.
# Убери замену и проверку версии, когда Foojay из React Native станет совместим с Gradle.
mobile-build:
	cd $(MOBILE_DIR) && npx --no-install expo prebuild --platform android --no-install $(MOBILE_PREBUILD_FLAGS)
	sed -i 's/foojay-resolver-convention").version("0\.5\.0")/foojay-resolver-convention").version("1.0.0")/' "$(MOBILE_FOOJAY_FILE)"
	@grep -Fq 'foojay-resolver-convention").version("1.0.0")' "$(MOBILE_FOOJAY_FILE)" || { \
		printf '%s\n' 'Foojay 1.0.0 не найден. Проверь совместимость Foojay и Gradle, затем обнови правило mobile-build.' >&2; \
		exit 1; \
	}
	cd $(MOBILE_DIR) && ANDROID_HOME="$$MOBILE_SDK" ./android/gradlew -p android :app:assembleDebug \
		-PreactNativeArchitectures=x86_64

# Показываем, как выбрать устройство, до любой команды ADB, меняющей его состояние.
mobile-check-device:
	@test -n "$$MOBILE_DEVICE" || { \
		printf '%s\n' 'Посмотри ID через make mobile-devices и укажи MOBILE_DEVICE в frontend/mobile/.env.wsl.local.' >&2; \
		exit 1; \
	}

# Windows ADB читает APK по Windows-пути, который возвращает wslpath.
mobile-install: mobile-check-device
	@set -e; apk="$$(wslpath -w "$$PWD/$(MOBILE_APK)")"; \
	"$$MOBILE_ADB" -s "$$MOBILE_DEVICE" install -r "$$apk"; \
	"$$MOBILE_ADB" -s "$$MOBILE_DEVICE" shell pm path ru.sto.engineer

# Metro остаётся в переднем плане. Подключение устройства выполняет mobile-open.
# https://docs.expo.dev/develop/development-builds/use-development-builds/
mobile-metro:
	cd $(MOBILE_DIR) && npx --no-install expo start --dev-client --localhost --port $(MOBILE_METRO_PORT)

# ADB прокидывает порт эмулятора на localhost Windows, где доступен Metro из WSL.
mobile-open: mobile-check-device
	"$$MOBILE_ADB" -s "$$MOBILE_DEVICE" reverse tcp:$(MOBILE_METRO_PORT) tcp:$(MOBILE_METRO_PORT)
	"$$MOBILE_ADB" -s "$$MOBILE_DEVICE" shell am start -a android.intent.action.VIEW \
		-d 'exp+sto-engineer://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A$(MOBILE_METRO_PORT)' ru.sto.engineer

infra:
	docker compose up -d $(INFRA)

stop:
	docker compose stop $(SVC)

logs:
	docker compose logs -f --tail=100 $(SVC)

ps:
	docker compose ps -a

# RUN_ENV_$(SVC) — переменные выбранного сервиса: SVC=users → RUN_ENV_users.
run:
ifeq ($(filter $(SVC),$(RUN_SERVICES)),)
	$(error укажи сервис: make run SVC=<$(RUN_SERVICES)>)
endif
	set -a; . ./.env; set +a; cd $(SVC) && env $(RUN_ENV_$(SVC)) go run ./cmd/$(SVC)

# То же, что run, но для чтения глазами: LOG_LEVEL=debug и вывод через jq (нужен в системе).
# Фильтр jq: строка-JSON разворачивается, любая другая печатается как есть.
dev:
ifeq ($(filter $(SVC),$(RUN_SERVICES)),)
	$(error укажи сервис: make dev SVC=<$(RUN_SERVICES)>)
endif
	@set -a; . ./.env; set +a; cd $(SVC) && env $(RUN_ENV_$(SVC)) LOG_LEVEL=debug go run ./cmd/$(SVC) \
		| jq -R '. as $$line | try fromjson catch $$line'

down:
	docker compose down

dev-up: infra
	@echo "==> Инфраструктура проверена/запущена."
	@echo "==> Запускаем $(SVC) в отладчике (dlv headless на :2345)..."
	@set -a; . ./.env; set +a; cd $(SVC) && env $(RUN_ENV_$(SVC)) LOG_LEVEL=debug \
		dlv debug ./cmd/$(SVC) --headless --listen=:2345 --api-version=2 --accept-multiclient --check-go-version=false
