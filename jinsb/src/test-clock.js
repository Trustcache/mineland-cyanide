// node jinsb/src/test-clock.js : runs the built Clock Pull against a small mock of SpringBoard
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, JSON.parse(fs.readFileSync(path.join(root, "repo.json"), "utf8")).packages.find(p => p.id === "trustcache.clockpull").file)));
function start(o = {}) {
    const logs = [], timers = [], hooks = {}, blocks = [], anim = {}; let flip, time = 1e6, open = 0;
    const obj = (name, m = {}) => { const all = { respondsToSelector: 1, ...m }; const run = (s, a) => { if (s === "respondsToSelector:") return a[0] in m; assert(s in m, `${name} ${s}`); return m[s](...a); };
        return new Proxy({}, { get: (t, k) => k === "raw" ? m : k === "call" ? (s, ...a) => run(s, a) : k === Symbol.toPrimitive || k === "toString" ? () => `<${name}: 0x1>` : typeof k !== "string" ? undefined : (...a) => run(k.replace(/_/g, (x, i) => i === 0 ? "_" : ":"), a) }); };
    const subs = [], window = obj("Window", { "addSubview:": v => subs.push(v) });
    const back = e => { const v = obj("Back", { "setUserInteractionEnabled:": x => assert.equal(x, false), "setFrame:": f => { assert(f.every(Number.isFinite)); (open ? blocks.at(-1).did : v.raw.first = []).push(f); }, "setCornerConfiguration:": () => {}, "setEffect:": x => { assert.equal(x, null); blocks.at(-1).did.push("melt"); }, removeFromSuperview: () => subs.splice(subs.indexOf(v), subs.includes(v) ? 1 : 0) }); return v; };
    const slider = obj("Slider", { transitionSettings: () => obj("SBTransitionSettings") }), manager = obj("Manager", { ...(o.noWindow ? {} : { coverSheetWindow: () => window }), coverSheetSlidingViewController: () => slider, transitionSettings: () => obj("SBTransitionSettings") });
    const described = { _shortMethodDescription: () => "in X:\n\t- (void) _updateClockMorph;\n\t- (BOOL) other;\n" + "\t- (BOOL) _clockThing;\n".repeat(25) };
    const classes = { UIGlassEffect: o.noGlass ? null : obj("c", { "effectWithStyle:": () => obj("Glass", { "setTintColor:": () => {} }) }), UIColor: obj("c", { "colorWithWhite:alpha:": () => obj("Color") }),
        UIView: obj("c", { "beginAnimations:context:": () => { assert.equal(open++, 0); blocks.push({ did: [] }); }, "setAnimationDuration:": x => { blocks.at(-1).time = x; }, "setAnimationDelay:": x => { blocks.at(-1).delay = x; }, commitAnimations: () => { open--; } }),
        UIVisualEffectView: obj("c", { alloc: () => obj("a", { "initWithEffect:": back }) }), UICornerConfiguration: obj("c", { "capsuleConfigurationWithMaximumRadius:": () => obj("Corner") }),
        SBCoverSheetPresentationManager: obj("c", { sharedInstance: () => manager, ...described }), SBCoverSheetSlidingViewController: obj("c", described), SBCoverSheetPrimarySlidingViewController: obj("c"), SBTransitionSettings: obj("c", described) };
    const label = (text, r) => obj("Label", { text: () => text, bounds: () => [0, 0, r[2], r[3]], "convertRect:toView:": () => r });
    const env = { cls: n => { assert(n in classes, n); return classes[n]; }, views: () => o.noClock ? [label("5G", [300, 30, 20, 16])] : [label("5G", [300, 30, 20, 16]), label("15:25", [32, 29, 45, 19])], device: { model: "iPhone18,4", system: "27.0.1", width: 420, height: 912 }, Date: { now: () => time },
        pref: k => ({ ...Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default])), ...o.prefs })[k], log: (...a) => logs.push(a.join(" ")), hook: (c, s, f) => { hooks[s] = f; return !o.noHook; }, after: (s, f) => timers.push(f), whenGone: () => {}, onSwitch: f => { flip = f; } };
    new Function(...Object.keys(env), pkg.script)(...Object.values(env));
    return { logs, blocks, subs, flip: v => flip(v), wait: () => { while (timers.length) timers.shift()(); }, pull: (gesture = true, ms = 1000) => { time += ms; let ran = 0; Object.values(hooks)[0](manager, () => ran++, slider, gesture); assert.equal(ran, 1); } };
}
let w = start(); assert.match(w.logs[0], /following, glass, clock at 32 29 45 19/); w.wait(); assert(w.logs.some(l => /_updateClockMorph/.test(l)) && !w.logs.some(l => /other/.test(l)) && !w.logs.some(l => /failed/.test(l)), w.logs.join("\n"));
w.pull(); assert.equal(w.subs.length, 1); assert.deepEqual(w.blocks, [{ did: [[0, 0, 420, 912]], time: 0.5 }, { did: ["melt"], time: 0.25, delay: 0.25 }]); w.pull(true, 50); assert.equal(w.blocks.length, 2); w.pull(); assert.equal(w.subs.length, 1); w.wait(); assert.equal(w.subs.length, 0);
w.pull(false); assert.equal(w.subs.length, 0); w.flip(false); w.pull(); assert.equal(w.subs.length, 0); w.flip(true); w.pull(); w.flip(false); assert.equal(w.subs.length, 0);
w = start({ noClock: true, prefs: { names: false } }); w.wait(); assert(w.logs.some(l => /usual place/.test(l)) && !w.logs.some(l => /NAMES/.test(l))); w.pull(); assert.equal(w.subs.length, 1);
for (const o of [{ noGlass: true }, { noWindow: true }]) { w = start(o); w.pull(); assert.equal(w.subs.length, 0); assert(!w.logs.some(l => /failed/.test(l))); } assert.match(start({ noHook: true }).logs[0], /NOT following/);
console.log("clock pull: all passed");
