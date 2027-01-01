// node jinsb/src/test-airpods.js : runs the built AirPods Button against a small mock
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, JSON.parse(fs.readFileSync(path.join(root, "repo.json"), "utf8")).packages.find(p => p.id === "trustcache.airpodsbutton").file)));
const NC = "AVOutputDeviceBluetoothListeningModeActiveNoiseCancellation", CLEAR = "AVOutputDeviceBluetoothListeningModeAudioTransparency", OFF = "AVOutputDeviceBluetoothListeningModeOff";
function start(o = {}) {
    const logs = [], hooks = {}; let flip;
    const obj = (name, m = {}) => new Proxy({}, { get: (t, k) => k === "raw" ? m : k === "call" ? (s, ...a) => { if (s === "respondsToSelector:") return a[0] in m; assert(s in m, `${name} ${s}`); return m[s](...a); } : k === Symbol.toPrimitive || k === "toString" ? () => `<${name}>` : typeof k !== "string" ? undefined : (...a) => { const s = k.replace(/_/g, (x, i) => i === 0 ? "_" : ":"); if (s === "respondsToSelector:") return a[0] in m; assert(s in m, `${name} ${s}`); return m[s](...a); } });
    const arr = list => obj("Array", { count: () => list.length, "objectAtIndex:": i => list[i] });
    const modes = o.modes === undefined ? [NC, CLEAR, OFF] : o.modes;
    const device = obj("Device", { availableBluetoothListeningModes: () => arr(modes), currentBluetoothListeningMode: () => o.current || NC, "setCurrentBluetoothListeningMode:error:": (m, e) => { device.raw.set = m; return true; } });
    const context = obj("Context", { outputDevice: () => o.noDevice ? null : device, outputDevices: () => arr(o.noDevice ? [] : [device]) });
    const Context = obj("AVOutputContext", { sharedSystemAudioContext: () => o.noCtxInstance ? null : context, sharedAudioPresentationOutputContext: () => context });
    const classes = { AVOutputContext: o.noCtx ? null : Context };
    const env = { cls: n => n in classes ? classes[n] : null, log: (...a) => logs.push(a.join(" ")),
        pref: k => ({ ...Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default])), ...o.prefs })[k],
        hook: (c, s, f) => { hooks[c + " " + s] = f; return !o.noHook; }, onSwitch: f => { flip = f; }, device: { model: "iPhone18,4", system: "27.0.1" } };
    new Function(...Object.keys(env), pkg.script)(...Object.values(env));
    const press = (event = 2) => { let ran = 0; hooks["SBActionHardwareButton _performActionForEvent:interactionTime:"]({}, () => ran++, event, 0); return { ran, set: device.raw.set }; };
    device.raw.set = null;
    return { logs, press, flip: v => flip(v), set: () => device.raw.set };
}
// connected: one press toggles NC <-> Transparency and swallows the normal action
let w = start({ current: NC }); let r = w.press(); assert.equal(r.set, CLEAR); assert.equal(r.ran, 0);
w = start({ current: CLEAR }); assert.equal(w.press().set, NC);
w = start({ current: OFF }); assert.equal(w.press().set, NC);                      // from Off, go to NC
// three-way cycle when Off included
w = start({ current: NC, prefs: { off: true } }); assert.equal(w.press().set, CLEAR);
w = start({ current: CLEAR, prefs: { off: true } }); assert.equal(w.press().set, OFF);
w = start({ current: OFF, prefs: { off: true } }); assert.equal(w.press().set, NC);
// not connected: the press runs its normal action, nothing switched
w = start({ noDevice: true }); r = w.press(); assert.equal(r.ran, 1); assert.equal(r.set, null);
w = start({ modes: [] }); assert.equal(w.press().ran, 1);
// only the single-press event (2) acts; a hold (other event) passes through
w = start({ current: NC }); r = w.press(5); assert.equal(r.ran, 1); assert.equal(r.set, null);
// switch off, or the pref off: normal action
w = start({ current: NC, prefs: { anc: false } }); assert.equal(w.press().ran, 1);
w = start({ current: NC }); w.flip(false); assert.equal(w.press().ran, 1); assert.equal(w.set(), null);
// no AVOutputContext at all: logs once, press passes through
w = start({ noCtx: true }); r = w.press(); assert.equal(r.ran, 1); assert(w.logs.some(l => /not available/.test(l)));
// AirPods present but no NC/Transparency modes: still our press (swallowed), logged
w = start({ modes: ["xyz"], current: "xyz" }); r = w.press(); assert.equal(r.ran, 0); assert(w.logs.some(l => /no Noise Cancellation/.test(l)));
assert(!w.logs.some(l => /failed/.test(l)));
assert.match(start().logs.join("\n"), /watching the Action Button/);
assert.match(start({ noHook: true }).logs.join("\n"), /could NOT watch/);
console.log("airpods button: all passed");
