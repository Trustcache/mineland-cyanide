// node jinsb/src/test-clock.js : runs the built Clock Pull against a small mock of SpringBoard
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, JSON.parse(fs.readFileSync(path.join(root, "repo.json"), "utf8")).packages.find(p => p.id === "trustcache.clockpull").file)));
function start(o = {}) {
    const logs = [], timers = [], hooks = {}, blocks = []; let flip, time = 1e6, open = 0;
    const obj = (name, m = {}) => { const all = { respondsToSelector: 1, ...m }; const run = (s, a) => { if (s === "respondsToSelector:") return a[0] in m; assert(s in m, `${name} ${s}`); return m[s](...a); };
        return new Proxy({}, { get: (t, k) => k === "raw" ? m : k === "call" ? (s, ...a) => run(s, a) : k === Symbol.toPrimitive || k === "toString" ? () => `<${name}: 0x1>` : typeof k !== "string" ? undefined : (...a) => run(k.replace(/_/g, (x, i) => i === 0 ? "_" : ":"), a) }); };
    const host = obj("Window", { "addSubview:": v => { host.raw.subs = (host.raw.subs || []); host.raw.subs.push(v); }, "setClipsToBounds:": x => { host.raw.clips = x; } });
    const panel = e => { const v = obj("Panel", { "setUserInteractionEnabled:": x => assert.equal(x, false), "setFrame:": f => { assert(f.length === 4 && f.every(Number.isFinite)); (open ? blocks.at(-1).did : (v.raw.frames = v.raw.frames || [])).push(["frame", f]); }, "setCornerConfiguration:": () => {}, "setAlpha:": a => { (open ? blocks.at(-1).did : (v.raw.frames = v.raw.frames || [])).push(["alpha", a]); }, removeFromSuperview: () => { host.raw.subs = (host.raw.subs || []).filter(x => x !== v); } }); return v; };
    const label = (text, r) => obj("Label", { text: () => text, bounds: () => [0, 0, r[2], r[3]], "convertRect:toView:": () => r });
    const manager = obj("Manager");
    const classes = { UIGlassEffect: o.noGlass ? null : obj("c", { "effectWithStyle:": () => obj("Glass", { "setTintColor:": () => {} }) }), UIColor: obj("c", { "colorWithWhite:alpha:": () => obj("Color") }),
        UIView: obj("c", { "beginAnimations:context:": () => { assert.equal(open++, 0); blocks.push({ did: [] }); }, "setAnimationDuration:": x => { blocks.at(-1).time = x; }, "setAnimationDelay:": x => { blocks.at(-1).delay = x; }, commitAnimations: () => { open--; } }),
        UIVisualEffectView: obj("c", { alloc: () => obj("a", { "initWithEffect:": panel }) }), UICornerConfiguration: obj("c", { "capsuleConfigurationWithMaximumRadius:": () => obj("Corner") }),
        SBCoverSheetPresentationManager: obj("c") };
    const env = { cls: n => { assert(n in classes, n); return classes[n]; },
        views: n => n === "STUIStatusBarStringView" ? (o.noClock ? [label("5G", [300, 30, 20, 16])] : [label("5G", [300, 30, 20, 16]), label("15:25", [32, 29, 45, 19])]) : (n === "SBStatusBarWindow" ? (o.noWindow ? [] : [host]) : []),
        device: { model: "iPhone18,4", system: "27.0.1", width: 420, height: 912 }, Date: { now: () => time },
        pref: k => ({ ...Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default])), ...o.prefs })[k], log: (...a) => logs.push(a.join(" ")),
        hook: (c, s, f) => { hooks[c + " " + s] = f; return !o.noHook; }, after: (s, f) => timers.push(f), whenGone: () => {}, onSwitch: f => { flip = f; } };
    new Function(...Object.keys(env), pkg.script)(...Object.values(env));
    return { logs, blocks, host, flip: v => flip(v), wait: () => { while (timers.length) timers.shift()(); },
        pull: (gesture = true, ms = 1000) => { time += ms; const h = hooks["SBCoverSheetPresentationManager coverSheetSlidingViewController:prepareForPresentationTransitionForUserGesture:"]; let ran = 0; h(manager, () => ran++, obj("Slider"), gesture); assert.equal(ran, 1); } };
}
// opening Notification Center grows a panel, above NC, that fades out
let w = start(); assert.match(w.logs.join("\n"), /following, glass, status-bar window found/);
w.pull(); assert.equal((w.host.raw.subs||[]).length, 1); assert.equal(w.host.raw.clips, false);
assert.equal(w.blocks.length, 2); assert.deepEqual(w.blocks[0].did[0], ["frame", [12, 21, 396, 502]]); assert(w.blocks[0].did.some(d => d[0] === "alpha" && d[1] === 1)); assert.deepEqual(w.blocks[1].did, [["alpha", 0]]);
w.wait(); assert.equal((w.host.raw.subs||[]).length, 0);                                      // removed after
w = start(); w.pull(false); assert.equal((w.host.raw.subs||[]).length, 0);                    // a non-gesture present shows nothing
w = start(); w.pull(true, 1000); const n = w.blocks.length; w.pull(true, 50); assert.equal(w.blocks.length, n);   // within 200 ms: no second panel
// size controls how far it grows
w = start({ prefs: { size: 100 } }); w.pull(); assert.deepEqual(w.blocks[0].did[0], ["frame", [12, 21, 396, 912]]);
// switched off: nothing; no window / no glass: safe, logged
w = start(); w.flip(false); w.pull(); assert.equal((w.host.raw.subs||[]).length, 0);
w = start({ noWindow: true }); w.pull(); assert(w.logs.some(l => /no status-bar window/.test(l)));
w = start({ noGlass: true }); w.pull(); assert.match(w.logs.join("\n"), /no glass/);
w = start({ noClock: true }); w.pull(); assert.equal((w.host.raw.subs||[]).length, 1); w.wait(); assert(w.logs.some(l => /usual place/.test(l)));   // falls back to a guess
w = start({ noHook: true }); assert.match(w.logs.join("\n"), /NOT following/);
assert(!start().logs.some(l => /failed/.test(l)));
console.log("clock pull: all passed");
