// Runs triggr.js against a small strict fake of the lock button.   node test/triggr.js
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const code = fs.readFileSync(path.join(__dirname, "..", "triggr.js"), "utf8");
function world() {
    let n = 0x100000000; const objs = new Map(), sels = new Map();
    const add = x => { x.p = "0x" + (n += 64).toString(16); objs.set(x.p, x); return x; };
    const sel = s => { if (!sels.has(s)) sels.set(s, "0x" + (n += 64).toString(16)); return sels.get(s); };
    const name = p => [...sels].find(e => e[1] === p)[0];
    const rec = (...t) => add({ targets: t, on: true, fails: [], m: {
        "removeTarget:action:": (x, t, s) => { x.targets = x.targets.filter(e => !((Number(t) === 0 || e[0].p === t) && e[1] === name(s))); },
        "addTarget:action:": (x, t, s) => { t = objs.get(t); s = name(s); assert(s in t.m); assert(!x.targets.some(e => e[0] === t && e[1] === s)); x.targets.push([t, s]); },
        "setEnabled:": (x, v) => { x.on = !!v; }, "requireGestureRecognizerToFail:": (x, r) => { x.fails.push(objs.get(r)); } } });
    const nop = () => {};
    const button = add({ m: { "doublePress:": nop, "triplePress:": nop, "screenshotRecognizerDidRecognize:": nop } });
    const combo = add({ m: { "screenshotGesture:": nop } });
    const two = rec([button, "doublePress:"]), three = rec([button, "triplePress:"]), shot = rec([combo, "screenshotGesture:"], [button, "screenshotRecognizerDidRecognize:"]); three.on = false;
    Object.assign(button.m, { doublePressGestureRecognizer: () => two, triplePressGestureRecognizer: () => three, screenshotGestureRecognizer: () => shot, _reconfigureButtonGestureRecognizers: () => { three.on = false; two.fails = []; } });
    const cc = add({ m: { "presentAnimated:": nop } }), reach = add({ m: { toggleReachability: nop } }), work = add({ m: { presentPowerDownTransientOverlay: nop } });
    const scene = add({ m: { controlCenterController: () => cc, reachabilityController: () => reach } });
    const app = add({ m: { lockHardwareButton: () => button, combinationHardwareButton: () => combo, activeDisplayWindowScene: () => null, embeddedDisplayWindowScene: () => scene, _toggleSearch: nop, takeScreenshot: nop, _simulateLockButtonPress: nop } });
    const classes = { UIApplication: add({ m: { sharedApplication: () => app } }), SBMainWorkspace: add({ m: { sharedInstance: () => work } }) };
    const run = (o = {}) => { const logs = [];
        vm.runInNewContext(code, { log: m => logs.push(m), r_class: c => classes[c] ? classes[c].p : "0x0", r_sel: sel, r_responds: (p, s) => s in objs.get(p).m ? 1 : 0,
            r_msg2_main: (p, s, a, b) => { const x = objs.get(p); if (!(s in x.m)) throw new Error("crash: " + s); const r = x.m[s](x, a, b); return r ? r.p : "0x0"; },
            isEnabled: true, lockTriple: "Spotlight", lockVolumeUp: "None", lockDouble: "None", ...o });
        const f = r => r.targets.map(t => t[1]).sort().join();
        return { log: logs.join("\n"), two: f(two), three: f(three), shot: f(shot), on: three.on, waits: two.fails.length }; };
    return { run };
}
const w = world(), apple = { two: "doublePress:", three: "triplePress:", shot: "screenshotGesture:,screenshotRecognizerDidRecognize:", on: false, waits: 0 };
const is = (r, x) => { const { log, ...rest } = r; assert.match(log, /done/); assert.deepEqual(rest, { ...apple, ...x }); return log; };
for (let i = 0; i < 2; i++) is(w.run(), { three: "_toggleSearch", on: true, waits: 1 });
is(w.run({ lockTriple: " control  CENTER ", lockVolumeUp: "Power off", lockDouble: "reachability" }), { two: "toggleReachability", three: "presentAnimated:", shot: "presentPowerDownTransientOverlay,screenshotRecognizerDidRecognize:", on: true, waits: 1 });
assert.match(is(w.run({ lockTriple: "constructor" }), {}), /not an action/);
is(w.run({ lockDouble: "Lock" }), { two: "_simulateLockButtonPress", three: "_toggleSearch", on: true, waits: 1 });
is(w.run({ isEnabled: false }), {});
console.log("triggr: all passed");
