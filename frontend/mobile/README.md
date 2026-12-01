# Приложение инженера

Приложение инженера на React Native и Expo. Версия `expo-dev-client` закреплена в `package-lock.json`. После клонирования установи зависимости командой `npm ci --prefix frontend/mobile` из корня проекта.

## Первый запуск в WSL с эмулятором Windows

1. В Windows запусти эмулятор в Android Studio. В WSL подготовь Docker Compose, Node.js 22, JDK и Linux Android SDK. Установи [Android Command-line Tools](https://developer.android.com/tools/sdkmanager) в `~/Android/Sdk/cmdline-tools/latest` и выполни в WSL:

   ```sh
   "$HOME/Android/Sdk/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$HOME/Android/Sdk" --licenses
   "$HOME/Android/Sdk/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$HOME/Android/Sdk" \
     'platforms;android-36' 'build-tools;36.0.0' 'ndk;27.1.12297006' platform-tools
   ```

2. Подготовь корневой `.env` по [инструкции запуска](../../stuff/RUNNING.md#2-первая-настройка-один-раз) и выполни `make up` из корня проекта. В Windows проверь, что `http://localhost/` отвечает через nginx. Android Emulator обращается к этому же nginx по `http://10.0.2.2/api`.

3. Из `frontend/mobile` в WSL сгенерируй Android-проект и собери APK. Команда ниже рассчитана на эмулятор с архитектурой `x86_64`.

   ```sh
   npx --no-install expo prebuild --platform android --no-install
   ANDROID_HOME="$HOME/Android/Sdk" ./android/gradlew -p android :app:assembleDebug \
     -PreactNativeArchitectures=x86_64
   ```

4. В отдельном терминале WSL из `frontend/mobile` запусти Metro командой `npx --no-install expo start --dev-client --localhost`. Проверь, что `http://localhost:8081/status` из Windows возвращает `packager-status:running`.

5. Из `frontend/mobile` в WSL установи APK и открой development-клиент. Подставь путь к `adb.exe` из Windows Android SDK и идентификатор эмулятора из `devices -l`.

   ```sh
   STO_WINDOWS_ADB='/mnt/c/Users/<имя>/AppData/Local/Android/Sdk/platform-tools/adb.exe'
   "$STO_WINDOWS_ADB" devices -l
   STO_EMULATOR='emulator-5554'
   "$STO_WINDOWS_ADB" -s "$STO_EMULATOR" install -r \
     "$(wslpath -w "$PWD/android/app/build/outputs/apk/debug/app-debug.apk")"
   "$STO_WINDOWS_ADB" -s "$STO_EMULATOR" reverse tcp:8081 tcp:8081
   "$STO_WINDOWS_ADB" -s "$STO_EMULATOR" shell am start -a android.intent.action.VIEW \
     -d 'exp+sto-engineer://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081' \
     ru.sto.engineer
   ```

   Проверь вход под локальной учётной записью инженера из раздела «Регистрация и вход». [Данные для локальной проверки](../../stuff/RUNNING.md#6-ручная-проверка-api-curl).

## Повторный запуск

Для правок TypeScript и экранов достаточно запустить стенд и Metro, затем открыть установленное приложение. После перезапуска эмулятора повтори `adb reverse`. При изменении нативной зависимости или Android-конфигурации повтори сборку и установку APK. `make mobile` запускает Metro с автоматическим открытием Android, если Expo и ADB работают в одной среде и ADB видит эмулятор.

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
