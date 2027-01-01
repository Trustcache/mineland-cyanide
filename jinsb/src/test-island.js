// node jinsb/src/test-island.js : Liquid Island against a strict mock of the island's views
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), root = path.join(__dirname, "..");
const entry = JSON.parse(fs.readFileSync(path.join(root, "repo.json"), "utf8")).packages.find(p => p.id === "trustcache.liquidisland");
const pkg = JSON.parse(fs.readFileSync(path.join(root, entry.file), "utf8")); assert(pkg.script.includes(`VERSION = "${pkg.version}"`));
function world({ shaped = false, noGlass = false, prefs = {} } = {}) {
    const values = { ...Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default])), ...prefs }, hooks = {}, logs = [], timers = [], gone = []; let change, flip, block = 0, sends = 0;
    const strict = o => new Proxy(o, { get: (t, k) => { if (k === "call") return (s, ...a) => s === "respondsToSelector:" ? true : o[s.replace(/:/g, "_")](...a); if (typeof k === "string" && !(k in t) && k !== "then") throw new Error("no " + k); if (typeof t[k] === "function") sends++; return t[k]; } });
    const view = extra => { const v = { subs: [], tag_: 0, hidden: false, up: null, isHidden: () => v.hidden, setHidden_: x => { v.hidden = !!x; }, setTag_: t => { v.tag_ = t; }, bounds: () => [0, 0, 197, 37], setFrame_: f => { assert.equal(f.length, 4); v.frame = f; }, setAutoresizingMask_: m => assert.equal(m, 18), setUserInteractionEnabled_: x => assert.equal(x, false), setOverrideUserInterfaceStyle_: x => assert.equal(x, 2), window: () => null, respondsToSelector_: () => true,
        insertSubview_atIndex_: (s, i) => { assert.equal(s.raw.up, null); s.raw.up = v; v.subs.splice(i, 0, s); }, removeFromSuperview: () => { v.up.subs = v.up.subs.filter(s => s.raw !== v); v.up = null; }, filters_: null, layer: () => strict({ filters: () => v.filters_, setFilters_: f => { v.filters_ = f; } }), ...extra }; v.raw = v; return strict(v); };
    const container = () => { const p = { contentClippingView: view(), subBackgroundGroupingView: view(), backgroundGroupingView: view(), rotatingContentView: view() }; if (shaped) p.rotatingContentView.raw.filters_ = [strict({ name: () => "colorMatrix" })];
        const c = view({ vc: null, elementViewController: () => c.raw.vc, valueForKey_: k => { assert(k in p, k); return p[k]; }, viewWithTag_: t => c.raw.subs.find(s => s.raw.tag_ === t) || null }); c.raw.p = p; return c; };
    const islands = [container()];
    const classes = { UIGlassEffect: noGlass ? null : strict({ effectWithStyle_: s => { const g = { style: s, dark: 0, setTintColor_: c => { g.dark = c.a; } }; return strict(g); } }), UIColor: strict({ colorWithWhite_alpha_: (w, a) => ({ w, a }) }),
        UIView: strict({ beginAnimations_context_: () => { assert.equal(block++, 0); }, setAnimationDuration_: () => assert.equal(block, 1), commitAnimations: () => { assert.equal(--block, 0); } }),
        UICornerConfiguration: strict({ capsuleConfigurationWithMaximumRadius_: r => { assert.equal(r, 62 + values.size); return {}; } }), SBSystemApertureContainerView: strict({ _defaultCornerRadiusForBounds_inWindow_: () => 62 }),
        UIVisualEffectView: strict({ alloc: () => strict({ initWithEffect_: e => { const g = view({ fx: e, effect: () => g.raw.fx, setEffect_: x => { g.raw.fx = x; }, setCornerConfiguration_: () => {} }); return g; } }) }),
        NSValue: strict({ valueWithCAColorMatrix_: m => { assert.equal(m.length, 20); return m; } }), CAFilter: strict({ filterWithType_: t => { let n = t; return strict({ setName_: x => { n = x; }, name: () => n, setValue_forKey_: () => {} }); } }) };
    const env = { cls: n => { assert(n in classes, n); return classes[n]; }, views: () => islands, log: (...a) => logs.push(a.join(" ")), device: { model: "iPhone18,4", system: "27.0.1" }, pref: k => values[k], hook: (c, s, f) => { hooks[s] = f; return true; }, onPrefs: f => { change = f; }, onSwitch: f => { flip = f; }, after: (s, f) => timers.push(f), whenGone: (o, s) => gone.push(s) };
    new Function(...Object.keys(env), pkg.script)(...Object.values(env));
    const look = (i = 0) => { const p = islands[i].raw.p, gs = islands[i].raw.subs; assert(gs.length < 2); const e = gs[0] && gs[0].raw.fx; return [!!e, p.subBackgroundGroupingView.raw.hidden, p.backgroundGroupingView.raw.hidden, p.rotatingContentView.raw.filters_ ? p.rotatingContentView.raw.filters_[0].name() : null]; };
    return { values, logs, gone, look, islands, fx: (i = 0) => islands[i].raw.subs[0].raw.fx, show: (vc, i = 0) => { const c = islands[i], b = sends; hooks["setElementViewController:"](c, () => { c.raw.vc = vc; }); return sends - b; }, bubble: () => islands.push(container()) - 1, set: o => { Object.assign(values, o); change(); change(); while (timers.length) timers.shift()(); }, flip: v => flip(v) };
}
const stock = [false, false, false, null], glass = [true, true, true, "liquidisland"];
let w = world(); assert.deepEqual(w.look(), stock);                       // empty: nothing is touched
w.show("timer"); assert.deepEqual(w.look(), glass); assert.deepEqual([w.fx().style, w.fx().dark], [1, 0.15]); assert(w.gone.length >= 4);
assert(w.show("timer") <= 4, "repeats must be cheap"); assert.deepEqual(w.look(), glass);
const second = w.bubble(); w.show("music", second); assert.deepEqual(w.look(second), glass);        // made later, still glass
w.show(null, second); assert.equal(w.look(second)[0], false); assert.deepEqual(w.look(), glass);
w.set({ style: "Frosted", dark: 0 }); assert.deepEqual([w.fx().style, w.fx().dark], [0, 0]);
assert.deepEqual(w.islands[0].raw.subs[0].raw.frame, [-3, -3, 203, 43]); w.set({ size: 0 }); assert.deepEqual(w.islands[0].raw.subs[0].raw.frame, [0, 0, 197, 37]); w.set({ size: 4.5 });     // bigger than the cameras
w.show(null); assert.equal(w.look()[0], false); w.show("call"); assert.deepEqual(w.look(), glass);
w.flip(false); assert.deepEqual(w.look(), stock); w.show("x"); assert.deepEqual(w.look(), stock); w.flip(true); assert.deepEqual(w.look(), glass);
w = world({ shaped: true }); w.show("timer"); assert.deepEqual(w.look(), [true, true, true, "colorMatrix"]); w.flip(false); assert.deepEqual(w.look(), [false, false, false, "colorMatrix"]);
assert.match(world({ noGlass: true }).logs[0], /no Liquid Glass/);
console.log("liquid island: all passed");
