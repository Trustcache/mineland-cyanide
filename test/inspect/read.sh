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
want=re.compile(r'^(___\d+)?[-+]\[(SBAssistantIslandStageController (_postAssistantIslandLayoutUpdate|_sceneClientSettingsDidUpdate|invalidate|setSceneController:|_dismiss|dismiss|_deactivateScene:|sceneController)|SBAssistantIslandStageCoordinator (_removeSceneController:|_newSceneControllerForWindowScene\S*|initWithScene\S*|sceneDidInvalidate:withContext:|_invalidateSceneControllersForWindowScene:|_fetchStageControllerForWindowScene:states?:|canBeginInteractive\S*|_tearDownAllStageControllers|_reduceMotionStatusDidChange:|stageControllerActiveStateDidChange:)|SBUISceneController \S*|SBBannerManager _assistantIslandFrameDidChange:|SBSystemUISceneController _?(removeSceneController|initWith|invalidate)\S*|\S+ _removeSceneController:)\]')
on=False; cur=''
for l in open(sys.argv[1],errors='replace'):
    if l and not l[0].isdigit() and not l[0].isspace():
        name=l.strip().rstrip(':')
        if 'ssistantIsland' in name and name[0] in '-+' and 'Stage' not in name.split()[0]: print('NAME '+name)
        on=bool(want.match(name)); cur=name
        if on: print('FUNC '+name)
    elif on: print('DIS '+l.rstrip()[17:])
    if re.search(r'AssistantIslandLayoutDidChange|postAssistantIslandLayoutUpdate|removeSceneController|updateResidentInactive|setAmbientModeEntered|setHostWindowAlpha|isResidentInactive|_isPrewarmDisabled',l) or '_stageCoordinator' in l or 'assistantIslandWorkspace' in l or 'AssistantIslandStageCoordinator' in l: print('USE '+cur+' | '+l.rstrip()[17:])
P
