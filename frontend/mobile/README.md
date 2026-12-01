# Приложение инженера

Приложение инженера на React Native и Expo. Версия `expo-dev-client` закреплена в `package-lock.json`.

## Первый запуск в WSL с эмулятором Windows

Windows запускает виртуальный телефон. В WSL собираем APK, запускаем Metro для загрузки кода экранов и поднимаем сервер СТО для входа и работы с заказами. Цели `make` запускай из корня репозитория в WSL. [Makefile](../../Makefile).

### 1. Запусти эмулятор и проверь ADB

В Android Studio на Windows открой Device Manager, создай или запусти виртуальное устройство и дождись домашнего экрана Android. Для приёмки используем Pixel 10 Pro с образом `x86_64`.

В WSL укажи путь к `adb.exe` из Windows Android SDK. Путь к SDK можно посмотреть в Android Studio в SDK Manager. В примере замени `<имя>` на имя пользователя Windows.

```sh
export MOBILE_ADB='/mnt/c/Users/<имя>/AppData/Local/Android/Sdk/platform-tools/adb.exe'
"$MOBILE_ADB" devices -l
```

В списке должна быть строка вроде `emulator-5554 device`. Подставь идентификатор из первого столбца и проверь архитектуру. Для приведённой ниже команды сборки ожидается `x86_64`. Если эмуляторов несколько, используй идентификатор нужного устройства во всех командах установки и запуска.

```sh
export MOBILE_DEVICE='emulator-5554'
"$MOBILE_ADB" -s "$MOBILE_DEVICE" shell getprop ro.product.cpu.abi
```

Цели `mobile-install` и `mobile-open` прочитают эти переменные из того же терминала. В другом терминале задай их заново или передай в вызове `make`. Если значения не заданы, Makefile использует `adb.exe` из `PATH` и устройство `emulator-5554`.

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

