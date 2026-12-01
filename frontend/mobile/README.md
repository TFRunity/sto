# Приложение инженера

Приложение инженера на React Native и Expo. Версия `expo-dev-client` закреплена в `package-lock.json`.

## Первый запуск в WSL с эмулятором Windows

Windows запускает виртуальный телефон. В WSL собираем APK, запускаем Metro для загрузки кода экранов и поднимаем сервер СТО для входа и работы с заказами. Цели `make` запускай из корня репозитория в WSL. [Makefile](../../Makefile).

### 1. Настрой Windows ADB для этой машины

В Android Studio на Windows открой Device Manager, создай или запусти виртуальное устройство и дождись домашнего экрана Android. Для приёмки используем Pixel 10 Pro с образом `x86_64`.

Один раз скопируй шаблон. В `frontend/mobile/.env.wsl.local` запиши полный путь к `adb.exe` в формате WSL. Каталог Windows SDK указан в Android Studio в **SDK Manager → Android SDK Location**. Makefile читает локальный файл при запуске из корня проекта. [Шаблон настроек](.env.wsl.example).

```sh
cp -n frontend/mobile/.env.wsl.example frontend/mobile/.env.wsl.local
```

При первом запуске или при смене эмулятора выведи список устройств.

```sh
make mobile-devices
```

Скопируй первый столбец строки со статусом `device` в `MOBILE_DEVICE`. Например, для строки `emulator-5554 device product:sdk_gphone64_x86_64 ...` запиши `MOBILE_DEVICE=emulator-5554`. Этот параметр обязателен для `make mobile-install` и `make mobile-open`. Локальный файл игнорируется Git.

### 2. Подготовь инструменты сборки в WSL

