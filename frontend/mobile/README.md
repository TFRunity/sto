# Приложение инженера

Приложение инженера на React Native и Expo. Версия `expo-dev-client` закреплена в `package-lock.json`.

## Первый запуск в WSL с эмулятором Windows

Windows запускает виртуальный телефон. В WSL собираем APK, запускаем Metro для загрузки кода экранов и поднимаем сервер СТО для входа и работы с заказами. Дальше команды выполняются в WSL, если явно не указан PowerShell.

### 1. Запусти эмулятор и проверь ADB

В Android Studio на Windows открой Device Manager, создай или запусти виртуальное устройство и дождись домашнего экрана Android. Для приёмки используем Pixel 10 Pro с образом `x86_64`.

В WSL укажи путь к `adb.exe` из Windows Android SDK. Путь к SDK можно посмотреть в Android Studio в SDK Manager. В примере замени `<имя>` на имя пользователя Windows.

```sh
STO_WINDOWS_ADB='/mnt/c/Users/<имя>/AppData/Local/Android/Sdk/platform-tools/adb.exe'
"$STO_WINDOWS_ADB" devices -l
```

В списке должна быть строка вроде `emulator-5554 device`. Подставь идентификатор из первого столбца и проверь архитектуру. Для приведённой ниже команды сборки ожидается `x86_64`. Если эмуляторов несколько, используй идентификатор нужного устройства во всех командах установки и запуска.

```sh
STO_EMULATOR='emulator-5554'
"$STO_WINDOWS_ADB" -s "$STO_EMULATOR" shell getprop ro.product.cpu.abi
```

### 2. Подготовь инструменты сборки в WSL

