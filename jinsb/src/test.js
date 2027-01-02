// node jinsb/src/test.js : runs the built Haptic Boost against a mock of the jinsb script API with a fake clock
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), crypto = require("crypto");
const root = path.join(__dirname, ".."), entry = JSON.parse(fs.readFileSync(path.join(root, "repo.json"), "utf8")).packages.find(p => p.id === "trustcache.hapticboost");
const file = fs.readFileSync(path.join(root, entry.file)); assert.equal(crypto.createHash("sha256").update(file).digest("hex"), entry.sha256);
const pkg = JSON.parse(file);
assert(pkg.script.includes(`VERSION = "${pkg.version}"`));
const PLAY = "_playFeedback:withMinimumIntervalPassed:since:prefersRegularPace:atLocation:";
function world(prefs = {}, gone = []) {
    let t = 0, n = 0; const timers = [], felt = [], hooks = {}, logs = []; let change, flip;
    const values = { ...Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default])), ...prefs };
    const I = "impactOccurredWithIntensity:";
    const generator = style => { const id = `<UIImpactFeedbackGenerator: 0x${(++n).toString(16)}>`;
        const native = (sel, ...a) => () => { /^impactOccurred(AtLocation:)?$/.test(sel) ? g.call(I, 1) : felt.push([+t.toFixed(3), style, +a[0].toFixed(3)]); };
        const g = { toString: () => id, call: (sel, ...a) => {
            if (sel === "respondsToSelector:") return false;
            assert(/^impactOccurred/.test(sel), sel); const h = hooks["UIImpactFeedbackGenerator " + sel], o = native(sel, ...a); h ? h(g, (...b) => b.length ? native(sel, ...b)() : o(), ...a) : o(); },
            initWithStyle_: s => generator(s) }; return g; };
    const env = { cls: () => ({ alloc: () => generator(-1), call: () => false }), log: (...a) => logs.push(a.join(" ")), device: { model: "iPhone18,4", system: "27.0.1" }, pref: k => values[k],
        hook: (c, s, f) => gone.includes(s) ? false : (hooks[c + " " + s] = f, true), onPrefs: f => { change = f; }, onSwitch: f => { flip = f; }, after: (s, f) => timers.push([t + s, f]) };
    new Function(...Object.keys(env), pkg.script)(...Object.values(env));
    const wait = s => { const end = t + s; for (;;) { timers.sort((a, b) => a[0] - b[0]); if (!timers.length || timers[0][0] > end) break; const x = timers.shift(); t = x[0]; x[1](); } t = end; };
    const take = f => { felt.length = 0; f(); wait(0.5); return felt.map(x => x.slice(1)); };
    return { wait, take, felt, logs, values, generator, change: () => change(), flip: v => flip(v), hooks,
        impact: i => take(() => { const g = generator(0); i === undefined ? g.call("impactOccurred") : g.call(I, i); }),
        tick: () => take(() => hooks["UISelectionFeedbackGenerator selectionChanged"]({}, () => felt.push([t, "apple", 1]))),
        hidden: (name, sel = PLAY) => take(() => { const self = { toString: () => `<${name}: 0x1>` }; hooks["UIFeedbackGenerator " + sel](self, () => felt.push([t, "apple", 1]), {}, 0, null, true, [0, 0]); }),
        mode: type => take(() => hooks["UINotificationFeedbackGenerator _privateNotificationOccurred:"]({}, () => felt.push([0, "apple", 1]), type)) };
}
const start = (...a) => { const w = world(...a); w.wait(3); w.felt.length = 0; return w; };

// start plays one sample from the impact part: Strong -> two heavy pulses at full intensity
let w = world(); w.wait(3); assert.deepEqual(w.felt.map(x => x.slice(1)), [[2, 1], [2, 1]]);
// impact part: Strong = full + double, Medium = single 0.7, Small = single 0.4, whatever the app asked for
w = start(); assert.deepEqual(w.impact(0.2), [[2, 1], [2, 1]]);
assert.deepEqual(start({ impactLevel: "Medium" }).impact(), [[2, 0.7]]);
assert.deepEqual(start({ impactLevel: "Small" }).impact(9), [[2, 0.4]]);
// a part switched off leaves the original native haptic exactly as it was
w = start({ impactOn: false }); assert.deepEqual(w.impact(0.3), [[0, 0.3]]);
// each part has its own switch + level, independent of the others
w = start({ selectionLevel: "Small" }); assert.deepEqual(w.tick(), [[2, 0.4]]);
w = start({ selectionOn: false }); assert.deepEqual(w.tick(), [["apple", 1]]);
// private generators map to their parts and follow that part's level
w = start({ pressLevel: "Medium", keyboardLevel: "Small", edgeLevel: "Medium" });
assert.deepEqual(w.hidden("_UIClickFeedbackGenerator"), [[2, 0.7]]);          // press
assert.deepEqual(w.hidden("_UIKeyboardFeedbackGenerator"), [[2, 0.4]]);       // keyboard
assert.deepEqual(w.hidden("_UIEdgeFeedbackGenerator"), [[2, 0.7]]);           // edge
assert.deepEqual(w.hidden("_UIStatesFeedbackGenerator"), [[2, 1], [2, 1]]);   // unknown -> impact, Strong
// turning a single part off only affects that part
w = start({ pressOn: false }); assert.deepEqual(w.hidden("_UIClickFeedbackGenerator"), [["apple", 1]]); assert.deepEqual(w.impact(), [[2, 1], [2, 1]]);
// alerts: off by default the melody survives; switched on it is boosted to its level
assert.deepEqual(start().mode(1002), [["apple", 1]]);
assert.deepEqual(start({ alertOn: true, alertLevel: "Medium" }).mode(1002), [[2, 0.7]]);
// whole tweak off -> everything passes through untouched
w = start(); w.flip(false); assert.deepEqual(w.impact(0.3), [[0, 0.3]]); assert.deepEqual(w.tick(), [["apple", 1]]); w.flip(true);
// moving a slider plays one sample of the last position (impact Strong -> two pulses, once)
w = start(); w.change(); w.wait(0.1); w.change(); w.wait(3); assert.equal(w.felt.length, 2);
// a missing method is reported, not fatal
assert.match(start({}, ["impactOccurredAtLocation:"]).logs[0], /not on this iOS: .*AtLocation/);
w = start({}, [PLAY, "_playFeedback:atLocation:", "_playFeedback:withMinimumIntervalPassed:since:atLocation:"]); assert(w.logs.some(l => /central feedback method/.test(l)));
// Silent Mode: three pulses on / one off at the ringer level; off leaves it
w = start({ ringerLevel: "Medium" }); assert.deepEqual([w.mode(1004), w.mode(1005)], [[[2, 0.7], [2, 0.7], [2, 0.7]], [[2, 0.7]]]);
assert.deepEqual(start({ ringerOn: false }).mode(1004), [["apple", 1]]);
w = start({}, ["_privateNotificationOccurred:"]); assert.equal(w.take(() => w.hooks["SBRingerControl _playSoundForRingerMuted:"]({}, () => {}, true)).length, 3);
assert(!w.logs.some(l => /failed/.test(l)), w.logs.join("\n"));
console.log("haptic boost: all passed");