Скачай Linux-архив **Command line tools only** в доступный из WSL каталог. Подставь путь к архиву и SHA-256 со страницы загрузки. Цель сверит сумму, распакует архив через `jar`, затем предложит принять лицензии и установит компоненты SDK. [Загрузка Android Command-line Tools](https://developer.android.com/studio#command-line-tools-only).

```sh
make mobile-sdk \
  MOBILE_SDK_ARCHIVE='/путь/к/commandlinetools-linux-…_latest.zip' \
  MOBILE_SDK_SHA256='<SHA-256 со страницы Google>'
```

Если `sdkmanager` уже установлен в `~/Android/Sdk/cmdline-tools/latest/bin/`, достаточно `make mobile-sdk`. Для другого каталога SDK задай абсолютный путь в `MOBILE_SDK` при установке и сборке. [Справка по sdkmanager](https://developer.android.com/tools/sdkmanager).

Установи зависимости приложения по `package-lock.json`. Цель заполняет `frontend/mobile/node_modules` и может обновить кэш npm. Повторяй её после изменения lock-файла.

```sh
make mobile-deps
```

### 3. Подними сервер СТО и проверь доступ из Windows

Подготовь корневой `.env` и запусти стенд из корня репозитория. Цель собирает образы и запускает контейнеры. При первом запуске могут создаться тома и примениться миграции. [Настройка стенда](../../stuff/RUNNING.md#2-первая-настройка-один-раз).

```sh
make up
```

В PowerShell проверь запрос к защищённому маршруту без входа.

```powershell
curl.exe -i http://127.0.0.1/api/orders
```

Ожидаемый ответ — HTTP 401. Он показывает, что запрос из Windows дошёл через nginx до Gateway. При ошибке соединения или HTTP 502 проверь состояние контейнеров через `make ps` из корня проекта.

Для эмулятора адрес `10.0.2.2` ведёт к локальному адресу Windows, поэтому приложение по умолчанию использует `http://10.0.2.2/api`. Если в окружении Expo задана переменная `EXPO_PUBLIC_API_URL`, проверь, что она указывает на API этого стенда. [Сеть Android Emulator](https://developer.android.com/studio/run/emulator-networking-address).

### 4. Собери APK и установи его на эмулятор

Собрать APK можно сразу после подготовки инструментов на шаге 2, пока эмулятор и стенд выключены. Эмулятор понадобится для установки, а стенд — для проверки входа.

`make mobile-build` вызывает Expo для генерации `frontend/mobile/android/` и собирает debug APK для `x86_64` через Gradle. Цель также заменяет Foojay 0.5.0 на 1.0.0 в локальной зависимости React Native 0.85.3, чтобы Gradle 9.3.1 не падал на `IBM_SEMERU`. При первой сборке Gradle может дополнительно установить Build-Tools 35.0.0 и CMake 3.22.1. [Журнал изменений Foojay](https://github.com/gradle/foojay-toolchains/blob/main/CHANGELOG.md) · [Установка NDK и CMake](https://developer.android.com/studio/projects/install-ndk).

```sh
make mobile-build
```

После сообщения `BUILD SUCCESSFUL` установи APK на запущенный эмулятор. Цель передаёт Windows ADB путь к APK через `wslpath -w`. Ожидаемые результаты — `Success` и путь к установленному `base.apk`.

```sh
make mobile-install
```

### 5. Запусти Metro и открой приложение

В отдельном терминале WSL из корня проекта запусти Metro на порту 8081 и оставь терминал открытым.

```sh
make mobile-metro
```

В PowerShell выполни `curl.exe -fsS http://127.0.0.1:8081/status`. Ответ `packager-status:running` подтверждает, что Metro в WSL доступен из Windows. Если ответа нет, проверь, что Expo запустился на порту 8081 и этот порт доступен через localhost Windows. Дальше ADB будет использовать именно это подключение. [Доступ к приложениям WSL из Windows](https://learn.microsoft.com/windows/wsl/networking#accessing-linux-networking-apps-from-windows-localhost).

Вернись в терминал WSL, где выполнялась установка. `make mobile-open` соединяет порт 8081 эмулятора с портом 8081 Windows через `adb reverse`, затем открывает приложение с адресом Metro.

```sh
make mobile-open
```

### 6. Проверь вход инженера

На эмуляторе дождись экрана входа и используй локальную учётку инженера. Успешная проверка — приложение открывает список заказов и показывает данные или пустое состояние без ошибки запроса. Если экран входа появился, а запросы не проходят, проверь доступность API по адресу `http://10.0.2.2/api/orders` в браузере эмулятора. Ответ HTTP 401 без сессии ожидаем. [Данные для локальной проверки](../../stuff/RUNNING.md#6-ручная-проверка-api-curl).

## Повторный запуск

Если APK уже установлен, при необходимости подними стенд через `make up`, а Metro через `make mobile-metro`. Открой приложение через `make mobile-open`. Повтори эту команду после перезапуска эмулятора. Изменения TypeScript подхватывает Metro. После изменения нативной зависимости или Android-конфигурации повтори `make mobile-build` и `make mobile-install`. [Как работает development-сборка Expo](https://docs.expo.dev/develop/development-builds/use-development-builds/).

`make mobile` запускает Metro и автоматически открывает приложение, когда Expo сам видит устройство через ADB. Для Pixel в Windows с Expo в WSL используй `make mobile-metro` и `make mobile-open`.

Для физического устройства задай `EXPO_PUBLIC_API_URL` в `frontend/mobile/.env.local` с LAN-адресом компьютера и префиксом `/api`. Для веба `make web` направляет `/api` в локальный nginx по `http://127.0.0.1`. При другом порте задай `STO_NGINX_ORIGIN` при запуске веба.

## Настройки, которые меняют вместе

`MOBILE_ADB`, `MOBILE_DEVICE` и `MOBILE_SDK` можно подставить под свою машину в окружении или в вызове `make`. Перед изменением настроек ниже попроси агента найти их использования по всему репозиторию, сверить связанные файлы и проверить затронутый сценарий.

| Настройка | Что проверить перед изменением |
|---|---|
| Expo, React Native, Gradle и версии Android SDK | Сверь lock-файл, сгенерированный Gradle Wrapper, компоненты в `mobile-sdk` и локальное исправление Foojay в `mobile-build`. Сохрани явный `--dev-client` в npm-сценарии `android`: Expo prebuild заменяет короткую форму `expo start --android` на `expo run:android`, меняя смысл `make mobile`. [package.json](package.json) · [package-lock.json](package-lock.json) · [установка SDK](scripts/install-sdk.sh) · [Makefile](../../Makefile) |
| `x86_64` и путь к APK | Сверь архитектуру эмулятора с `-PreactNativeArchitectures`. Если поменялся вариант сборки или путь к APK, обнови `MOBILE_APK` и команду установки. [Makefile](../../Makefile) |
| `ru.sto.engineer` и `sto-engineer` | `android.package` используется в проверке установки, открытии приложения и настройках Firebase. Из `slug` Expo создаёт схему `exp+sto-engineer`, на которую ссылается `mobile-open`. После изменения пересобери APK. [app.json](app.json) · [Makefile](../../Makefile) · [ADR-045](../../stuff/adr/architecture/ADR-045-android-push.md) |
| Порт Metro `8081` | Сверь запуск Metro, оба конца `adb reverse`, адрес в ссылке Expo и проверку из PowerShell. В режиме запуска сервисов на хосте этот же порт занимает Users. [Makefile](../../Makefile) · [Адреса и порты стенда](../../stuff/RUNNING.md#4-адреса-и-порты) |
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
