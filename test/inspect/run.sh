#!/bin/bash
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; W="$(mktemp -d)"; sudo DevToolsSecurity -enable >/dev/null 2>&1
xcrun clang -arch arm64 -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" -mios-simulator-version-min=17.0 -fobjc-arc -dynamiclib -framework UIKit -framework QuartzCore -framework CoreGraphics -framework Foundation -o "$W/look.dylib" "$ROOT/test/inspect/Look.m" || exit 1
codesign -s - -f "$W/look.dylib"
U="$(xcrun simctl create look 'iPhone Air' com.apple.CoreSimulator.SimRuntime.iOS-27-2)"; xcrun simctl boot "$U"; xcrun simctl bootstatus "$U" -b >/dev/null
xcrun simctl spawn "$U" launchctl setenv LOOK_OUT "$W/look.txt"; xcrun simctl spawn "$U" launchctl setenv DYLD_INSERT_LIBRARIES "$W/look.dylib"
xcrun simctl spawn "$U" launchctl stop com.apple.SpringBoard
for _ in $(seq 1 120); do grep -q "LOOK END" "$W/look.txt" 2>/dev/null && break; sleep 1; done
cat "$W/look.txt"
PID="$(pgrep -x SpringBoard | head -1)"; echo "pid $PID"
cat > "$W/dis.py" <<'P'
import lldb, re
def run(debugger, *_):
    t = debugger.GetSelectedTarget()
    want = re.compile(r'^[-+]\[(SBRecordingIndicatorViewController|SBSystemApertureController|SBSystemApertureCurtainViewController|SBSystemApertureViewController|_SBGainMapView|SBGainMapSubstituteView|_SBSystemApertureGainMapView|_SBSystemApertureMagiciansCurtainView|SBSystemApertureContainerView)[ (]')
    key = re.compile(r'GainMap|enderMode|gainMap|Curtain|curtain|Substitute|efeat')
    for m in t.module_iter():
        if m.file.basename != 'SpringBoard': continue
        for s in m:
            n = s.GetName() or ''
            if not want.match(n): continue
            ins = s.GetInstructions(t); lines = []
            for i in ins:
                c = i.GetComment(t) or ''; op = '%s %s' % (i.GetMnemonic(t), i.GetOperands(t))
                if i.GetMnemonic(t) in ('bl', 'b', 'cbz', 'cbnz', 'tbz', 'tbnz', 'b.eq', 'b.ne', 'fmov', 'ret') or c: lines.append('%s ; %s' % (op, c))
            text = '\n'.join(lines)
            if re.search(r'GainMap|enderMode|efeat|Substitute', text + n):
                print('FUNC ' + n)
                for l in lines[:120]: print('DIS   ' + l[:190])
P
lldb -p "$PID" --batch -o "command script import $W/dis.py" -o "script import dis; dis.run(lldb.debugger)" -o detach 2>&1 | grep -E "^(FUNC|DIS|error)" | head -1800
