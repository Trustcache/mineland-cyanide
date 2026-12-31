#!/bin/bash
# Prints the assembly of a few SpringBoard methods. Reads files only, boots nothing.
set -uo pipefail
W="$(mktemp -d)"; REL=System/Library/PrivateFrameworks/SpringBoard.framework/SpringBoard
xcrun simctl list runtimes | grep iOS
ROOTS="$(xcrun simctl list runtimes -j | python3 -c 'import json,sys
for r in sorted(json.load(sys.stdin)["runtimes"],key=lambda r:r["version"]):
  if r["version"].startswith("27"): print(r.get("runtimeRoot") or r["bundlePath"]+"/Contents/Resources/RuntimeRoot")')"
BIN=""; CACHE=""
while read -r R; do echo "ROOT $R"; [ -s "$R/$REL" ] && [ -z "$BIN" ] && BIN="$R/$REL"
  for c in "$R"/System/Library/Caches/com.apple.dyld/dyld_sim_shared_cache_arm64* "$R"/System/Library/dyld/dyld_sim_shared_cache_arm64*; do [ -s "$c" ] && [ -z "$CACHE" ] && CACHE="$c"; done; done <<< "$ROOTS"
if [ -z "$BIN" ]; then [ -n "$CACHE" ] || CACHE="$(find /Library/Developer/CoreSimulator -name 'dyld_sim_shared_cache_arm64' 2>/dev/null | head -1)"
  echo "CACHE $CACHE"; xcrun -f dyld_shared_cache_util && xcrun dyld_shared_cache_util -extract "$W/x" "$CACHE" >/dev/null 2>&1; BIN="$W/x/$REL"; fi
echo "BIN $BIN"; ls -la "$BIN" || exit 1
xcrun otool -arch arm64 -tV "$BIN" > "$W/all.s" 2>/dev/null; ls -la "$W/all.s"
python3 - "$W/all.s" <<'P'
import re,sys
want=re.compile(r'^(___\d+)?[-+]\[(SB(Lock|Volume|Combination)HardwareButton \S*|SBClickGestureRecognizer \S*|SBPressGestureRecognizer (init\S*|setAllowed\S*)|SBLockHardwareButtonActions perform\S*|SBCombinationHardwareButtonActions perform\S*|SBHardwareButtonService (consume\S*|hasConsumers\S*)|SBHardwareButtonGestureParametersProvider\S* \S*|SpringBoard (_toggleSearch|takeScreenshot|_simulate\S*|\S*[hH]ardwareButton))\]')
on=False; cur=''
for l in open(sys.argv[1],errors='replace'):
    if l and not l[0].isdigit() and not l[0].isspace():
        name=l.strip().rstrip(':')
        if re.search('HardwareButton|ClickGesture|SBSystemGestureManager',name) and name[0] in '-+': print('NAME '+name)
        on=bool(want.match(name)); cur=name
        if on: print('FUNC '+name)
    elif on: print('DIS '+l.rstrip()[17:])
    if re.search(r'SBClickGestureRecognizer|addGestureRecognizer:withType|setMaximumPressCount',l): print('USE '+cur+' | '+l.rstrip()[17:])
P
