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
want=re.compile(r'^(___\d+)?[-+]\[(SBAssistantIslandStageController (_updateResidentInactive|_setHostWindowAlpha:|isResidentInactive|_updateSystemApertureSuppression\S*|_updateSystemApertureAnimationStyle|_updateStageState\S*|_setStageState\S*|_updateSceneSettings\S*|_updatePlaceholder\S*|invalidate|settings:changedValueForKey:|_updateSystemAperture\S*|initWith\S*)|SBAssistantIslandStageCoordinator (_allowsResidentInactiveStages|_updateResidentInactiveStage\S*|_isPrewarmDisabledForClientCrashLoop|_isReduceMotionEnabled|_noteClientDidCrash|stageContentViewForWindowScene:|stageControllerForWindowScene:|stageController\S*|initWith\S*|init)|SBAssistantIslandWorkspace (stageCoordinator|sharedInstance|init\S*)|SBAssistantIslandSettings setDefaultValues)\]')
on=False
for l in open(sys.argv[1],errors='replace'):
    if l and not l[0].isdigit() and not l[0].isspace():
        name=l.strip().rstrip(':')
        if 'SBAssistantIsland' in name and name[0] in '-+': print('NAME '+name)
        on=bool(want.match(name))
        if on: print('FUNC '+name)
    elif on: print('DIS '+l.rstrip()[17:] if len(l)>17 else l.rstrip())
P
