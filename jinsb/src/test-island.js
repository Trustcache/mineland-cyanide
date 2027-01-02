// node jinsb/src/test-island.js : i-shaped against a strict mock of SpringBoard's island
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), crypto = require("crypto"), root = path.join(__dirname, "..");
const entry = JSON.parse(fs.readFileSync(path.join(root, "repo.json"), "utf8")).packages.find(p => p.id === "trustcache.liquidisland");
const file = fs.readFileSync(path.join(root, entry.file)); assert.equal(crypto.createHash("sha256").update(file).digest("hex"), entry.sha256);
const pkg = JSON.parse(file); assert(pkg.script.includes(`VERSION = "${pkg.version}"`));

let sends = 0;
// Like jinsb: any name is a method, an unknown one throws, every access makes a new wrapper (so === never works).
const raw = new WeakMap(), wrap = o => {
    if (o === null || o === undefined || typeof o !== "object" || Array.isArray(o)) return Array.isArray(o) ? o.map(wrap) : o;
    const run = (sel, args) => { sends++; sel = String(sel); if (sel === "description" && !o.m.description) return `<${o.cls}: 0x1234; more>`;
        const key = sel in o.m ? sel : Object.keys(o.m).find(k => k.replace(/:/g, "_") === sel);
        if (sel === "respondsToSelector:") return args[0] in o.m;
        if (!key) throw new Error(`${o.cls}: no method ${sel}`);
        assert.equal(args.length, (key.match(/:/g) || []).length, key); return wrap(o.m[key](...args.map(a => raw.get(a) || a))); };
    const p = new Proxy({}, { get: (t, k) => k === "call" ? (s, ...a) => run(s, a) : k === Symbol.toPrimitive || k === "toString" ? () => run("description", []) : typeof k !== "string" || k === "then" || k === "toJSON" ? undefined : (...a) => run(k, a) }); raw.set(p, o); return p; };
const obj = (cls, m = {}, s = {}) => { const o = { cls, s, m: {} }; Object.assign(o.m, { "isKindOfClass:": k => { assert(k && k.name, "a class"); return k.name === cls || (o.s.kinds || []).includes(k.name); }, "isEqual:": x => x === o }, m); return o; };
const layer = (cls = "CALayer") => { const l = obj(cls, { "removeAnimationForKey:": k => { delete l.s.anim[k]; }, "setHidden:": x => { l.s.hidden = !!x; }, "addAnimation:forKey:": (a, k) => { if (k === "ishaped.fade") { assert.deepEqual([a.s.path, a.s.from, a.s.to, a.s.time], ["opacity", 0, 1, 0.25]); l.s.anim[k] = a; return; } assert.deepEqual([a.s.path, a.s.from, a.s.to, a.s.fill, a.s.removed], ["hidden", 1, 1, "forwards", false]); l.s.anim[k] = a; },
    "setValue:forKeyPath:": (v, k) => { assert.equal(k, "sublayerTransform.translation.y"); l.s.y = v; }, "setValue:forKey:": (v, k) => { assert.equal(k, "minelandPill"); l.s.own = v; }, "valueForKey:": k => { assert.equal(k, "minelandPill"); return l.s.own; },
    "addSublayer:": x => { x.s.up = l; l.s.subs.push(x); }, "removeFromSuperlayer": () => { l.s.up.s.subs = l.s.up.s.subs.filter(x => x !== l); }, "setDisableUpdateMask:": x => { l.s.mask = x; }, "setOpacity:": x => { l.s.seen.push(x); l.s.opacity = x; }, "setRenderMode:": x => { l.s.mode = x; }, "setBounds:": b => { l.s.bounds = b; }, "setPosition:": p => { l.s.position = p; },
    "setFilters:": f => { l.s.filters = f; }, "setBorderColor:": c => { assert.equal(c, 4097); l.s.line = 1; }, "setBorderWidth:": w => { l.s.width = w; },
    "setShadowColor:": c => { assert.equal(c, 4097); l.s.shadowC = 1; }, "setShadowOpacity:": o => { l.s.shadow = o; }, "setShadowRadius:": r => { l.s.shadowR = r; }, "setShadowOffset:": o => { assert.deepEqual(o, [0, 1]); }, "setMasksToBounds:": m => { l.s.masks = m; } }, { opacity: 1, seen: [], mask: 0, anim: {}, y: 0, own: null, subs: [], filters: null, width: 0 }); return l; };
