// node jinsb/src/test.js : runs the built Haptic Boost against a mock of the jinsb script API with a fake clock
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), crypto = require("crypto");
const root = path.join(__dirname, ".."), entry = JSON.parse(fs.readFileSync(path.join(root, "repo.json"), "utf8")).packages.find(p => p.id === "trustcache.hapticboost");
const file = fs.readFileSync(path.join(root, entry.file)); assert.equal(crypto.createHash("sha256").update(file).digest("hex"), entry.sha256);
const pkg = JSON.parse(file);
assert(pkg.script.includes(`VERSION = "${pkg.version}"`));
const PLAY = "_playFeedback:withMinimumIntervalPassed:since:prefersRegularPace:atLocation:";
function world(prefs = {}, gone = [], how = "ivar") {
    let t = 0, n = 0; const timers = [], felt = [], hooks = {}, logs = []; let change, flip;
    const values = { ...Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default])), ...prefs };
    const S = "impactOccurred", I = "impactOccurredWithIntensity:";
    const generator = style => { const id = `<UIImpactFeedbackGenerator: 0x${(++n).toString(16)}>`;
        const native = (sel, ...a) => () => { sel === S || sel === "impactOccurredAtLocation:" ? g.call(I, 1) : felt.push([+t.toFixed(3), style, +a[0].toFixed(3)]); };   // iOS's own methods call each other
        const g = { toString: () => id, call: (sel, ...a) => {
            if (sel === "respondsToSelector:") return a[0] === "_ivarDescription" ? how !== "none" : false;
            if (sel === "_ivarDescription") return how === "ivar" ? `${id}:\nin UIImpactFeedbackGenerator:\n\t_style (long): ${style}\nin UIFeedbackGenerator:\n\t_view (UIView*): nil` : "in X:\n\t_a (long): 5";
            assert(/^impactOccurred/.test(sel), sel); const h = hooks["UIImpactFeedbackGenerator " + sel], o = native(sel, ...a); h ? h(g, (...b) => b.length ? native(sel, ...b)() : o(), ...a) : o(); },
            initWithStyle_: s => generator(s) }; return g; };
    const env = { Date: { now: () => 1e6 + t * 1000 }, cls: n => n === "UIDevice" ? { currentDevice: () => ({ isBatteryMonitoringEnabled: () => true, setBatteryMonitoringEnabled_: () => {}, batteryState: () => world.battery || 1 }) } : ({ alloc: () => generator(-1), call: () => false }), log: (...a) => logs.push(a.join(" ")), device: { model: "iPhone18,4", system: "27.0.1" }, pref: k => values[k],
        hook: (c, s, f) => gone.includes(s) ? false : (hooks[c + " " + s] = f, true), onPrefs: f => { change = f; }, onSwitch: f => { flip = f; }, after: (s, f) => timers.push([t + s, f]) };
    new Function(...Object.keys(env), pkg.script)(...Object.values(env));
    const wait = s => { const end = t + s; for (;;) { timers.sort((a, b) => a[0] - b[0]); if (!timers.length || timers[0][0] > end) break; const x = timers.shift(); t = x[0]; x[1](); } t = end; };
    const take = f => { felt.length = 0; f(); wait(0.5); return felt.map(x => x.slice(1)); };
    const w = { wait, take, felt, logs, values, generator, change: () => change(), flip: v => flip(v), hooks,
        teach: style => { const g = generator(style); take(() => g.call(S)); return i => take(() => i === undefined ? g.call(S) : g.call(I, i)); },
        hidden: (name, up, sel = PLAY) => take(() => { const self = { toString: () => `<${name}: 0x1>` }, go = () => hooks["UIFeedbackGenerator " + sel](self, () => felt.push([t, "apple", 1]), {}, 0, null, true, [0, 0]); up ? hooks["_UIClickFeedbackGenerator pressedUpAtLocation:"](self, go, [0, 0]) : go(); }),
        tick: () => take(() => hooks["UISelectionFeedbackGenerator selectionChanged"]({}, () => felt.push([t, "apple", 1]))) };
    return w;
}
const start = (...a) => { const w = world(...a); wait3(w); return w; }, wait3 = w => { w.wait(3); w.felt.length = 0; };
// the start plays light, medium, heavy: three different ones
let w = world(); w.wait(3); assert.deepEqual(w.felt.map(x => x.slice(1)), [[1, 0.55], [2, 0.85], [2, 1], [2, 1]]);
// every kind stays apart, for every position of the sliders
w = start(); assert.deepEqual([w.teach(0)(), w.teach(1)(), w.teach(2)(), w.teach(3)(), w.teach(4)(), w.tick()], [[[1, 0.55]], [[2, 0.85]], [[2, 1], [2, 1]], [[1, 0.55]], [[2, 0.85]], [[1, 0.35]]]);
for (let light = 10; light <= 80; light += 5) for (let medium = 10; medium <= 100; medium += 5) for (const tick of [5, 35, 60]) { w = start({ light, medium, tick, double: true }); const s = [w.tick(), w.teach(0)(), w.teach(1)()].map(x => x[0][1]); assert(s[0] < s[1] * 0.81 && s[1] < s[2] * 0.81, [light, medium, tick, s].join()); assert.equal(w.teach(2)().length, 2); }
// gentler requests stay gentler, nothing is above 1
w = start(); const heavy = w.teach(2); assert.deepEqual([heavy(0)[0], heavy(0.5)[0], heavy(9)[0]], [[2, 0.5], [2, 0.75], [2, 1]]);
w = start({ tick: 0, light: 0, medium: 0, heavy: 0 }); assert.deepEqual([w.tick(), w.teach(0)(), w.teach(1)(), w.teach(2)(), w.hidden("_UIClickFeedbackGenerator")], [[], [], [], [], []]); assert.deepEqual(start({ medium: 0 }).teach(0)(), [[1, 0.55]]); assert.equal(start({ double: false }).teach(2)().length, 1);
// off, unknown generators, missing methods
w = start(); w.flip(false); assert.deepEqual(w.teach(0)(), [[0, 1]]); assert.deepEqual(w.tick(), [["apple", 1]]); w.flip(true);
w = start({}, [], "odd"); assert.deepEqual(w.teach(0)(), [[2, 0.85]]); assert(w.logs.some(l => /please send this/.test(l)));
assert.match(start({}, ["impactOccurredAtLocation:"]).logs[0], /not on this iOS: .*AtLocation/);
// moving a slider plays one sample, of the last position
w = start({ double: false }); w.change(); w.wait(0.1); w.change(); w.wait(3); assert.equal(w.felt.length, 3);
// iOS's private generators
w = start(); assert.deepEqual(["_UIClickFeedbackGenerator", "_UIStatesFeedbackGenerator", "UISelectionFeedbackGenerator", "_UIEdgeFeedbackGenerator", "UINotificationFeedbackGenerator"].map(n => w.hidden(n)), [[[2, 1], [2, 1]], [[2, 0.85]], [[1, 0.35]], [[1, 0.55]], [["apple", 1]]]);
assert.deepEqual(w.hidden("_UIClickFeedbackGenerator", true), [[1, 0.55]]); assert.deepEqual(w.hidden("UIImpactFeedbackGenerator: 0x2; style = Light"), [[1, 0.55]]); assert.equal(w.logs.filter(l => l.includes("not on this iOS")).length, 0);
w.flip(false); assert.deepEqual(w.hidden("_UIClickFeedbackGenerator"), [["apple", 1]]);
w = start({}, [PLAY, "_playFeedback:atLocation:", "_playFeedback:withMinimumIntervalPassed:since:atLocation:"]); assert(w.logs.some(l => /^UIFeedbackGenerator:/.test(l)));
// Silent Mode
const mode = (w, type) => w.take(() => hooks_(w, "UINotificationFeedbackGenerator _privateNotificationOccurred:")({}, () => w.felt.push([0, "apple", 1]), type)), hooks_ = (w, k) => w.hooks[k];
w = start({ ringer: 90 }); assert.deepEqual([mode(w, 1004), mode(w, 1005), mode(w, 1002)], [[[2, 0.9], [2, 0.9], [2, 0.9]], [[2, 0.9]], [["apple", 1]]]);
assert.deepEqual(mode(start({ ringer: 0 }), 1004), []); w.flip(false); assert.deepEqual(mode(w, 1004), [["apple", 1]]); assert(!w.hooks["SBRingerControl _playSoundForRingerMuted:"]);
w = start({}, ["_privateNotificationOccurred:"]); assert.equal(w.take(() => w.hooks["SBRingerControl _playSoundForRingerMuted:"]({}, () => {}, true)).length, 3);
// the new taps
const call = (w, key, ...a) => { w.hooks[key]({}, () => {}, ...a); }, one = (w, key, ...a) => w.take(() => call(w, key, ...a));
const PAGE = "SBFolderController folderView:currentPageIndexDidChange:", UP = "SBVolumeControl increaseVolume", DOWN = "SBVolumeControl decreaseVolume", AC = "SBUIController ACPowerChanged", LOCK = "SBLockScreenManager lockUIFromSource:withOptions:completion:", HOLD = "SBSystemApertureContainerView setElementViewController:";
const LOCKBTN = "SBLockHardwareButtonActions performSinglePressAction";
w = start({ extra: 100 }); assert.deepEqual([one(w, PAGE, {}, 1), one(w, UP), one(w, DOWN), one(w, LOCKBTN)], [[[1, 0.85]], [[2, 0.55]], [[2, 0.55]], [[2, 1]]]);      // volume a firm tick, lock a strong tap on the button
assert.deepEqual(w.take(() => { call(w, LOCKBTN); call(w, LOCK); }), [[2, 1]]);      // button then auto-lock within the gap = one tap
assert.equal(w.take(() => { call(w, UP); call(w, UP); }).length, 1);      // no buzz
const ac = () => one(w, AC);      // startup read set the baseline (unplugged); a real change taps
world.battery = 2; assert.deepEqual([ac(), ac()], [[[2, 1], [2, 1]], []]); world.battery = 1; assert.deepEqual([ac(), ac()], [[[2, 1]], []]); world.battery = 1;
const act = id => { const p = { toString: () => "<Provider: 0x1>", call: () => true, elementIdentifier: () => id }; return { call: () => true, elementViewProvider: () => p }; };
const box = { vc: null, elementViewController: () => box.vc }, put = vc => w.take(() => { w.hooks[HOLD](box, () => { box.vc = vc; }, vc); w.wait(1); });
const song = act("NowPlaying"), lock = act("systemApertureElementIdentifierLock"); assert.deepEqual([put(song), put(song), put(act("Timer")), put(null), put(null), put(lock), put(null)], [[[1, 1]], [], [], [[1, 0.6]], [], [], []]);
w.values.island = false; assert.deepEqual([put(song), put(null)], [[], []]);
for (const key of ["pages", "volume", "charger", "lock"]) w.values[key] = false; world.battery = 2; assert.deepEqual([one(w, PAGE, {}, 1), one(w, UP), ac(), one(w, LOCKBTN)], [[], [], [], []]); world.battery = 1;
w = start({ extra: 0 }); world.battery = 2; assert.deepEqual([one(w, PAGE, {}, 1), ac()], [[], []]); world.battery = 1; w = start(); w.flip(false); world.battery = 2; assert.deepEqual([one(w, PAGE, {}, 1), one(w, DOWN), ac(), one(w, LOCK), put(song)], [[], [], [], [], []]); box.vc = null; world.battery = 1;
w = start({ double: false }); w.values.extra = 90; w.change(); assert.deepEqual(w.take(() => w.wait(2)), [[1, 0.9]]); w.change(); assert.equal(w.take(() => w.wait(3)).length, 3);      // its slider plays only the new tap
assert(!w.logs.some(l => /failed/.test(l)), w.logs.join("\n"));
console.log("haptic boost: all passed");