Если используешь Node.js 22, установи версию от 22.13.0. Это минимум для ветки 22 в зависимостях React Native и Metro. Для новой установки JDK можно использовать рекомендуемую для React Native версию 17. Также понадобятся npm, `unzip`, `make` и Docker Compose v2. Windows SDK управляет эмулятором, а Linux SDK нужен Gradle для сборки в WSL. [Настройка React Native 0.85](https://reactnative.dev/docs/0.85/set-up-your-environment).

```sh
node --version
npm --version
java -version
javac -version
unzip -v
make --version
docker compose version
```

Скачай Linux-архив **Command line tools only** и сохрани его в доступный из WSL каталог. Сверь SHA-256 с контрольной суммой на странице загрузки. [Загрузка Android Command-line Tools](https://developer.android.com/studio#command-line-tools-only).

Для первой установки подставь путь к скачанному архиву. В конце `sdkmanager` должен находиться в `~/Android/Sdk/cmdline-tools/latest/bin/`. Если он уже там, переходи к установке компонентов SDK.

```sh
STO_ANDROID_TOOLS_ZIP='/путь/к/commandlinetools-linux-…_latest.zip'
sha256sum "$STO_ANDROID_TOOLS_ZIP"
```

После сверки суммы распакуй архив.

```sh
STO_ANDROID_TOOLS_DIR="$(mktemp -d)"
unzip "$STO_ANDROID_TOOLS_ZIP" -d "$STO_ANDROID_TOOLS_DIR"
mkdir -p "$HOME/Android/Sdk/cmdline-tools"
mv -T -n "$STO_ANDROID_TOOLS_DIR/cmdline-tools" "$HOME/Android/Sdk/cmdline-tools/latest"
```

Просмотри лицензии SDK в терминале и прими нужные. Затем установи компоненты для сборки. Пакеты и принятые лицензии сохраняются в `~/Android/Sdk`. [Справка по sdkmanager](https://developer.android.com/tools/sdkmanager).

```sh
STO_ANDROID_SDK="$HOME/Android/Sdk"
STO_SDKMANAGER="$STO_ANDROID_SDK/cmdline-tools/latest/bin/sdkmanager"

"$STO_SDKMANAGER" --sdk_root="$STO_ANDROID_SDK" --licenses
"$STO_SDKMANAGER" --sdk_root="$STO_ANDROID_SDK" \
  'platforms;android-36' 'build-tools;36.0.0' 'ndk;27.1.12297006' platform-tools
```

Из корня репозитория установи зависимости приложения по `package-lock.json`. Команда заполняет `frontend/mobile/node_modules` и может обновить локальный кэш npm.

```sh
npm ci --prefix frontend/mobile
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

Из корня репозитория перейди в `frontend/mobile`. Expo создаст локальный Android-проект в `android/`, а Gradle соберёт APK и при необходимости загрузит зависимости в свой кэш. При первой сборке Android Gradle Plugin может установить CMake в Linux SDK, используя принятые на шаге 2 лицензии. Параметр `x86_64` соответствует системному образу эмулятора. [Установка NDK и CMake](https://developer.android.com/studio/projects/install-ndk).

```sh
cd frontend/mobile
npx --no-install expo prebuild --platform android --no-install
ANDROID_HOME="$HOME/Android/Sdk" ./android/gradlew -p android :app:assembleDebug \
  -PreactNativeArchitectures=x86_64
```

После сообщения `BUILD SUCCESSFUL` передай APK эмулятору через Windows ADB из того же каталога. `wslpath -w` преобразует путь к файлу в формат, доступный программе Windows. Подставь путь к ADB и идентификатор, проверенные на первом шаге. Успешная установка вернёт `Success`.

```sh
STO_WINDOWS_ADB='/mnt/c/Users/<имя>/AppData/Local/Android/Sdk/platform-tools/adb.exe'
STO_EMULATOR='emulator-5554'
"$STO_WINDOWS_ADB" -s "$STO_EMULATOR" install -r \
  "$(wslpath -w "$PWD/android/app/build/outputs/apk/debug/app-debug.apk")"
```

### 5. Запусти Metro и открой приложение

В отдельном терминале WSL из `frontend/mobile` запусти Metro на порту 8081 и оставь терминал открытым.

```sh
npx --no-install expo start --dev-client --localhost --port 8081
```

В PowerShell выполни `curl.exe -fsS http://127.0.0.1:8081/status`. Ответ `packager-status:running` подтверждает, что Metro в WSL доступен из Windows. Если ответа нет, проверь, что Expo запустился на порту 8081 и этот порт доступен через localhost Windows. Дальше ADB будет использовать именно это подключение. [Доступ к приложениям WSL из Windows](https://learn.microsoft.com/windows/wsl/networking#accessing-linux-networking-apps-from-windows-localhost).

Вернись в терминал WSL, где выполнялась установка. `adb reverse` соединяет порт 8081 эмулятора с портом 8081 Windows. Команда `am start` открывает установленное приложение и передаёт ему адрес Metro со стороны эмулятора.

```sh
"$STO_WINDOWS_ADB" -s "$STO_EMULATOR" reverse tcp:8081 tcp:8081
"$STO_WINDOWS_ADB" -s "$STO_EMULATOR" shell am start -a android.intent.action.VIEW \
  -d 'exp+sto-engineer://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081' \
  ru.sto.engineer
```

### 6. Проверь вход инженера

На эмуляторе дождись экрана входа и используй локальную учётку инженера. Успешная проверка — приложение открывает список заказов и показывает данные или пустое состояние без ошибки запроса. Если экран входа появился, а запросы не проходят, проверь доступность API по адресу `http://10.0.2.2/api/orders` в браузере эмулятора. Ответ HTTP 401 без сессии ожидаем. [Данные для локальной проверки](../../stuff/RUNNING.md#6-ручная-проверка-api-curl).

## Повторный запуск

Если APK уже установлен, при необходимости подними стенд и повтори запуск Metro и подключение приложения из шага 5. После перезапуска эмулятора заново выполни `adb reverse`. Изменения TypeScript подхватывает Metro. После изменения нативной зависимости или Android-конфигурации повтори сборку и установку из шага 4. [Как работает development-сборка Expo](https://docs.expo.dev/develop/development-builds/use-development-builds/).

`make mobile` запускает `expo start --android`. Эта цель подходит для повторного запуска, когда Expo сам видит эмулятор через ADB. Для Pixel в Windows с Expo в WSL используй явный запуск Metro и команды Windows ADB из шага 5. APK собирается и устанавливается командами шага 4.

Для физического устройства задай `EXPO_PUBLIC_API_URL` в `frontend/mobile/.env.local` с LAN-адресом компьютера и префиксом `/api`. Для веба `make web` направляет `/api` в локальный nginx по `http://127.0.0.1`. При другом порте задай `STO_NGINX_ORIGIN` при запуске веба.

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
