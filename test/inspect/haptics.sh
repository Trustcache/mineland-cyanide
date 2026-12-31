#!/bin/bash
# How iOS plays haptics. Reads files only, boots nothing.
set -uo pipefail
W="$(mktemp -d)"
R="$(xcrun simctl list runtimes -j | python3 -c 'import json,sys
r=[r for r in sorted(json.load(sys.stdin)["runtimes"],key=lambda r:r["version"]) if r["identifier"].split(".")[-1].startswith("iOS")][-1]; print("VERSION",r["version"],file=sys.stderr)
print(r.get("runtimeRoot") or r["bundlePath"]+"/Contents/Resources/RuntimeRoot")')"
echo "ROOT $R"
SB="$R/System/Library/PrivateFrameworks/SpringBoard.framework/SpringBoard"; UK="$R/System/Library/PrivateFrameworks/UIKitCore.framework/UIKitCore"
ls -la "$SB" "$UK"
[ -s "$UK" ] || { C="$(ls "$R"/System/Library/Caches/com.apple.dyld/dyld_sim_shared_cache_arm64 "$R"/System/Library/dyld/dyld_sim_shared_cache_arm64 2>/dev/null | head -1)"; [ -n "$C" ] || C="$(find /Library/Developer/CoreSimulator -name dyld_sim_shared_cache_arm64 2>/dev/null | head -1)"; echo "CACHE $C"; xcrun dyld_shared_cache_util -extract "$W/x" "$C" >/dev/null 2>&1; UK="$W/x/System/Library/PrivateFrameworks/UIKitCore.framework/UIKitCore"; [ -s "$SB" ] || SB="$W/x/System/Library/PrivateFrameworks/SpringBoard.framework/SpringBoard"; }
xcrun nm -arch arm64 "$UK" | cut -d' ' -f3- | grep -E '^[-+]\[(_?UI\w*Feedback\w*|_UIImpact\w*|_UISelection\w*Feedback\w*)[ (]' | sort -u > "$W/names"; sed 's/^/NAME /' "$W/names"
grep -E '^[-+]\[(UIFeedbackGenerator|UIImpactFeedbackGenerator|UINotificationFeedbackGenerator|UISelectionFeedbackGenerator|_UIStatesFeedbackGenerator|_UIFeedback|_UIDiscreteFeedback|_UIContinuousFeedback|_UIFeedbackPattern|_UIFeedbackParameters|_UIFeedbackCoreHapticsEngine|_UIFeedbackEngine|_UIFeedbackSystemSoundEngine|_UIFeedbackHapticsOnlyEngine) \S*([pP]lay|[iI]mpact|notificationOcc|selectionCh|hapticParameters|[vV]olume|_effective|copyWith|_performFeedback|_stats)\S*\]' "$W/names" | grep -vE 'dictionary|Dictionary' > "$W/want"
wc -l "$W/want"
while read -r N; do echo "FUNC $N"; xcrun llvm-objdump --macho -arch arm64 -d --no-leading-addr --no-show-raw-insn --dis-symname="$N" "$UK" 2>/dev/null | sed 's/^/DIS /' | head -160; done < "$W/want"
xcrun otool -arch arm64 -tV "$SB" 2>/dev/null | python3 -c '
import re,sys
cur=""; seen=set()
for l in sys.stdin:
  if not l[0].isdigit() and not l[0].isspace(): cur=l.strip().rstrip(":")
  else:
    m=re.search(r"objc_msgSend\$(\S*([iI]mpactOccurred|notificationOccurred|selectionChanged|_playFeedback|transitionToState|playImpact|performFeedback|[hH]aptic)\S*)\"?|_OBJC_CLASS_\$_(\S*Feedback\S*)",l)
    if m and (cur,m[0]) not in seen: seen.add((cur,m[0])); print("SBUSE "+cur+" | "+(m[1] or m[3]))'
