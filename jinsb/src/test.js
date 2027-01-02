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
        const native = (sel, ...a) => () => { /^impactOccurred(AtLocation:)?$/.test(sel) ? g.call(I, 1) : felt.push([+t.toFixed(3), style, +a[0].toFixed(3)]); };   // iOS's own methods call each other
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

// the start plays one sample: two heavy pulses at full strength (punch 2, strength 100)
let w = world(); w.wait(3); assert.deepEqual(w.felt.map(x => x.slice(1)), [[2, 1], [2, 1]]);
// every impact becomes full-strength heavy, whatever the app asked for; two pulses by default
w = start(); assert.deepEqual([w.impact(), w.impact(0.2), w.impact(9)], [[[2, 1], [2, 1]], [[2, 1], [2, 1]], [[2, 1], [2, 1]]]);
// strength slider scales the intensity
w = start({ strength: 60 }); assert.deepEqual(w.impact(), [[2, 0.6], [2, 0.6]]);
// pulses-per-tap controls how many stack (the "double up")
assert.equal(start({ punch: 1 }).impact().length, 1);
assert.equal(start({ punch: 3 }).impact().length, 3);
// 0 strength is silent, across every kind
w = start({ strength: 0 }); assert.deepEqual([w.impact(), w.tick(), w.hidden("_UIClickFeedbackGenerator")], [[], [], []]);
// selection/ticks are boosted too
w = start(); assert.deepEqual(w.tick(), [[2, 1], [2, 1]]);
// off -> the original passes through untouched
w = start(); w.flip(false); assert.deepEqual(w.impact(0.3), [[0, 0.3]]); assert.deepEqual(w.tick(), [["apple", 1]]); w.flip(true);
// iOS's private generators are boosted; notification melodies are left alone
w = start(); assert.deepEqual(["_UIClickFeedbackGenerator", "_UIStatesFeedbackGenerator", "_UIEdgeFeedbackGenerator"].map(n => w.hidden(n)), [[[2, 1], [2, 1]], [[2, 1], [2, 1]], [[2, 1], [2, 1]]]);
assert.deepEqual(w.hidden("UINotificationFeedbackGenerator"), [["apple", 1]]);
// moving a slider plays one sample, of the last position (two pulses, once)
w = start(); w.change(); w.wait(0.1); w.change(); w.wait(3); assert.equal(w.felt.length, 2);
// a missing method is reported, not fatal
assert.match(start({}, ["impactOccurredAtLocation:"]).logs[0], /not on this iOS: .*AtLocation/);
// central method missing -> noted, and the ringer fallback is used
w = start({}, [PLAY, "_playFeedback:atLocation:", "_playFeedback:withMinimumIntervalPassed:since:atLocation:"]); assert(w.logs.some(l => /central feedback method/.test(l)));
// Silent Mode: three pulses on, one off, at the ringer strength; other events left alone
w = start({ ringer: 90 }); assert.deepEqual([w.mode(1004), w.mode(1005), w.mode(1002)], [[[2, 0.9], [2, 0.9], [2, 0.9]], [[2, 0.9]], [["apple", 1]]]);
assert.deepEqual(start({ ringer: 0 }).mode(1004), []);
w = start({}, ["_privateNotificationOccurred:"]); assert.equal(w.take(() => w.hooks["SBRingerControl _playSoundForRingerMuted:"]({}, () => {}, true)).length, 3);
assert(!w.logs.some(l => /failed/.test(l)), w.logs.join("\n"));
console.log("haptic boost: all passed");