const view = (cls = "UIView", extra = {}) => { const v = obj(cls, { layer: () => v.s.layer, "setAlpha:": a => { v.s.alpha = a; }, alpha: () => v.s.alpha, "setTag:": t => { v.s.tag = t; }, "setFrame:": f => { assert(f.length === 4 && f.every(Number.isFinite)); v.s.frame = f; }, bounds: () => [0, 0, 197, 37],
    "setClipsToBounds:": x => { v.s.clips = x; }, "setAutoresizingMask:": m => assert.equal(m, 18), "setUserInteractionEnabled:": x => assert.equal(x, false), "setOverrideUserInterfaceStyle:": x => assert.equal(x, 2), "setBackgroundColor:": c => { v.s.back = { a: +c.s.a.toFixed(3) }; }, window: () => null, "setCornerConfiguration:": c => { v.s.radius = c.s.r; },
    "insertSubview:belowSubview:": (x, y) => { v.s.subs = v.s.subs.filter(z => z !== x); const i = v.s.subs.indexOf(y); assert(i >= 0); x.s.up = v; v.s.subs.splice(i, 0, x); }, "insertSubview:atIndex:": (x, i) => { x.s.up = v; v.s.subs.splice(i, 0, x); }, removeFromSuperview: () => { v.s.up.s.subs = v.s.up.s.subs.filter(x => x !== v); }, "viewWithTag:": t => v.s.subs.find(x => x.s.tag === t) || null, ...extra }, { layer: layer(), alpha: 1, subs: [] }); return v; };
const owner = (cls, keys, kids = [], extra = {}) => { const o = obj(cls, { viewIfLoaded: () => o.s.view, childViewControllers: () => kids, "valueForKey:": k => { assert(k in keys, `${cls} has no ${k}`); return keys[k]; }, ...extra }, { view: view(), keys }); return o; };

