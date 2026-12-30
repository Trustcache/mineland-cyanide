#!/bin/bash
# Runs mineland.js inside the iOS Simulator's real SpringBoard (macOS, Xcode 27).
# Results go to ./out, which must not exist yet.
set -euo pipefail
OS="${1:-27.2}"
DEVICE="${2:-iPhone 17}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/out"
mkdir "$OUT"

SDK="$(xcrun --sdk iphonesimulator --show-sdk-path)"
xcrun clang -arch arm64 -isysroot "$SDK" -mios-simulator-version-min=17.0 -fobjc-arc -Wall \
  -dynamiclib -framework UIKit -framework JavaScriptCore -framework QuartzCore -framework CoreGraphics \
  -framework Foundation -o "$OUT/inject.dylib" "$ROOT/test/sim/Inject.m"
codesign -s - -f "$OUT/inject.dylib"

# A version can be installed twice, once only for the iPhone Duo: pick the
# runtime that supports this device.
RUNTIME="$(xcrun simctl list runtimes -j | OS="$OS" DEVICE="$DEVICE" python3 -c '
import json, os, sys
want = [r for r in json.load(sys.stdin)["runtimes"]
        if r["version"].startswith(os.environ["OS"]) and r.get("platform") == "iOS"]
for r in want:
    print(r["identifier"], r["version"], [d["name"] for d in r.get("supportedDeviceTypes", [])][-8:], file=sys.stderr)
print(next(r["identifier"] for r in want
           if any(d["name"] == os.environ["DEVICE"] for d in r.get("supportedDeviceTypes", []))))')"
UDID="$(xcrun simctl create mineland "$DEVICE" "$RUNTIME")"
echo "$DEVICE, $RUNTIME, $UDID"
xcrun simctl boot "$UDID"
xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl spawn "$UDID" launchctl setenv MINELAND_DIR "$ROOT"
xcrun simctl spawn "$UDID" launchctl setenv DYLD_INSERT_LIBRARIES "$OUT/inject.dylib"
sleep 5
xcrun simctl spawn "$UDID" launchctl stop com.apple.SpringBoard

for _ in $(seq 1 300); do
  for ready in "$OUT"/*.ready; do
    [ -e "$ready" ] || continue
    name="$(basename "$ready" .ready)"
    [ -e "$OUT/$name.go" ] && continue
    xcrun simctl io "$UDID" screenshot --mask=ignored "$OUT/$name.png" >/dev/null 2>&1 || true
    [ "$name" = 8-events ] && { xcrun simctl launch "$UDID" com.apple.Preferences || true; }
    touch "$OUT/$name.go"
  done
  [ -e "$OUT/finished" ] || [ -e "$OUT/crashed" ] && break
  sleep 1
done

if [ ! -s "$OUT/result.txt" ]; then
  echo "SpringBoard did not load the test"
  exit 1
fi
cat "$OUT/result.txt"
# Small pictures of the top of the screen, readable from the log.
for name in 0-before 1-default 6-i-look 9-in-app; do
  [ -s "$OUT/$name.png" ] || continue
  sips -c 420 1260 --cropOffset 1 1 -Z 420 -s format jpeg -s formatOptions 45 "$OUT/$name.png" --out "$OUT/$name.jpg" >/dev/null || continue
  echo "PICTURE $name $(base64 -i "$OUT/$name.jpg" | tr -d '\n')"
done
if [ ! -e "$OUT/finished" ]; then
  echo "SpringBoard stopped during the test"
  find ~/Library/Logs/DiagnosticReports -name 'SpringBoard*' -newer "$OUT/inject.dylib" -exec cp {} "$OUT/" \; || true
  sleep 15
  find ~/Library/Logs/DiagnosticReports -name 'SpringBoard*' -newer "$OUT/inject.dylib" -exec cp {} "$OUT/" \; || true
  python3 "$ROOT/test/sim/crash.py" "$OUT" || true
  exit 1
fi
grep -q '^ALL PASSED' "$OUT/result.txt"
