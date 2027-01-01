// node jinsb/src/test-clock.js : runs the built Clock Pull against a small mock of SpringBoard
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, JSON.parse(fs.readFileSync(path.join(root, "repo.json"), "utf8")).packages.find(p => p.id === "trustcache.clockpull").file)));
function start(o = {}) {
    const logs = [], timers = [], hooks = {}, blocks = []; let flip, change, time = 1e6, open = 0, availOn = null;
    const obj = (name, m = {}) => { const all = { respondsToSelector: 1, ...m }; const run = (s, a) => { if (s === "respondsToSelector:") return a[0] in m; assert(s in m, `${name} ${s}`); return m[s](...a); };
        return new Proxy({}, { get: (t, k) => k === "raw" ? m : k === "call" ? (s, ...a) => run(s, a) : k === Symbol.toPrimitive || k === "toString" ? () => `<${name}: 0x1>` : typeof k !== "string" ? undefined : (...a) => run(k.replace(/_/g, (x, i) => i === 0 ? "_" : ":"), a) }); };
    const subs = [], window = obj("Window", { "addSubview:": v => subs.push(v) });
    const back = e => { const v = obj("Back", { "setUserInteractionEnabled:": x => assert.equal(x, false), "setFrame:": f => { assert(f.every(Number.isFinite)); (open ? blocks.at(-1).did : v.raw.first = []).push(f); }, "setCornerConfiguration:": () => {}, "setEffect:": x => { assert.equal(x, null); blocks.at(-1).did.push("melt"); }, removeFromSuperview: () => subs.splice(subs.indexOf(v), subs.includes(v) ? 1 : 0) }); return v; };
    const slider = obj("Slider", { clockMorphLabel: () => o.noLabel ? null : obj("Label"), "_updateClockMorphForProgress:velocity:forPresentationValue:": () => { slider.raw.drove = (slider.raw.drove || 0) + 1; }, "_updateStatusBarRevealForProgress:": () => {}, "_updatePositionViewForProgress:velocity:forPresentationValue:": () => [0, 0, 1, 1] }), manager = obj("Manager", { ...(o.noWindow ? {} : { coverSheetWindow: () => window }) });
    const classes = { UIGlassEffect: o.noGlass ? null : obj("c", { "effectWithStyle:": () => obj("Glass", { "setTintColor:": () => {} }) }), UIColor: obj("c", { "colorWithWhite:alpha:": () => obj("Color") }),
        UIView: obj("c", { "beginAnimations:context:": () => { assert.equal(open++, 0); blocks.push({ did: [] }); }, "setAnimationDuration:": x => { blocks.at(-1).time = x; }, "setAnimationDelay:": x => { blocks.at(-1).delay = x; }, commitAnimations: () => { open--; } }),
        UIVisualEffectView: obj("c", { alloc: () => obj("a", { "initWithEffect:": back }) }), UICornerConfiguration: obj("c", { "capsuleConfigurationWithMaximumRadius:": () => obj("Corner") }),
        SBCoverSheetPresentationManager: obj("c", { sharedInstance: () => manager, _shortMethodDescription: () => "in X:\n\t- (BOOL) _cornerPocketAvailable;" }), SBCoverSheetSlidingViewController: obj("c", { _shortMethodDescription: () => "in X:\n\t- (void) _createClockMorphIfNeeded;\n\t- (void) _updateClockMorphForProgress:velocity:forPresentationValue:;" }), SBCoverSheetPrimarySlidingViewController: obj("c") };
    const label = (text, r) => obj("Label", { text: () => text, bounds: () => [0, 0, r[2], r[3]], "convertRect:toView:": () => r });
    const env = { cls: n => { assert(n in classes, n); return classes[n]; }, views: () => o.noClock ? [label("5G", [300, 30, 20, 16])] : [label("15:25", [32, 29, 45, 19])], device: { model: "iPhone18,4", system: "27.0.1", width: 420, height: 912 }, Date: { now: () => time },
        pref: k => ({ ...Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default])), ...o.prefs })[k], log: (...a) => logs.push(a.join(" ")),
        hook: (c, s, f) => { if (o.noMorph && c === "SBCoverSheetSlidingViewController") return false; hooks[c + " " + s] = f; return !(o.noHook && s.startsWith("coverSheet")); },
        always: (c, s, v) => { assert.deepEqual([c, s, v], ["SBCoverSheetPresentationManager", "_cornerPocketAvailable", 1]); availOn = true; return turn => { availOn = !!turn; }; },
        after: (s, f) => timers.push(f), whenGone: () => {}, onSwitch: f => { flip = f; }, onPrefs: f => { change = f; } };
    new Function(...Object.keys(env), pkg.script)(...Object.values(env));
    return { logs, blocks, subs, hooks, avail: () => availOn, flip: v => flip(v), change: () => change(), wait: () => { while (timers.length) timers.shift()(); },
        morph: sel => (hooks["SBCoverSheetSlidingViewController " + sel] || (() => {}))(slider, () => {}, 0, 0, true),
        drove: () => slider.raw.drove || 0,
        pos: p => { const h = hooks["SBCoverSheetSlidingViewController _updatePositionViewForProgress:velocity:forPresentationValue:"]; return h(slider, () => [0, 0, 1, 1], p, 0, true); },
        pull: (gesture = true, ms = 1000) => { time += ms; const h = hooks["SBCoverSheetPresentationManager coverSheetSlidingViewController:prepareForPresentationTransitionForUserGesture:"]; let ran = 0; h(manager, () => ran++, slider, gesture); assert.equal(ran, 1); } };
}
// the real morph is on by default: the switch is flipped and the morph code is detected
let w = start(); assert.equal(w.avail(), true); assert.match(w.logs.join("\n"), /switched on, morph code is present/);
w.morph("_createClockMorphIfNeeded"); w.morph("_updateClockMorphForProgress:velocity:forPresentationValue:"); assert(w.logs.some(l => /iOS created it/.test(l)) && w.logs.some(l => /is animating it/.test(l)));
// turning the tweak off restores the switch; on again re-enables
w.flip(false); assert.equal(w.avail(), false); w.flip(true); assert.equal(w.avail(), true);
// the real pref off turns the switch off live
// fallback bubble only when its pref is on
w = start(); w.pull(); assert.equal(w.subs.length, 0);                                   // fallback off by default: no bubble
w = start({ prefs: { fallback: true } }); w.pull(); assert.equal(w.subs.length, 1); assert.deepEqual(w.blocks, [{ did: [[0, 0, 420, 912]], time: 0.5 }, { did: ["melt"], time: 0.25, delay: 0.25 }]);
w.pull(false); assert.equal(w.subs.length, 1);                                           // a non-gesture present makes no new bubble
w = start({ prefs: { fallback: true }, noWindow: true }); w.pull(); assert.equal(w.subs.length, 0); assert(!w.logs.some(l => /failed/.test(l)));
// a build without the morph code says so, and the switch still flips (harmless)
w = start({ noMorph: true }); assert.match(w.logs.join("\n"), /morph code NOT present/);
// self-driving the morph: the position hook returns its frame and drives the morph while a label exists
w = start(); assert.deepEqual(w.pos(0.4), [0, 0, 1, 1]); assert(w.drove() >= 1); assert(w.logs.some(l => /driving it, progress/.test(l)));
w = start({ noLabel: true }); w.pos(0.4); assert.equal(w.drove(), 0);                 // no label yet: nothing driven, no crash
w = start({ prefs: { drive: false } }); w.pos(0.4); assert.equal(w.drove(), 0);        // drive off: position passes through untouched
// names on request
w = start({ prefs: { names: true } }); w.wait(); assert(w.logs.some(l => /NAMES .*_cornerPocketAvailable/.test(l)));
console.log("clock pull: all passed");