const element = (client, wrapped) => { const e = obj("Element", { clientIdentifier: () => client, elementIdentifier: () => "one" }), c = obj("Controller", { elementViewProvider: () => wrapped ? obj("Provider", { element: () => e }) : e, view: () => c.s.view }, { view: view() }); return c; };
const filtered = c => c.s.view.s.layer.s.filters;
const stage = obj("Stage", { isResidentInactive: () => stage.s.closed, invalidated: () => !!stage.s.gone, invalidate: () => {}, scene: () => obj("Scene", { isValid: () => stage.s.valid !== false }), activeGesture: () => stage.s.finger ? obj("Gesture") : null, "_setHostWindowAlpha:": a => { stage.s.alpha = a; (stage.s.seen = stage.s.seen || []).push(a); } }, { alpha: 1 });
function phone({ old = false, noGlass = false, split = false, missing = null } = {}) {
    const bubble = () => { const keys = { rotatingContentView: view(), blobEnablingBlackFillView: view(), contentBorderView: view() };
        const c = view("SBSystemApertureContainerView", { elementViewController: () => c.s.vc, sampledBackgroundLuminanceLevel: () => c.s.luma || 0, "valueForKey:": k => { assert(k in keys, k); return keys[k]; } }); c.s.vc = null; c.s.keys = keys; c.s.luma = 0; return c; };
    const settings = obj("Settings", { "setContentBorderEnabled:": x => { settings.s.border = x; } }, { border: true });
    const island = owner("SBSystemApertureViewController", { settings, containerBackgroundParent: view(), magiciansCurtainView: view(), highLevelMagiciansCurtainView: view(), containerSubBackgroundParent: view() });
    const curtain = owner("SBSystemApertureCurtainViewController", { highLevelBackgroundParent: view(), curtainView: view(), highLevelSubBackgroundParent: view() });
    if (missing) curtain.s.keys[missing] = null;
    const win = (cls, root = null) => view(cls, { rootViewController: () => root });
    const between = owner("UIViewController", {}, [island]), A = "SBSystemApertureWindow", bars = [win("SBRecordingIndicatorWindow"), win("SBStatusBarWindow")];
    const all = [win("UIWindow"), win(A, between), ...bars, win(A, between)], top = win(A, curtain); if (!split) all.push(top);
    return { bubbles: [bubble()], bubble, settings, island, curtain, bars, all, old, scenes: [obj("Scene", { windows: () => [top] }), obj("Other")], noGlass };
}
const names = ["UIGlassEffect", "UIColor", "UIView", "CAGainMapLayer", "SBSystemApertureContainerView", "CABasicAnimation", "SBSystemApertureWindow", "SBSystemApertureViewController", "SBSystemApertureCurtainViewController", "SBRecordingIndicatorWindow", "SBStatusBarWindow", "UIWindow", "UIApplication", "NSValue", "CAFilter", "UICornerConfiguration", "SBAssistantIslandStageController", "UIBlurEffect", "UIVisualEffectView", "SAUILayoutSpecifyingElementViewController"];
function start(sb, prefs = {}) {                         // jinsb opens and injects
    const values = { ...Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default])), ...prefs }, logs = [], timers = [], gone = [], hooks = {}; let hooked, luma, change, flip, block = 0;
    const statics = { UIGlassEffect: { "effectWithStyle:": s => { assert.equal(s, 1); const g = obj("Glass", { "setTintColor:": c => { g.s.dark = +c.s.a.toFixed(3); } }, { dark: 0 }); return g; } }, UIColor: { "colorWithWhite:alpha:": (w, a) => obj("Color", { CGColor: () => 4097 }, { w, a }) },
        UIView: { alloc: () => obj("alloc", { "initWithFrame:": () => view() }), "beginAnimations:context:": () => assert.equal(block++, 0), "setAnimationDuration:": () => assert.equal(block, 1), commitAnimations: () => assert.equal(--block, 0) },
        CAGainMapLayer: { layer: () => layer("CAGainMapLayer") }, SBSystemApertureContainerView: { "_defaultCornerRadiusForBounds:inWindow:": () => 62 }, UICornerConfiguration: { "capsuleConfigurationWithMaximumRadius:": r => obj("Corners", {}, { r }) },
        CABasicAnimation: { "animationWithKeyPath:": path => { const a = obj("Animation", { "setFromValue:": v => { a.s.from = v; }, "setToValue:": v => { a.s.to = v; }, "setDuration:": v => { a.s.time = v; }, "setFillMode:": v => { a.s.fill = v; }, "setRemovedOnCompletion:": v => { a.s.removed = v; } }, { path }); return a; } },
        UIWindow: { "allWindowsIncludingInternalWindows:onlyVisibleWindows:": (a, b) => { assert.deepEqual([a, b], [true, false]); return sb.all; } }, UIApplication: { sharedApplication: () => obj("App", { connectedScenes: () => obj("Set", { allObjects: () => sb.scenes }) }) },
        NSValue: { "valueWithCAColorMatrix:": m => { assert.equal(m.length, 20); const alpha = (r, g, b, a) => Math.min(1, Math.max(0, m[15] * r + m[16] * g + m[17] * b + m[18] * a + m[19]));
            if (m[0] > 0 && m[0] < 1) { assert.deepEqual([m[0], m[6], m[12]], [0.15, 0.15, 0.15]); assert.deepEqual([m[15], m[16], m[17], m[18], m[19]], [0, 0, 0, 1, 0]); return obj("Value"); }
            assert.equal(alpha(0, 0, 0, 1), 0); assert.equal(alpha(1, 1, 1, 1), 1); if (m[15] >= 1) assert.equal(alpha(1, 0.23, 0.19, 1), 1); assert.equal(alpha(1, 1, 1, 0), 0); if (m[15] === 1) assert(alpha(1, 1, 1, 0.1) === 0 && alpha(1, 1, 1, 0.3) > 0.4 && alpha(1, 1, 1, 0.3) < 0.7); else if (m[15] === 0.6) { assert.equal(alpha(0.945, 0.64, 0.23, 1), 1); assert(alpha(0.47, 0.32, 0.12, 1) < 0.6); } else assert.equal(m[15], 2); return obj("Value"); } }, CAFilter: { "filterWithType:": t => { assert.equal(t, "colorMatrix"); return obj("Filter", { "setValue:forKey:": (v, k) => assert.equal(k, "inputColorMatrix") }); } },
        UIBlurEffect: { "effectWithBlurRadius:": r => { assert(r > 0 && r <= 20); return obj("Blur", {}, { r }); } }, UIVisualEffectView: { alloc: () => obj("alloc", { "initWithEffect:": e => { const g = view("UIVisualEffectView", { effect: () => g.s.fx, "setEffect:": x => { g.s.fx = x; } }); g.s.fx = e; return g; } }) } };
    statics.SBAssistantIslandStageController = { "instancesRespondToSelector:": sel => sel in stage.m };
    statics.SAUILayoutSpecifyingElementViewController = { "instancesRespondToSelector:": sel => { assert.equal(sel, "setSensorObscuringShadowProgress:"); return !sb.old; } };
    statics.SBSystemApertureViewController = { "instancesRespondToSelector:": sel => { assert.equal(sel, "_maximumNumberOfSimultaneouslyVisibleElements"); return !sb.old; } };
    const env = { always: (c, sel, x) => { assert.deepEqual([c, sel, x, sb.old], ["SAUILayoutSpecifyingElementViewController", "setSensorObscuringShadowProgress:", 0, false]); sb.still = true; }, cls: n => { assert(names.includes(n), n); if (n === "UIGlassEffect" && sb.noGlass) return null; const c = obj("class", statics[n] || {}); c.name = n; return wrap(c); }, views: n => { if (n === "LAUISecureFaceIDView") return (sb.faces || []).map(wrap); assert.equal(n, "SBSystemApertureContainerView"); return sb.bubbles.map(wrap); },
        log: (...a) => logs.push(a.join(" ")), device: { model: "iPhone18,4", system: "27.0.1" }, pref: k => { assert(k in values, k); return values[k]; }, hook: (c, s, f) => { if (c === "SBAssistantIslandStageController") { assert(["_updateResidentInactive", "invalidate"].includes(s)); hooks[s] = f; return true; } if (s === "_maximumNumberOfSimultaneouslyVisibleElements") { assert.equal(c, "SBSystemApertureViewController"); assert(!hooks[s]); hooks[s] = f; return true; } if (s === "layoutSubviews") { assert.equal(c, "SBSystemApertureContainerView"); hooks[s] = f; return true; } assert.deepEqual([c, s], ["SBSystemApertureContainerView", "setElementViewController:"]); hooked = f; return true; },
        onPrefs: f => { change = f; }, onSwitch: f => { flip = f; }, after: (s, f) => timers.push(f), whenGone: (o, sel, x) => gone.push(() => raw.get(o).m[sel](x)) };
    new Function(...Object.keys(env), pkg.script)(...Object.values(env));
    return { logs, sb, hooks, show: (vc, i = 0) => { const c = sb.bubbles[i], n = sends; const next = vc === 1 ? c.s.vc || element("com.apple.clock") : vc; hooked(wrap(c), () => { c.s.vc = next; }, wrap(next)); return sends - n; }, set: o => { Object.assign(values, o); change(); change(); while (timers.length) timers.shift()(); }, wait: () => { while (timers.length) timers.shift()(); }, step: () => { for (const f of timers.splice(0)) f(); }, flip: v => flip(v), close: () => gone.forEach(f => f()) };
}
const hid = v => "mineland.hide" in v.s.layer.s.anim;
const frosted = (sb, i = 0) => { const v = sb.bubbles[i].s.subs.find(x => x.s.tag === 7120); return !v ? null : v.s.fx ? v.s.fx.s.r : 0; };
const behind = (sb, i = 0) => { const all = sb.bubbles[i].s.subs, subs = all.filter(x => x.s.tag !== 7120); if (all.length > subs.length) assert(all.length === 2 && all[0].s.tag === 7120 && all[0].s.clips === true && all[0].s.radius === all[1].s.radius); assert(subs.length < 2); const b = subs[0]; return !b ? null : b.cls === "UIVisualEffectView" ? (b.s.fx ? ["glass", b.s.fx.s.dark] : "no glass") : b.s.alpha ? ["tint", b.s.back.a, b.s.layer.s.width] : "no tint"; };
function check(sb, on, y = 0, look = on) {
    const k = sb.island.s.keys, c = sb.curtain.s.keys, pills = [k.magiciansCurtainView, k.highLevelMagiciansCurtainView, k.containerSubBackgroundParent, c.curtainView, c.highLevelSubBackgroundParent].filter(Boolean);
    for (const v of pills) assert.deepEqual([hid(v), v.s.layer.s.y], [on, on ? -3000 : 0]);
    assert.deepEqual([k.containerBackgroundParent.s.alpha, c.highLevelBackgroundParent.s.alpha, hid(c.highLevelBackgroundParent), sb.settings.s.border, sb.island.s.view.s.layer.s.y], [on ? 0 : 1, on ? 0 : 1, on, !on, y]);
    for (const host of [sb.curtain.s.view, ...sb.bars]) { const l = host.s.layer.s; assert.equal(!!l.own, look); assert.equal(l.subs.length, look ? 1 : 0);
        if (look) { const p = l.subs[0].s; assert.deepEqual([p.mode, p.opacity, p.mask, p.position[0] < 1 && p.position[1] < 1], ["gainBorderRenderFill", 1, 1042, true]); assert.deepEqual(p.bounds.map(x => x * 3), [0, 0, 1, 1]); for (const [i, size] of [0, 1].entries()) { const edge = (p.position[i] - p.bounds[2 + i] / 2) * 3; assert(Math.abs(edge - Math.round(edge)) < 1e-6, "on the pixel grid"); } } }
    for (const b of sb.bubbles) if (b.s.vc || !on) assert.deepEqual([hid(b.s.keys.blobEnablingBlackFillView), hid(b.s.keys.contentBorderView)], [on, on]);
}
const clean = w => assert(!w.logs.some(l => /failed|NOT|^no /.test(l)), w.logs.join("\n"));

