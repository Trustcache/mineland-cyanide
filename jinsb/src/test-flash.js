// node jinsb/src/test-flash.js : runs the built Flash Brightness against a small mock
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, JSON.parse(fs.readFileSync(path.join(root, "repo.json"), "utf8")).packages.find(p => p.id === "trustcache.flashbright").file)));
function start(o = {}) {
    const logs = [], world = { level: null, off: 0 }, timers = []; let flip, prefsCb = () => {};
    const drain = () => { let n = 0; while (timers.length && n++ < 100) timers.shift()(); };
    const obj = (name, m = {}) => new Proxy({}, { get: (t, k) => k === "raw" ? m : k === "call" ? (s, ...a) => { if (s === "respondsToSelector:") return a[0] in m; assert(s in m, `${name} ${s}`); return m[s](...a); } : typeof k !== "string" ? undefined : (...a) => { const s = k.replace(/_/g, (x, i) => i === 0 ? "_" : ":"); if (s === "respondsToSelector:") return a[0] in m; assert(s in m, `${name} ${s}`); return m[s](...a); } });
    const B = o.beam || [0.2, 1.5];            // [min, max] the device reports; o.noBeam = no beam control at all
    world.beam = o.noBeam ? 0 : B[0];
    const torch = obj("Torch", { init: () => torch, flashlightLevel: () => world.level ?? 0,
        "setFlashlightLevel:withError:": (l, e) => { if (l === 0) world.off++; world.level = l; return true; },
        turnPowerOff: () => { world.off++; world.level = 0; },
        beamWidth: () => world.beam,
        "setBeamWidth:": w => { if (!o.noBeam && w >= B[0] && w <= B[1]) world.beam = w; } });
    const classes = { AVFlashlight: o.noFlash ? null : obj("c", { hasFlashlight: () => !o.noHW, alloc: () => torch }) };
    const env = { cls: n => n in classes ? classes[n] : null, log: (...a) => logs.push(a.join(" ")),
        pref: k => ({ ...Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default])), ...o.prefs })[k],
        onSwitch: f => { flip = f; }, onPrefs: f => { prefsCb = f; }, after: (t, f) => timers.push(f), device: { model: "iPhone18,4", system: "27.0.1" } };
    new Function(...Object.keys(env), pkg.script)(...Object.values(env));
    drain();        // the tweak defers its torch work off the inject path; run those timers so load behavior settles
    return { logs, world, flip: v => { flip(v); drain(); }, change: p => { Object.assign(o.prefs = o.prefs || {}, p); prefsCb(); drain(); } };
}

// keep on, full brightness by default -> torch at 1.0
let w = start();
assert.equal(w.world.level, 1);

// a decimal brightness maps to level/100
w = start({ prefs: { level: 37.5 } });
assert.equal(w.world.level, 0.375);

// keep off -> flashlight turned off at load
w = start({ prefs: { keep: false } });
assert.equal(w.world.off, 1); assert.equal(w.world.level, 0);

// changing the slider live updates the brightness
w = start({ prefs: { level: 20 } }); assert.equal(w.world.level, 0.2);
w.change({ level: 80 }); assert.equal(w.world.level, 0.8);

// turning keep off live -> off
w = start(); assert.equal(w.world.level, 1); w.change({ keep: false }); assert.equal(w.world.level, 0);

// disabling the tweak turns the torch off; re-enabling restores brightness
w = start({ prefs: { level: 60 } }); assert.equal(w.world.level, 0.6);
w.flip(false); assert.equal(w.world.level, 0);
w.flip(true); assert.equal(w.world.level, 0.6);

// clamps out-of-range
w = start({ prefs: { level: 250 } }); assert.equal(w.world.level, 1);
w = start({ prefs: { level: 0 } }); assert.equal(w.world.level, 0.001);      // clamps up to the 0.1% floor
w = start({ prefs: { level: 0.1 } }); assert.equal(w.world.level, 0.001);    // dimmest possible glow

// no flashlight hardware -> no crash, nothing set
w = start({ noHW: true }); assert.equal(w.world.level, null); assert(w.logs.some(l => /no flashlight/.test(l)));

// beam focus: supported device, width 0% -> minimum (most focused)
w = start({ prefs: { focus: true, width: 0 } }); assert.equal(w.world.level, 1); assert(Math.abs(w.world.beam - 0.2) < 1e-2);
// width 100% -> maximum (widest)
w = start({ prefs: { focus: true, width: 100 } }); assert(Math.abs(w.world.beam - 1.5) < 1e-2);
// width 50% -> halfway across the discovered range
w = start({ prefs: { focus: true, width: 50 } }); assert(Math.abs(w.world.beam - 0.85) < 1e-2);
// a different device range still maps correctly
w = start({ beam: [1, 3], prefs: { focus: true, width: 50 } }); assert(Math.abs(w.world.beam - 2) < 2e-2);
// focus off -> beam left untouched at its minimum
w = start({ prefs: { focus: false } }); assert.equal(w.world.beam, 0.2);
// device without beam control -> logged as unsupported, no crash
w = start({ noBeam: true, prefs: { focus: true, width: 50 } }); assert(w.logs.some(l => /not exposed/.test(l))); assert.equal(w.world.beam, 0);

console.log("flash brightness: all passed");
