#!/bin/sh
set -eu

sdk_root="$MOBILE_SDK"
tools_dir="$sdk_root/cmdline-tools"
sdkmanager="$tools_dir/latest/bin/sdkmanager"

if [ ! -x "$sdkmanager" ]; then
    if [ -e "$tools_dir/latest" ]; then
        printf '%s\n' "В $tools_dir/latest уже есть файлы, но sdkmanager недоступен." >&2
        exit 1
    fi
    if [ -z "$MOBILE_SDK_ARCHIVE" ] || [ -z "$MOBILE_SDK_SHA256" ]; then
        printf '%s\n' 'Укажи MOBILE_SDK_ARCHIVE и MOBILE_SDK_SHA256. См. frontend/mobile/README.md.' >&2
        exit 1
    fi

    archive="$(realpath -e -- "$MOBILE_SDK_ARCHIVE")"
    actual_checksum="$(sha256sum < "$archive")"
    if [ "${actual_checksum%% *}" != "$MOBILE_SDK_SHA256" ]; then
        printf '%s\n' 'SHA-256 архива SDK не совпадает с указанной суммой.' >&2
        exit 1
    fi

    # Распаковываем рядом с latest и переносим каталог только после проверки.
    mkdir -p "$tools_dir"
    staging="$(mktemp -d "$tools_dir/.install.XXXXXXXX")"
    trap 'rm -rf -- "$staging"' EXIT
    (cd "$staging" && jar xf "$archive")
    chmod +x "$staging"/cmdline-tools/bin/*
    test -x "$staging/cmdline-tools/bin/sdkmanager"
    mv -T -- "$staging/cmdline-tools" "$tools_dir/latest"
fi

"$sdkmanager" --sdk_root="$sdk_root" --licenses
"$sdkmanager" --sdk_root="$sdk_root" \
    'platforms;android-36' 'build-tools;36.0.0' 'ndk;27.1.12297006' platform-tools