let w = start(phone()); check(w.sb, true); assert.equal(behind(w.sb), null); clean(w); assert.match(w.logs.join(), /1 island, 1 curtain, 2 windows, following/);      // empty: the "i"
w.show(1); assert.deepEqual(behind(w.sb), ["glass", 0.15]); assert.deepEqual([w.sb.bubbles[0].s.subs[0].s.frame, w.sb.bubbles[0].s.subs[0].s.radius], [[-3, -3, 203, 43], 65]); check(w.sb, true);
w.sb.bubbles[0].s.subs[0].s.frame = null; w.hooks.layoutSubviews(wrap(w.sb.bubbles[0]), () => {}); assert.deepEqual(w.sb.bubbles[0].s.subs[0].s.frame, [-3, -3, 203, 43]);      // layout tracking keeps the glass glued
assert(w.show(1) <= 5, "repeats must be cheap");
w.sb.bubbles.push(w.sb.bubble()); w.show(1, 1); assert.deepEqual(behind(w.sb, 1), ["glass", 0.15]); check(w.sb, true); w.show(null, 1); assert.equal(behind(w.sb, 1), "no glass");       // a second bubble, made later
w.show(null); assert.equal(behind(w.sb), "no glass"); w.show(1); assert.deepEqual(behind(w.sb), ["glass", 0.15]);
w.set({ glassiness: 100 }); assert.deepEqual(behind(w.sb), ["glass", 0]); w.set({ glassiness: 0, size: 4.5 }); assert.deepEqual(behind(w.sb), ["glass", 1]); assert.deepEqual(w.sb.bubbles[0].s.subs[0].s.frame, [-4.5, -4.5, 206, 46]);
w.set({ glass: false, glassiness: 100 }); assert.deepEqual(behind(w.sb), ["tint", 0, 1.67]); assert.equal(behind(w.sb, 1), null); assert(w.show(1) <= 5); w.set({ glassiness: 70, outline: false }); assert.deepEqual(behind(w.sb), ["tint", 0.3, 0]);
w.show(null); assert.equal(behind(w.sb), "no tint"); w.show(1); w.show(1, 1); assert.deepEqual(behind(w.sb, 1), ["tint", 0.3, 0]); w.show(null, 1); w.set({ glass: true, glassiness: 0 }); assert.deepEqual(behind(w.sb), ["glass", 1]);
w.set({ below: true }); check(w.sb, true, 44); w.set({ away: true }); check(w.sb, true, -3000); w.set({ below: false, away: false }); check(w.sb, true);
w.set({ look: false }); check(w.sb, true, 0, false); assert.deepEqual(behind(w.sb), ["glass", 1]); w.flip(false); check(w.sb, false); w.flip(true); check(w.sb, true, 0, false); w.set({ look: true }); check(w.sb, true);      // pill and back
w.flip(false); check(w.sb, false); assert.equal(behind(w.sb), null); w.show(null); w.show(1); w.set({ size: 1 }); check(w.sb, false); assert.equal(behind(w.sb), null); w.flip(true); check(w.sb, true); assert.deepEqual(behind(w.sb), ["glass", 1]); clean(w);
w.close(); check(w.sb, true); assert.equal(behind(w.sb), null);              // iOS closes jinsb: the "i" stays, the glass goes
let again = start(w.sb); check(w.sb, true); assert.deepEqual(behind(w.sb), ["glass", 0.15]); clean(again); again.flip(false); check(w.sb, false);      // opened and injected again
w = start(phone({ split: true })); check(w.sb, true); clean(w);              // the curtain is only found through the scenes
w = start(phone({ missing: "curtainView" })); check(w.sb, true); assert.match(w.logs.join(), /no curtainView/);
w = start(phone({ noGlass: true })); w.show(1); assert.deepEqual(behind(w.sb), ["tint", 0.15, 1.67]);
w = start((() => { const p = phone(); p.bubbles[0].s.vc = element("com.apple.clock"); return p; })()); assert.deepEqual(behind(w.sb), ["glass", 0.15]);       // in use already
// only the music player gets the filter, on its own view
w = start(phone()); assert(w.sb.still); const text = element("com.apple.clock"), music = element("com.apple.MediaRemoteUI"), song = element("com.apple.MediaRemoteUI", true);
w.show(text); assert(!filtered(text)); w.show(music); assert(filtered(music) && !filtered(text)); check(w.sb, true); w.show(null); assert(filtered(music)); w.show(song); assert(filtered(song)); w.flip(false); assert(!filtered(song)); w.flip(true); assert(filtered(song)); clean(w); assert.match(w.logs.join(), /shows Element com.apple.MediaRemoteUI one \(black to clear\)/);
w = start(phone({ old: true })); w.show(text); w.show(music); check(w.sb, true); w.flip(false); check(w.sb, false);      // names changed: the filter for everything, as before
w = start(phone()); const light = obj("Controller", { elementViewProvider: () => obj("Flashlight", { elementIdentifier: () => "SBDynamicFlashlightActivityElement" }), view: () => light.s.view }, { view: view() }); w.show(light); assert(filtered(light)); clean(w);
const nameless = obj("Controller", { view: () => nameless.s.view }, { view: view() }); w.show(nameless); assert(!filtered(nameless)); clean(w);
// the face of Face ID: only its own layer gets the filter, not the orb beside it (the names are from iOS 27.0.1)
const piece = (name, subs = []) => { const l = layer(); l.m.name = () => name; l.m.sublayers = () => subs; return l; };
const named = (cls, kids = [], own = null) => { const v = view(cls, { subviews: () => v.s.kids }); v.s.kids = kids; if (own) v.s.layer = own; return v; };
function lockScreen(faceName) { const face = piece(faceName), orb = piece("circle", [piece("green circle-2.png"), piece("green circle-3.png")]), base = piece("Root Layer", [face, orb]), top = piece(null, [base]), pack = named("BSUICAPackageView", [], top);
    const tail = named("SBLockElementTrailingContentView"), root = named("UIView", [named("SAUIElementView", [named("SBUIProudLockIconView", [named("BSUICAPackageView", [], piece("face of the lock"))]), tail])]);
    const all = l => [l, ...l.m.sublayers().flatMap(all)];
    return { face, pack, tail, root, others: () => [...all(top).filter(l => l !== face), root.s.layer, tail.s.layer].filter(l => l.s.filters).length, lock: obj("Controller", { elementViewProvider: () => obj("SBLockElementViewProvider"), view: () => root }) }; }
