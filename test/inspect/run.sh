#!/bin/bash
# Reads iOS code from the simulator's files. Nothing is booted.
set -uo pipefail
W="$(mktemp -d)"
ROOT="$(xcrun simctl list runtimes -j | python3 -c 'import json,sys; print([r["runtimeRoot"] for r in json.load(sys.stdin)["runtimes"] if r["identifier"].endswith("iOS-27-2")][0])')"
echo "root $ROOT"
cat > "$W/dis.py" <<'P'
import lldb, re, os
KEY = re.compile(r'axLimitedSize|imitedSizeSupport|aximumNumberOfElements|inimumNumberOfContainers|contentBorderEnabled(?!ForC|ForM)|limitedSizeCompactIntra')
NAME = re.compile(r'SystemApertureSettings setDefaultValues|imitedSize|aximumNumberOfElements|minimumSensorRegionFrame|_updateContentBorder|ontentBorder')
def dump(t, s, whole):
    out = ['FUNC ' + (s.GetName() or '')]
    for i in s.GetInstructions(t):
        out.append('DIS %s %s ; %s' % (i.GetMnemonic(t), i.GetOperands(t), i.GetComment(t) or ''))
    print('\n'.join(l[:200] for l in out[:whole]))
def run(path):
    d = lldb.debugger; e = lldb.SBError(); t = d.CreateTarget(path, 'arm64-apple-ios-simulator', None, False, e)
    print('TARGET', path, e, t.IsValid())
    m = t.GetModuleAtIndex(0); print('SYMS', m.GetNumSymbols()); done = 0
    for s in m:
        if s.GetType() != lldb.eSymbolTypeCode: continue
        n = s.GetName() or ''
        if n.startswith('objc_msgSend$'): continue
        size = s.GetEndAddress().GetFileAddress() - s.GetStartAddress().GetFileAddress()
        if 'setDefaultValues' in n and 'SystemApertureSettings' in n: dump(t, s, 900); continue
        if 'perture' not in n and 'SAUI' not in n and 'Jindo' not in n and 'RecordingIndicator' not in n: continue
        if '+[SBSystemApertureSettings' in n or size > 40000: continue
        text = '\n'.join('%s %s ; %s' % (i.GetMnemonic(t), i.GetOperands(t), i.GetComment(t) or '') for i in s.GetInstructions(t))
        if NAME.search(n) or KEY.search(text) or '0x4059, lsl #48' in text or '#0x4059000000000000' in text:
            done += 1
            if size < 9000: dump(t, s, 420)
            else:
                L = text.split('\n'); print('BIG ' + n, size); keep = set()
                for k, l in enumerate(L):
                    if KEY.search(l) or '0x4059' in l: keep.update(range(max(0, k - 14), k + 22))
                for k in sorted(keep): print('DIS', k, L[k][:190])
    print('DONE', done)
P
for F in System/Library/PrivateFrameworks/SpringBoard.framework/SpringBoard System/Library/PrivateFrameworks/SystemApertureUI.framework/SystemApertureUI; do
  ls -la "$ROOT/$F"
  lldb --batch -o "command script import $W/dis.py" -o "script import dis; dis.run('$ROOT/$F')" 2>&1 | grep -vE "^\(lldb\)" | head -6000
done
