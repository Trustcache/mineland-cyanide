#!/bin/bash
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; W="$(mktemp -d)"; sudo DevToolsSecurity -enable >/dev/null 2>&1
if [ "$1" = code ]; then
ROOT="$(xcrun simctl list runtimes -j | python3 -c 'import json,sys; print([r["runtimeRoot"] for r in json.load(sys.stdin)["runtimes"] if r["identifier"].endswith("iOS-27-2")][0])')"; echo "root $ROOT"
cat > "$W/dis.py" <<'P'
import lldb, re
W = re.compile(r'^-\[(SBSystemApertureContainerView (init|setRenderingConfiguration|setElevationStyle|_updateElevated|elevated|blob|_updateShadow|_updateBlob|setBlob|layoutSubviews|_updateContentBorder|_setup|_configure)|_SBSystemApertureGainMapView setRenderingConfiguration|SBSystemApertureCurtainViewController |SBSystemApertureViewController (viewDidLoad|loadView|.*[bB]ackgroundParent|.*[eE]levat|.*RenderingStyle|.*RenderingConfig|.*ontainerView.*(create|new|init)|_(add|create|make|new).*ontainer))')
K = re.compile(r'blobEnabling|BlackFill|ackgroundParent|elevatedSubBackground|setElevationStyle|setRenderingConfiguration')
def run(path):
    t = lldb.debugger.CreateTarget(path, 'arm64-apple-ios-simulator', None, False, lldb.SBError()); m = t.GetModuleAtIndex(0); print('SYMS', m.GetNumSymbols())
    for s in m:
        n = s.GetName() or ''
        if s.GetType() != lldb.eSymbolTypeCode or n.startswith('objc_msgSend$') or 'ystemAperture' not in n: continue
        if s.GetEndAddress().GetFileAddress() - s.GetStartAddress().GetFileAddress() > 60000: continue
        L = ['%s %s ; %s' % (i.GetMnemonic(t), i.GetOperands(t), i.GetComment(t) or '') for i in s.GetInstructions(t)]
        if W.match(n): print('FUNC ' + n); print('\n'.join('DIS ' + l[:170] for l in L[:700]))
        elif K.search('\n'.join(L)): print('USES ' + n + ' :: ' + ' | '.join(sorted(set(x.group(0) for l in L for x in [re.search(r'objc_msgSend\$[\w:]*(?:lackFill|blobEnabling|ackgroundParent|elevated|ElevationStyle|RenderingConfiguration)[\w:]*', l)] if x))))
P
lldb --batch -o "command script import $W/dis.py" -o "script import dis; dis.run('$ROOT/System/Library/PrivateFrameworks/SpringBoard.framework/SpringBoard')" 2>&1 | head -9000
else
xcrun clang -arch arm64 -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" -mios-simulator-version-min=17.0 -fobjc-arc -dynamiclib -framework UIKit -framework QuartzCore -framework CoreGraphics -framework Foundation -o "$W/look.dylib" "$HERE/Look.m" || exit 1
codesign -s - -f "$W/look.dylib"
T="$(xcrun simctl list devicetypes | grep -q 'iPhone 18 Pro Max' && echo 'iPhone 18 Pro Max' || echo 'iPhone Air')"; echo "device $T"
U="$(xcrun simctl create look "$T" com.apple.CoreSimulator.SimRuntime.iOS-27-2)"; xcrun simctl boot "$U"; xcrun simctl bootstatus "$U" -b >/dev/null
xcrun simctl spawn "$U" launchctl setenv LOOK_OUT "$W/look.txt"; xcrun simctl spawn "$U" launchctl setenv DYLD_INSERT_LIBRARIES "$W/look.dylib"
xcrun simctl spawn "$U" launchctl stop com.apple.SpringBoard
for _ in $(seq 1 180); do grep -q "LOOK END" "$W/look.txt" 2>/dev/null && break; sleep 1; done; cat "$W/look.txt"
fi