let f = lockScreen("face-rounder.png");
w = start(phone()); w.show(f.lock); assert(!f.face.s.filters); f.tail.s.kids = [f.pack]; w.wait(); clean(w); assert(f.face.s.filters); assert.equal(f.others(), 0); assert(w.logs.some(l => l.startsWith("Face ID: 1 face layer(s) in")), w.logs.join("\n"));
w.show(null); w.show(f.lock); w.wait(); assert(f.face.s.filters); w.flip(false); assert(!f.face.s.filters); w.flip(true); w.wait(); assert(f.face.s.filters); assert.equal(f.others(), 0); clean(w);
f = lockScreen("something else"); f.tail.s.kids = [f.pack]; w = start(phone()); w.show(f.lock); w.wait(); assert.equal(f.others(), 0); assert(!f.face.s.filters); clean(w);
// Search: its window leaves at once, the display's own pill is back while it is open, and there is no glass until the pill has faded
const hooked = (sel, native = () => {}) => w.hooks[sel](wrap(stage), native), update = closed => { stage.s.closed = closed; hooked("_updateResidentInactive", () => { if (!closed) { early = [behind(w.sb), pill()]; stage.s.alpha = 1; } }); return stage.s.alpha; };
let early; const pill = () => { const all = [w.sb.curtain.s.view, ...w.sb.bars].map(host => host.s.layer.s.subs[0].s.hidden); assert(all.every(x => x === all[0])); return all[0]; }, G = ["glass", 0.15], N = "no glass";
w = start(phone()); assert.match(w.logs.join(), /Search too/); assert.equal(pill(), false); w.show(1); w.sb.bubbles.push(w.sb.bubble()); w.show(1, 1);
stage.s.seen = []; assert.equal(update(false), 1); assert.deepEqual(stage.s.seen, [0, 1]); assert.deepEqual(early, [N, false]); update(false); assert.deepEqual(stage.s.seen, [0, 1]); stage.s.finger = true; w.step(); assert.equal(pill(), false); stage.s.finger = false; w.wait(); assert.equal(pill(), true); assert.deepEqual([behind(w.sb), behind(w.sb, 1)], [N, N]); w.show(element("com.apple.clock")); assert.equal(behind(w.sb), N); w.sb.bubbles.push(w.sb.bubble()); w.show(1, 2); assert.equal(behind(w.sb, 2), null);
assert.equal(update(true), 0); assert.deepEqual([pill(), behind(w.sb), behind(w.sb, 1)], [false, N, N]); w.show(1); assert.equal(behind(w.sb), N); w.wait(); assert.deepEqual([behind(w.sb), behind(w.sb, 1), behind(w.sb, 2)], [G, G, G]); assert(w.sb.bubbles[0].s.subs[0].s.layer.s.anim["ishaped.fade"]); assert(w.show(1) <= 5); clean(w);
update(false); w.show(null); update(true); w.wait(); assert.equal(behind(w.sb), N); w.show(1); assert.deepEqual(behind(w.sb), G);             // empty meanwhile
update(false); update(true); update(false); w.wait(); assert.deepEqual([behind(w.sb), pill()], [N, true]); update(true); w.wait(); assert.deepEqual([behind(w.sb), pill()], [G, false]);      // opened again at once
update(false); stage.s.gone = true; hooked("invalidate"); assert.equal(pill(), false); w.wait(); assert.deepEqual(behind(w.sb), G); update(false); assert.equal(pill(), false); stage.s.gone = false;      // thrown away while open
stage.s.valid = false; update(false); assert.equal(pill(), false); stage.s.valid = true; update(false); stage.s.gone = true; w.show(element("com.apple.clock")); w.wait(); assert.deepEqual([behind(w.sb), pill()], [G, false]); stage.s.gone = false;
update(false); w.wait(); w.set({ size: 2 }); assert.deepEqual([pill(), behind(w.sb)], [true, N]); w.flip(false); w.flip(true); assert.deepEqual([pill(), behind(w.sb)], [false, G]); update(false); w.wait(); w.close(); assert.equal(pill(), false); clean(w);
w = start(phone()); w.show(1); update(false); update(true); w.wait(); assert.deepEqual([behind(w.sb), pill()], [G, false]); clean(w);      // only a little swipe
w = start(phone(), { look: false }); stage.s.alpha = 1; assert.equal(update(true), 1); clean(w);
w = start(phone(), { glass: false }); w.show(1); update(false); assert.equal(behind(w.sb), "no tint"); update(true); w.wait(); assert.deepEqual(behind(w.sb), ["tint", 0.15, 1.67]); clean(w);
// from glass to translucent
w = start(phone()); w.show(1); assert.equal(frosted(w.sb), null); w.set({ frost: 50 }); assert.equal(frosted(w.sb), 10); assert.deepEqual(behind(w.sb), ["glass", 0.15]); assert.deepEqual(w.sb.bubbles[0].s.subs[0].s.frame, [-3, -3, 203, 43]); assert(w.show(1) <= 5);
w.show(null); assert.deepEqual([frosted(w.sb), behind(w.sb)], [0, "no glass"]); w.show(1); assert.equal(frosted(w.sb), 10); w.set({ glass: false }); assert.equal(frosted(w.sb), 10); assert.deepEqual(behind(w.sb), ["tint", 0.15, 1.67]); w.show(null); assert.equal(frosted(w.sb), 0);
w.show(1); w.set({ glass: true, frost: 100 }); assert.equal(frosted(w.sb), 20); w.flip(false); assert.deepEqual([frosted(w.sb), behind(w.sb)], [null, null]); w.flip(true); assert.equal(frosted(w.sb), 20); w.set({ frost: 0 }); assert.equal(frosted(w.sb), null); w.set({ frost: 5 }); w.close(); assert.deepEqual([frosted(w.sb), behind(w.sb)], [null, null]); clean(w);
// the ring of a timer, not its text
const timer = (views = {}) => { const t = { lead: view(), mini: view(), tail: view(), root: view() }; t.p = obj("SBSystemApertureSceneElement", { clientIdentifier: () => "com.apple.ClockAngel", elementIdentifier: () => "systemApertureElementIdentifierTimer", leadingView: () => t.none ? null : t.lead, minimalView: () => t.none || t.late ? null : t.mini, trailingView: () => t.tail }); t.c = obj("Controller", { elementViewProvider: () => t.p, view: () => t.root }); return Object.assign(t, views); };
const has1 = v => !!v.s.layer.s.filters;
let t = timer({ late: true }); w = start(phone()); w.show(t.c); assert.deepEqual([t.lead, t.mini, t.tail, t.root].map(has1), [true, false, false, false]); t.late = false; w.wait(); assert.deepEqual([t.lead, t.mini, t.tail, t.root].map(has1), [true, true, false, false]); assert.match(w.logs.join(), /Timer \(icon: black to clear\)/);
w.flip(false); assert.deepEqual([t.lead, t.mini, t.tail, t.root].map(has1), [false, false, false, false]); w.flip(true); w.wait(); assert.deepEqual([t.lead, t.mini, t.tail, t.root].map(has1), [true, true, false, false]); clean(w);
t = timer({ none: true }); w = start(phone()); w.show(t.c); w.wait(); assert.deepEqual([t.lead, t.root].map(has1), [false, true]); clean(w);
// Low Power Mode / battery: the glyph-on-black sits in the trailing slot, so the icon views (leading, minimal and trailing) get cleared, not the whole element.
const power = () => { const t = { lead: view(), mini: view(), tail: view(), root: view() }; t.p = obj("SBSystemApertureSceneElement", { clientIdentifier: () => "com.apple.springboard", elementIdentifier: () => "systemApertureElementIdentifierLowPowerMode", leadingView: () => t.lead, minimalView: () => t.mini, trailingView: () => t.tail }); t.c = obj("Controller", { elementViewProvider: () => t.p, view: () => t.root }); return t; };
// Universal fix: every app's Live Activity is drawn by WidgetKit's Chrono renderer, so we key on that (the app's own bundle id never reaches us) and clear the black behind its icon regions, leaving coloured bars alone.
const appAct = (o = {}) => { const a = { lead: view(), mini: view(), tail: view(), root: view() }; a.p = obj("SBSystemApertureSceneElement", { clientIdentifier: () => o.client || "com.apple.chrono.WidgetRenderer-Activities", elementIdentifier: () => o.id || "activity:5E45ADC4-F88E-4C0F-B400-D7202B2355F0:0x03000079814ffa80", leadingView: () => a.lead, minimalView: () => a.mini, trailingView: () => a.tail }); a.c = obj("Controller", { elementViewProvider: () => a.p, view: () => a.root }); return a; };
// Grab-style activity via Chrono: icon regions cleared, centre (root) left for its coloured bar
let app = appAct(); w = start(phone()); w.show(app.c); w.wait(); assert.deepEqual([app.lead, app.mini, app.tail].map(has1), [true, true, true]); assert.match(w.logs.join(), /WidgetRenderer-Activities.*\(app: black to clear\)/); clean(w);
w.flip(false); assert.deepEqual([app.lead, app.mini, app.tail].map(has1), [false, false, false]); w.flip(true); w.wait(); assert(has1(app.lead)); clean(w);
// also catches a plain non-Apple bundle id, if one ever reaches us
app = appAct({ client: "com.grabtaxi.passenger", id: "dynamic-island" }); w = start(phone()); w.show(app.c); w.wait(); assert(has1(app.lead)); clean(w);
// an unremarkable Apple element is still left alone
let sys = appAct({ client: "com.apple.springboard.someThing", id: "systemApertureElementIdentifierUnknown" }); w = start(phone()); w.show(sys.c); w.wait(); assert.deepEqual([sys.lead, sys.mini, sys.tail].map(has1), [false, false, false]); clean(w);

