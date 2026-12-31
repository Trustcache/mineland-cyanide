#!/bin/bash
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; W="$(mktemp -d)"; L="$W/look"; mkdir "$L"
xcrun clang -arch arm64 -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" -mios-simulator-version-min=17.0 -fobjc-arc -dynamiclib -framework UIKit -framework QuartzCore -framework CoreGraphics -framework Foundation -o "$W/look.dylib" "$HERE/Look.m" || exit 1
codesign -s - -f "$W/look.dylib"
RT="$(xcrun simctl list runtimes -j | python3 -c 'import json,sys; print([r["identifier"] for r in json.load(sys.stdin)["runtimes"] if r["version"].startswith("27.2") and any(d["name"]=="iPhone Air" for d in r.get("supportedDeviceTypes",[]))][0])')"
U="$(xcrun simctl create look "iPhone Air" "$RT")"; echo "$RT $U"; xcrun simctl boot "$U"; xcrun simctl bootstatus "$U" -b >/dev/null
xcrun simctl status_bar "$U" override --batteryLevel 68 --batteryState discharging --wifiBars 2 --cellularBars 3 || true
xcrun simctl spawn "$U" launchctl setenv LOOK_DIR "$L"; xcrun simctl spawn "$U" launchctl setenv LOOK_PART "$1"; xcrun simctl spawn "$U" launchctl setenv DYLD_INSERT_LIBRARIES "$W/look.dylib"
xcrun simctl spawn "$U" launchctl stop com.apple.SpringBoard
for _ in $(seq 1 420); do
  for r in "$L"/*.ready; do [ -e "$r" ] || continue; n="$(basename "$r" .ready)"; [ -e "$L/$n.go" ] && continue
    xcrun simctl io "$U" screenshot --mask=ignored "$L/$n.png" >/dev/null 2>&1
    case "$n" in *-home) [ "$n" = start-home ] || xcrun simctl launch "$U" com.apple.Preferences >/dev/null;; *-app) xcrun simctl terminate "$U" com.apple.Preferences;; esac
    touch "$L/$n.go"; done
  [ -e "$L/finished" ] && break; sleep 1
done
cat "$L/look.txt"
for p in "$L"/*.png; do [ -s "$p" ] || continue; n="$(basename "$p" .png)"; sips -c 520 1260 --cropOffset 1 1 -Z 840 -s format jpeg -s formatOptions 60 "$p" --out "$L/$n.jpg" >/dev/null; base64 -i "$L/$n.jpg" | tr -d '\n' | fold -w 6000 | sed "s/^/PIC $n /"; echo; done
