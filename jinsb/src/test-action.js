// node jinsb/src/test-action.js : runs the built Action Button against a small mock
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, JSON.parse(fs.readFileSync(path.join(root, "repo.json"), "utf8")).packages.find(p => p.id === "trustcache.actionbutton").file)));
const NC = "ListeningModeActiveNoiseCancellation", CLEAR = "ListeningModeAudioTransparency";
function start(o = {}) {
    const logs = [], timers = [], hooks = {}, world = { shots: 0, torch: 0, app: null, url: null, anc: null, muted: false }; let flip;
    const obj = (name, m = {}) => new Proxy({}, { get: (t, k) => k === "raw" ? m : k === "call" ? (s, ...a) => { if (s === "respondsToSelector:") return a[0] in m; assert(s in m, `${name} ${s}`); return m[s](...a); } : k === Symbol.toPrimitive || k === "toString" ? () => `<${name}>` : typeof k !== "string" ? undefined : (...a) => { const s = k.replace(/_/g, (x, i) => i === 0 ? "_" : ":"); if (s === "respondsToSelector:") return a[0] in m; assert(s in m, `${name} ${s}`); return m[s](...a); } });
    const arr = list => obj("Array", { count: () => list.length, "objectAtIndex:": i => list[i] });
    const ds = obj("Data", { init: () => ds }), mgr = obj("Mgr", { "initWithDataSource:": () => mgr, saveScreenshots: () => { world.shots++; } });
    const torch = obj("Torch", { init: () => torch, flashlightLevel: () => world.torch, "setFlashlightLevel:withError:": (l, e) => { world.torch = l; return true; } });
    const ws = obj("WS", { "openApplicationWithBundleID:": id => { world.app = id; return true; }, "openURL:withOptions:error:": (u, op, e) => { world.url = String(u); return true; } });
    const device = o.noPods ? null : obj("Device", { availableBluetoothListeningModes: () => arr(o.modes || [NC, CLEAR]), currentBluetoothListeningMode: () => o.current || NC, "setCurrentBluetoothListeningMode:error:": (m, e) => { world.anc = m; return true; } });
    const context = obj("Ctx", { outputDevice: () => device, outputDevices: () => arr(device ? [device] : []) });
    const classes = {
        SBScreenshotManagerDataSource: obj("c", { alloc: () => ds }), SBScreenshotManager: obj("c", { alloc: () => mgr }),
        AVFlashlight: o.noFlash ? null : obj("c", { hasFlashlight: () => true, alloc: () => torch }),
        LSApplicationWorkspace: obj("c", { defaultWorkspace: () => ws }),
        NSURL: obj("c", { "URLWithString:": s => s }), NSNumber: obj("c", { "numberWithBool:": b => b }),
        AVOutputContext: o.noCtx ? null : obj("c", { sharedSystemAudioContext: () => context, sharedAudioPresentationOutputContext: () => context }),
        SBAVSystemControllerCache: obj("c", { sharedInstance: () => obj("Cache", { isRingerMuted: () => !!world.muted }) }),
        AVSystemController: obj("c", { sharedAVSystemController: () => obj("AV", { "setSilentMode:untilTime:reason:clientType:": (m) => { world.muted = !!m; return true; } }) }) };
    const env = { cls: n => n in classes ? classes[n] : null, log: (...a) => logs.push(a.join(" ")),
        pref: k => ({ ...Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default])), ...o.prefs })[k],
        hook: (c, s, f) => { hooks[c + " " + s] = f; return !o.noHook; }, after: (s, f) => timers.push(f), onSwitch: f => { flip = f; }, device: { model: "iPhone18,4", system: "27.0.1" } };
    new Function(...Object.keys(env), pkg.script)(...Object.values(env));
    const self = obj("Button", {});
    // a tap returns 0 (the original is skipped, so iOS's own action stays suppressed); off or a hold's release returns 1.
    const up = () => { let ran = 0; hooks["SBActionHardwareButton performActionsForButtonUp:"](self, () => ran++, null); return ran; };
    const longPress = () => { let ran = 0; hooks["SBActionHardwareButton performActionsForButtonLongPress:"](self, () => ran++, null); return ran; };
    return { logs, world, flip: v => flip(v), wait: () => { while (timers.length) timers.shift()(); },
        single: up, press: up, hold: () => { longPress(); return up(); },
        shouldStart: id => hooks["SBHardwareButtonCoordinator buttonShouldStart:"](self, () => 1, id) };
}
// one press, AirPods connected -> switch ANC, iOS action skipped
let w = start({ current: NC }); assert.equal(w.single(), 1); w.wait(); assert.equal(w.world.anc, CLEAR); assert.equal(w.world.shots, 0);
assert.equal(w.shouldStart("Action"), 0); assert.equal(w.shouldStart("Volume"), 1); w.flip(false); assert.equal(w.shouldStart("Action"), 1); w.flip(true);   // iOS's own action is inhibited only for the Action button while on
w = start({ current: CLEAR }); w.single(); w.wait(); assert.equal(w.world.anc, NC);
// one press, no AirPods -> the one-press action (Screenshot by default)
w = start({ noPods: true }); w.single(); w.wait(); assert.equal(w.world.shots, 1); assert.equal(w.world.anc, null);
// two presses -> the two-press action (Flashlight by default), and no single fired
w = start({ noPods: true }); w.press(); w.press(); w.wait(); assert.equal(w.world.torch, 1); assert.equal(w.world.shots, 0);
w.press(); w.press(); w.wait(); assert.equal(w.world.torch, 0);      // flashlight toggles back
// hold (event != 2) -> iOS default (orig), nothing of ours
w = start({ noPods: true }); assert.equal(w.hold(), 1); w.wait(); assert.equal(w.world.shots, 0);
// actions: App and Shortcut
w = start({ noPods: true, prefs: { single: "App", singleValue: "com.google.ios.youtube" } }); w.single(); w.wait(); assert.equal(w.world.app, "com.google.ios.youtube");
w = start({ noPods: true, prefs: { single: "Shortcut", singleValue: "My Shortcut" } }); w.single(); w.wait(); assert.equal(w.world.url, "shortcuts://run-shortcut?name=My%20Shortcut");
w = start({ noPods: true, prefs: { single: "Nothing" } }); w.single(); w.wait(); assert.deepEqual([w.world.shots, w.world.torch, w.world.app, w.world.url], [0, 0, null, null]);
// AirPods off in settings -> even connected, one press does the set action
w = start({ current: NC, prefs: { airpods: false } }); w.single(); w.wait(); assert.equal(w.world.shots, 1); assert.equal(w.world.anc, null);
// three-way cycle with Off
w = start({ current: CLEAR, modes: [NC, CLEAR, "ListeningModeOff"], prefs: { off: true } }); w.single(); w.wait(); assert.equal(w.world.anc, "ListeningModeOff");
// switched off -> iOS default
w = start({ noPods: true }); w.flip(false); assert.equal(w.press(), 1); w.wait(); assert.equal(w.world.shots, 0);
// Silent action toggles the native ringer state both ways
w = start({ noPods: true, prefs: { single: "Silent" } }); w.single(); w.wait(); assert.equal(w.world.muted, true); assert(w.logs.some(l => /silent: toggled on/.test(l)));
w = start({ noPods: true, prefs: { single: "Silent" } }); w.world.muted = true; w.single(); w.wait(); assert.equal(w.world.muted, false);
// missing frameworks are safe
w = start({ noPods: true, noFlash: true, prefs: { single: "Flashlight" } }); w.single(); w.wait(); assert(w.logs.some(l => /no flashlight/.test(l)));
assert(!w.logs.some(l => /failed/.test(l)));
assert.match(start().logs.join("\n"), /watching the Action Button/);
assert.match(start({ noHook: true }).logs.join("\n"), /could NOT watch/);
console.log("action button: all passed");