let pw = power(); w = start(phone()); w.show(pw.c); w.wait(); assert.deepEqual([pw.lead, pw.mini, pw.tail, pw.root].map(has1), [true, true, true, false]); assert.match(w.logs.join(), /LowPowerMode \(icon: black to clear\)/); clean(w);
w.flip(false); assert.deepEqual([pw.lead, pw.mini, pw.tail, pw.root].map(has1), [false, false, false, false]); clean(w);
// shadow and dark icons: both on by default, dark icons always apply (no background check)
w = start(phone()); w.show(1); const rc = () => w.sb.bubbles[0].s.keys.rotatingContentView.s.layer.s;
assert.deepEqual([rc().shadow, rc().shadowR, rc().masks], [0.55, 3.5, false]);                          // shadow on by default
assert.equal(rc().filters.length, 1);                                                                  // dark icons on by default, always
w.set({ darken: false }); assert.equal(rc().filters, null); w.set({ darken: true }); assert.equal(rc().filters.length, 1);
w.set({ shadow: false }); assert.equal(rc().shadow, 0); w.set({ shadow: true }); assert.equal(rc().shadow, 0.55);
w.flip(false); assert.deepEqual([rc().shadow, rc().filters], [0, null]); w.flip(true); clean(w);
// three activities
const most = n => w.hooks._maximumNumberOfSimultaneouslyVisibleElements(null, () => n);
w = start(phone()); assert.equal(w.hooks._maximumNumberOfSimultaneouslyVisibleElements, undefined); w.set({ three: true }); assert.deepEqual([most(2), most(1), most(3)], [3, 1, 3]); w.set({ three: false }); assert.equal(most(2), 2); w.set({ three: true }); w.flip(false); assert.equal(most(2), 2); w.flip(true); assert.equal(most(2), 3); clean(w);
w.sb.bubbles.push(w.sb.bubble(), w.sb.bubble()); for (const i of [0, 1, 2]) { w.show(1, i); assert.deepEqual(behind(w.sb, i), G); } clean(w);
w = start(phone({ old: true }), { three: true }); assert.equal(w.hooks._maximumNumberOfSimultaneouslyVisibleElements, undefined); assert.match(w.logs.join(), /stays at 2/);
console.log("i-shaped: all passed");