Если используешь Node.js 22, установи версию от 22.13.0. Это минимум для ветки 22 в зависимостях React Native и Metro. Для новой установки JDK можно использовать рекомендуемую для React Native версию 17. Также понадобятся npm, `make` и Docker Compose v2. Windows SDK управляет эмулятором, а Linux SDK нужен Gradle для сборки в WSL. [Настройка React Native 0.85](https://reactnative.dev/docs/0.85/set-up-your-environment).

```sh
node --version
npm --version
java -version
javac -version
jar --version
make --version
docker compose version
```

Скачай Linux-архив **Command line tools only** в доступный из WSL каталог. Запиши путь к архиву и SHA-256 со страницы загрузки в `MOBILE_SDK_ARCHIVE` и `MOBILE_SDK_SHA256` в `frontend/mobile/.env.wsl.local`. Цель сверит сумму, распакует архив через `jar`, затем предложит принять лицензии и установит компоненты SDK. [Загрузка Android Command-line Tools](https://developer.android.com/studio#command-line-tools-only).

```sh
make mobile-sdk
```

Если `sdkmanager` уже установлен в `~/Android/Sdk/cmdline-tools/latest/bin/`, поля архива можно оставить пустыми. Для другого каталога SDK запиши абсолютный путь в `MOBILE_SDK` в том же файле. [Справка по sdkmanager](https://developer.android.com/tools/sdkmanager).

Установи зависимости приложения по `package-lock.json`. Цель заполняет `frontend/mobile/node_modules` и может обновить кэш npm. Повторяй её после изменения lock-файла.

```sh
make mobile-deps
```

### 3. Подними сервер СТО и проверь доступ из Windows

Если Docker установлен как служба внутри WSL, проверь её через `systemctl is-active docker`. При ответе `inactive` запусти `sudo systemctl start docker` в своём терминале WSL и введи пароль там, если система его запросит.

Подготовь корневой `.env` и запусти стенд из корня репозитория. Цель собирает образы и запускает контейнеры. При первом запуске могут создаться тома и примениться миграции. [Настройка стенда](../../stuff/RUNNING.md#2-первая-настройка-один-раз).

```sh
make up
```

#### Сервисы стенда

`make up` поднимает стандартный набор Compose. Для входа приложение идёт через `nginx → gateway → users → users-db`. Сразу после входа пул заявок обращается также к `orders`. Для приёмки оставь запущенным весь набор.

| Для чего | Контейнеры |
|---|---|
| Вход в API, авторизация и профиль | `nginx`, `gateway`, `users`, `users-db` |
| Пул заявок, заказы, приём и карточки автомобилей | `orders`, `orders-db`, `vehicle`, `vehicle-db` |
| Каталоги товаров и услуг | `inventory`, `inventory-db`, `services`, `services-db` |
| Чат | `chat`, `chat-db` |
| Очереди, формирование PDF и веб-интерфейс за тем же nginx | `rabbitmq`, `gotenberg`, `web` |

Metro запускается отдельно в WSL, эмулятор — в Windows. Для перечисленных сценариев достаточно стандартного профиля Compose. [Зависимости Compose](../../docker-compose.yml) · [Маршруты Gateway](../../gateway/internal/routes.go).

В PowerShell проверь запрос к защищённому маршруту без входа.

```powershell
curl.exe -i http://127.0.0.1/api/orders
```

Ожидаемый ответ — HTTP 401. Он показывает, что запрос из Windows дошёл через nginx до Gateway. При ошибке соединения или HTTP 502 проверь состояние контейнеров через `make ps` из корня проекта.

Для эмулятора адрес `10.0.2.2` ведёт к локальному адресу Windows, поэтому приложение по умолчанию использует `http://10.0.2.2/api`. Если в окружении Expo задана переменная `EXPO_PUBLIC_API_URL`, проверь, что она указывает на API этого стенда. [Сеть Android Emulator](https://developer.android.com/studio/run/emulator-networking-address).

### 4. Собери APK и установи его на эмулятор

Собрать APK можно сразу после подготовки инструментов на шаге 2, пока эмулятор и стенд выключены. Эмулятор понадобится для установки, а стенд — для проверки входа.

`make mobile-build` подготавливает `frontend/mobile/android/` через Expo и собирает debug APK для `x86_64` через Gradle. Цель обновляет Foojay с 0.5.0 до 1.0.0 в локальном `node_modules` и проверяет версию перед Gradle. Это обход ошибки `IBM_SEMERU` в Gradle 9.3.1. При первой сборке Gradle может дополнительно установить Build-Tools 35.0.0 и CMake 3.22.1. [Журнал изменений Foojay](https://github.com/gradle/foojay-toolchains/blob/main/CHANGELOG.md) · [Установка NDK и CMake](https://developer.android.com/studio/projects/install-ndk).

```sh
make mobile-build
```

После изменения нативных зависимостей или настроек Expo выполни `make mobile-rebuild`. Команда удаляет `frontend/mobile/android/` вместе с локальными правками, генерирует его заново и собирает APK. Перед запуском сохрани нужные правки из этого каталога. [Чистая генерация Expo](https://docs.expo.dev/workflow/continuous-native-generation/#clean).

После сообщения `BUILD SUCCESSFUL` установи APK на запущенный эмулятор. Цель передаёт Windows ADB путь к APK через `wslpath -w`. Ожидаемые результаты — `Success` и путь к установленному `base.apk`.

```sh
make mobile-install
```

### 5. Запусти Metro и открой приложение

В отдельном терминале WSL из корня проекта запусти Metro и оставь терминал открытым. По умолчанию используется порт 8081. Если его занимает Users на хосте или другой процесс, задай свободный порт в `.env.wsl.local`, например `MOBILE_METRO_PORT=8181`.

```sh
make mobile-metro
```

В PowerShell выполни `curl.exe -fsS http://127.0.0.1:8081/status`, подставив свой порт, если менял его. Ответ `packager-status:running` подтверждает, что Metro в WSL доступен из Windows. Если ответа нет, сверь порт в терминале Expo с настройкой `MOBILE_METRO_PORT` и проверь его доступность через localhost Windows. [Доступ к приложениям WSL из Windows](https://learn.microsoft.com/windows/wsl/networking#accessing-linux-networking-apps-from-windows-localhost).

Открой приложение из другого терминала WSL в корне проекта. `make mobile-open` берёт ID из `.env.wsl.local`, прокидывает выбранный порт через `adb reverse` и открывает приложение с адресом Metro.

```sh
make mobile-open
```

### 6. Проверь вход инженера

При первом открытии Expo может показать подсказку Developer Menu. Нажми **Continue**, затем закрой меню кнопкой **Close**. Дождись экрана «Вход инженера» и используй локальную учётку инженера. Успешная проверка — приложение открывает список заказов и показывает данные или пустое состояние без ошибки запроса. Если экран входа появился, а запросы не проходят, проверь доступность API по адресу `http://10.0.2.2/api/orders` в браузере эмулятора. Ответ HTTP 401 без сессии ожидаем. [Данные для локальной проверки](../../stuff/RUNNING.md#6-ручная-проверка-api-curl).

## Повторный запуск

Если APK уже установлен и машина настроена, порядок такой.

1. Запусти Pixel в Android Studio. Если выбрал другой эмулятор или ADB выдал ошибку о недоступном устройстве, выполни `make mobile-devices` и обнови `MOBILE_DEVICE`.
2. Если Docker или стенд остановлены, запусти Docker в WSL и выполни `make up`. Уже работающий стенд можно использовать повторно.
3. Если Metro остановлен, выполни `make mobile-metro` в отдельном терминале WSL и оставь его открытым.
4. Выполни `make mobile-open` из корня в другом терминале. После перезапуска эмулятора повтори эту команду, чтобы восстановить перенаправление порта.

| Когда | Что повторить |
|---|---|
| Новая машина | Настроить `.env.wsl.local` и корневой `.env`, выполнить `make mobile-sdk`, `make mobile-deps`, `make mobile-build` и `make mobile-install`. |
| Новый эмулятор | Уточнить ID через `make mobile-devices`, обновить `MOBILE_DEVICE` и установить готовый APK через `make mobile-install`. |
| Изменился lock-файл | Выполнить `make mobile-deps`. Если изменились нативные зависимости, выполнить `make mobile-rebuild` и `make mobile-install`. |
| Изменилась Android-конфигурация Expo | Выполнить `make mobile-rebuild` и `make mobile-install`. Если сборка требует новую версию SDK, сначала обновить компоненты. |
| Есть локальные правки в `android/` для отладки | Выполнить `make mobile-build` и `make mobile-install`. Перед чистой регенерацией сохранить нужные правки. |
| Изменились TypeScript, экраны или стили | Сохранить файл при запущенном Metro. |

`make mobile` запускает Metro и автоматически открывает приложение, когда Expo сам видит устройство через ADB. Для Pixel в Windows с Expo в WSL используй `make mobile-metro` и `make mobile-open`.

Для физического устройства задай `EXPO_PUBLIC_API_URL` в `frontend/mobile/.env.local` с LAN-адресом компьютера и префиксом `/api`. Для веба `make web` направляет `/api` в локальный nginx по `http://127.0.0.1`. При другом порте задай `STO_NGINX_ORIGIN` при запуске веба.

## Правки экранов и результат сборки

Код приложения находится в `frontend/mobile/`. Навигация и сборка экранов — в `App.tsx`, интерфейс сценария — в `features/<сценарий>/view.tsx`, запросы — в `controller.ts`, поля и валидация — в `form.ts` или `form.tsx`, если у экрана есть форма. Общий код Android находится в `frontend/mobile/common/`. Например, надпись «Пул заявок» меняется в [экране пула](features/pool/view.tsx).

Оставь `make mobile-metro` запущенным и сохрани правку в редакторе. Fast Refresh отправит обновление в приложение, и экран изменится на Pixel через несколько секунд. Если правка не появилась, проверь **Fast Refresh** в меню разработчика или нажми `r` в интерактивном терминале Metro для полной перезагрузки приложения. [Fast Refresh в React Native](https://reactnative.dev/docs/fast-refresh) · [Клавиши Expo CLI](https://docs.expo.dev/more/expo-cli/#develop).

| Что проверяем | Где увидеть результат |
|---|---|
| Metro запущен | В терминале `make mobile-metro` видно `Waiting on` с адресом на выбранном порту. Из Windows `/status` возвращает `packager-status:running`. |
| JavaScript загружен | После открытия приложения терминал Metro пишет `Android Bundled … index.ts`, а Pixel показывает экран приложения. Ошибки сборки JavaScript появляются в терминале Metro и на эмуляторе. Подробный журнал Expo — `frontend/mobile/.expo/dev/logs/start.log`. |
| Нативный APK собран | В терминале `make mobile-build` Gradle пишет `BUILD SUCCESSFUL`. Файл появляется по пути `frontend/mobile/android/app/build/outputs/apk/debug/app-debug.apk`. |
| APK установлен на выбранный эмулятор | В терминале `make mobile-install` ADB печатает `Success` и путь к установленному `base.apk`. |

## Настройки, которые меняют вместе

`MOBILE_ADB`, `MOBILE_DEVICE`, `MOBILE_SDK` и `MOBILE_METRO_PORT` относятся к локальному окружению. Храни их в `.env.wsl.local`.

| Настройка | Что проверить перед изменением |
|---|---|
| Expo, React Native, Gradle и версии Android SDK | Сверь lock-файл, сгенерированный Gradle Wrapper, компоненты в `mobile-sdk` и локальное исправление Foojay в `mobile-build`. Сохрани явный `--dev-client` в npm-сценарии `android`: Expo prebuild заменяет короткую форму `expo start --android` на `expo run:android`, меняя смысл `make mobile`. [package.json](package.json) · [package-lock.json](package-lock.json) · [установка SDK](scripts/install-sdk.sh) · [Makefile](../../Makefile) |
| `x86_64` и путь к APK | Сверь архитектуру эмулятора с `-PreactNativeArchitectures`. Если поменялся вариант сборки или путь к APK, обнови `MOBILE_APK` и команду установки. [Makefile](../../Makefile) |
| `ru.sto.engineer` и `sto-engineer` | `android.package` используется в проверке установки, открытии приложения и настройках Firebase. Из `slug` Expo создаёт схему `exp+sto-engineer`, на которую ссылается `mobile-open`. После изменения пересобери APK. [app.json](app.json) · [Makefile](../../Makefile) · [ADR-045](../../stuff/adr/architecture/ADR-045-android-push.md) |
| Адрес API и префикс `/api` | Сверь адрес по умолчанию и `EXPO_PUBLIC_API_URL` с публикацией порта nginx, маршрутом до Gateway и запросами из эмулятора. [Клиент API](common/api/controller.ts) · [Docker Compose](../../docker-compose.yml) · [nginx](../../deploy/nginx/nginx.conf) · [ADR-038](../../stuff/adr/infrastructure/ADR-038-docker-compose-nginx.md) |

## Уведомления Android

Для push нужна Android development-сборка на устройстве или эмуляторе с
Google Play services. В Firebase зарегистрируй Android-приложение
`ru.sto.engineer`, а в Expo настрой учётные данные FCM v1. Укажи в
`.env.local` `EXPO_PUBLIC_EAS_PROJECT_ID` и `GOOGLE_SERVICES_FILE`. Для
локальной сборки файл `google-services.json` можно положить в корень
приложения и использовать `GOOGLE_SERVICES_FILE=./google-services.json`.

После входа включи «Получать уведомления» в профиле и выдай разрешение Android.
Серверные сценарии и статус проверки описаны в
[вечере чатов и push](../../stuff/tasks/evening-04.md).
[Настройка Expo Push](https://docs.expo.dev/push-notifications/push-notifications-setup/)
