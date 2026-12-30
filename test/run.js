// Runs mineland.js against a strict fake SpringBoard. Any message the real
// SpringBoard would crash on (unknown selector, UIKit off the main thread,
// unknown KVC key, wrong argument type) throws here.   node test/run.js
"use strict";
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
let RAW = read("mineland.js");

// Same rules as quickloader_compiled_script_for_raw_script() in Cyanide.
function compile(raw, values) {
    let out = "";
    for (const line of raw.split("\n")) {
        if (!line.includes("@param:")) continue;
        const p = line.split("|"); if (p.length < 4) continue;
        const type = p[0].split("@param:")[1].trim(), name = p[1].trim(), def = p[3].trim();
        assert(/^[A-Za-z_$][\w$]*$/.test(name), "bad parameter " + name);
        const v = name in values ? String(values[name]) : def;
        if (type === "switch") out += `var ${name} = ${/^[YyTt1-9]/.test(v)};\n`;
        else if (type === "text") out += `var ${name} = ${JSON.stringify(v)};\n`;
        else if (type === "slider") out += `var ${name} = ${parseFloat(v) || 0};\n`;
        else assert.fail("unknown type " + type);
    }
    return out + raw;
}

class Crash extends Error {}
function world(o = {}) {
    let next = 0x100004000; const objs = new Map(), sels = new Set(), stats = { rt: 0 }, logs = [];
    const classes = {};
    const add = x => { x.ptr = "0x" + (next += 0x40).toString(16); objs.set(x.ptr, x); return x; };
    const cls = (name, sup) => classes[name] = add({ cls: "Class", name, sup: classes[sup] });
    cls("NSObject");
    for (const n of ["NSArray", "NSSet", "NSString", "NSNumber", "UIApplication", "UIDevice", "CABasicAnimation", "Board", "UIPasteboard", "UIView", "UIViewController", "UIScene", "CALayer", "SBSystemApertureController"]) cls(n, "NSObject");
    cls("NSDecimalNumber", "NSNumber"); cls("NSMutableString", "NSString"); cls("CAGainMapLayer", "CALayer"); cls("Settings", "NSObject"); cls("SBSystemApertureContainerView", "UIView"); cls("UIWindow", "UIView"); cls("SBRecordingIndicatorWindow", "UIWindow"); cls("SBSystemApertureWindow", "UIWindow");
    cls("SBSystemApertureWindowScene", "UIScene"); cls("SBSystemApertureCurtainWindowScene", "UIScene");
    cls("Shim", "UIViewController"); cls("SBSystemApertureCurtainViewController", "UIViewController");
    if (!o.noClass) cls("SBSystemApertureViewController", "UIViewController");
    for (const n of ["_SBGainMapView", "SBGainMapSubstituteView", "_SBSystemApertureGainMapView", "_SBSystemApertureMagiciansCurtainView"]) cls(n, "UIView");
    const kind = (x, c) => { for (let k = classes[x.cls]; k; k = k.sup) if (k === c) return true; return false; };
    const arr = a => add({ cls: "NSArray", a }), string = s => add({ cls: "NSString", s }), num = n => add({ cls: "NSNumber", n });
    const layer = (w = 393, h = 852) => add({ cls: "CALayer", kp: { "sublayerTransform.scale.x": 1, "sublayerTransform.scale.y": 1, "sublayerTransform.translation.x": 0, "sublayerTransform.translation.y": 0, "bounds.size.width": w, "bounds.size.height": h } });
    const view = (c, subs = [], x = {}) => add({ cls: c, subs, hidden: false, tag: 0, alpha: 1, layer: layer(o.w, o.h), ...x });
    const vc = (c, v, kids = [], iv = {}) => add({ cls: c, view: v, kids, iv });
    const win = (root, subs) => view("SBSystemApertureWindow", subs, { root });

    const curtainOf = () => view("UIView", [view("_SBGainMapView", [], { fill: true }), view("UIView")]);
    const sub = view("UIView"), magic = curtainOf(), high = curtainOf(), top = curtainOf(), topSub = view("UIView"), raised = view("UIView"), black = [magic, high, top];
    const bg = view("UIView", [sub]);
    const main = view("UIView", [bg, view("UIView", Array.from({ length: o.extra || 20 }, () => view("UIView")))]);
    const ap = o.noClass ? null : vc("SBSystemApertureViewController", main, [], { containerBackgroundParent: bg, containerSubBackgroundParent: sub, magiciansCurtainView: magic, highLevelMagiciansCurtainView: o.noHigh ? null : high });
    const border = view("UIView"), fill = view("UIView"), settings = add({ cls: "Settings", border: true });
    if (ap) Object.assign(ap.iv, { settings, orderedContainerViews: arr([view("SBSystemApertureContainerView", [], { iv: { contentBorderView: border, blobEnablingBlackFillView: fill, elevatedGainMapView: null, gainMapView: view("UIView"), shadowView: view("UIView") } }), view("SBSystemApertureContainerView", [], { iv: { contentBorderView: null, blobEnablingBlackFillView: null, elevatedGainMapView: null, gainMapView: null, shadowView: null } })]) });
    const shim = vc("Shim", view("UIView", [main]), ap && !o.detached ? [ap] : []);
    const curtain = vc("SBSystemApertureCurtainViewController", view("UIView", [top]), [], { curtainView: top, highLevelSubBackgroundParent: topSub, highLevelBackgroundParent: raised });
    const owner = add({ cls: "SBSystemApertureController", iv: { systemApertureViewController: ap } });
    const scenes = o.noIsland ? [] : [
        add({ cls: "SBSystemApertureWindowScene", windows: [win(shim, [shim.view])], owner: o.sceneOwner ? owner : null }),
        add({ cls: "SBSystemApertureCurtainWindowScene", windows: [win(curtain, [curtain.view])] })];
    const dot = view("SBRecordingIndicatorWindow");
    scenes.unshift(add({ cls: "UIScene", windows: [...Array.from({ length: 5 }, () => view("UIWindow")), ...(o.noDot ? [] : [dot]), view("UIWindow")] }));
    const app = add({ cls: "UIApplication", scenes, owner: o.detached && !o.sceneOwner ? owner : null });
    const device = add({ cls: "UIDevice" });

    const get = p => { if (p === "0x0") return null; const x = objs.get(p); if (!x) throw new Crash("bad pointer " + p); return x; };
    const P = x => x ? x.ptr : "0x0", B = b => "0xdeadbeef000000" + (b ? "01" : "00"); // garbage above the BOOL
    const I = n => "0x" + BigInt.asUintN(64, BigInt(Math.trunc(n))).toString(16);
    const arg = (p, c) => { const x = get(p); if (!x || !kind(x, classes[c])) throw new Crash("argument is not " + c); if (x.freed) throw new Crash("freed argument"); return x; };
    const kvc = (x, k) => { const r = x.kp && x.kp[k]; if (r === undefined) throw new Crash("NSUnknownKeyException " + k); return P(num(r)); };
    // [class, selector, main thread needed, implementation]
    const T = [
        ["CABasicAnimation", "setFromValue:", 1, (x, v) => { x.from = arg(v, "NSNumber").n; return "0x0"; }], ["CABasicAnimation", "setToValue:", 1, (x, v) => { x.to = arg(v, "NSNumber").n; return "0x0"; }],
        ["CABasicAnimation", "setValue:forKey:", 1, (x, v, k) => { assert.equal(arg(k, "NSString").s, "duration"); x.duration = arg(v, "NSNumber").n; return "0x0"; }], ["CABasicAnimation", "setFillMode:", 1, (x, v) => { x.fill = arg(v, "NSString").s; return "0x0"; }], ["CABasicAnimation", "setRemovedOnCompletion:", 1, (x, v) => { x.stay = !Number(v); return "0x0"; }],
        ["CALayer", "addAnimation:forKey:", 1, (x, a, k) => { a = arg(a, "CABasicAnimation"); assert(a.key === "hidden" && a.from === 1 && a.to === 1 && a.duration === undefined && a.fill === "forwards" && a.stay); x.anim = arg(k, "NSString").s; return "0x0"; }],
        ["CALayer", "removeAnimationForKey:", 1, (x, k) => { if (x.anim === arg(k, "NSString").s) x.anim = null; return "0x0"; }],
        ["NSMutableString", "appendString:", 1, (x, v) => { x.s += arg(v, "NSString").s; return "0x0"; }], ["NSString", "length", 0, x => I(x.s.length)], ["Board", "setString:", 1, (x, v) => { x.text = arg(v, "NSString").s; return "0x0"; }],
        ["NSArray", "description", 1, () => P(string("[windows]"))], ["UIView", "recursiveDescription", 1, x => P(string("<" + x.cls + ">"))],
        ["NSObject", "isKindOfClass:", 0, (x, c) => B(kind(x, arg0(c)))], ["NSObject", "release", 0, x => { if (x.freed) throw new Crash("over-release"); x.freed = 1; return "0x0"; }],
        ["NSArray", "count", 0, x => I(x.a.length)], ["NSArray", "objectAtIndex:", 0, (x, i) => { i = Number(i); if (!(i in x.a)) throw new Crash("NSRangeException"); return P(x.a[i]); }],
        ["NSArray", "valueForKey:", 1, (x, k) => { assert.equal(arg(k, "NSString").s, "class"); return P(arr(x.a.map(v => classes[v.cls]))); }], ["NSArray", "containsObject:", 0, (x, o) => B(x.a.includes(get(o)))],
        ["NSArray", "valueForKeyPath:", 1, (x, k) => { assert.equal(arg(k, "NSString").s, "@unionOfArrays.subviews"); return P(arr(x.a.flatMap(v => v.subs))); }],
        ["NSSet", "allObjects", 1, x => P(arr(x.a))],
        ["NSString", "integerValue", 0, x => I(parseInt(x.s) || 0)], ["NSNumber", "integerValue", 0, x => I(x.n)],
        ["NSDecimalNumber", "valueForKey:", 0, (x, k) => { assert.equal(arg(k, "NSString").s, "doubleValue"); return P(num(x.n)); }],
        ["UIApplication", "connectedScenes", 1, x => P(add({ cls: "NSSet", a: x.scenes }))],
        ["UIApplication", "systemApertureControllerForMainDisplay", 1, x => P(x.owner)],
        ["UIDevice", "systemVersion", 1, () => P(string(o.ios || "27.2.1"))],
        ["UIScene", "windows", 1, x => P(arr(x.windows))], ["UIScene", "systemApertureController", 1, x => P(x.owner)],
        ["UIWindow", "rootViewController", 1, x => P(x.root)], ["UIView", "subviews", 1, x => P(arr(x.subs))], ["UIView", "layer", 1, x => P(x.layer)],
        ["UIView", "isHidden", 1, x => B(x.hidden)], ["UIView", "tag", 1, x => I(x.tag)],
        ["UIView", "setHidden:", 1, (x, v) => { x.hidden = !!Number(v); return "0x0"; }], ["UIView", "setTag:", 1, (x, v) => { x.tag = Number(v); return "0x0"; }],
        ["UIView", "setValue:forKey:", 1, (x, v, k) => { assert.equal(arg(k, "NSString").s, "alpha"); x.alpha = arg(v, "NSNumber").n; return "0x0"; }],
        ["UIViewController", "viewIfLoaded", 1, x => o.notLoaded ? "0x0" : P(x.view)], ["UIViewController", "childViewControllers", 1, x => P(arr(x.kids))],
        ["UIViewController", "valueForKey:", 1, ivar], ["SBSystemApertureContainerView", "valueForKey:", 1, ivar], ["Settings", "setContentBorderEnabled:", 1, (x, v) => { x.border = !!Number(v); return "0x0"; }], ["SBSystemApertureController", "valueForKey:", 1, ivar],
        ["CALayer", "valueForKey:", 1, (x, k) => { const s = arg(k, "NSString").s; return s === "renderMode" ? (x.fill === false ? "0x0" : P(string("gainFill"))) : P((x.any || {})[s]); }], ["CALayer", "setValue:forKey:", 1, (x, v, k) => { (x.any = x.any || {})[arg(k, "NSString").s] = get(v || "0x0"); return "0x0"; }], ["CALayer", "removeFromSuperlayer", 1, x => { x.host.subs = x.host.subs.filter(l => l !== x); return "0x0"; }],
        ["CALayer", "addSublayer:", 1, (x, l) => { l = arg(l, "CAGainMapLayer"); l.host = x; (x.subs = x.subs || []).push(l); return "0x0"; }], ["CALayer", "setRenderMode:", 1, (x, m) => { x.mode = m === 0 || m === "0x0" ? null : arg(m, "NSString").s; if (!x.mode) x.fill = false; return "0x0"; }],
        ["CALayer", "valueForKeyPath:", 1, (x, k) => kvc(x, arg(k, "NSString").s)],
        ["CALayer", "setValue:forKeyPath:", 1, (x, v, k) => { const s = arg(k, "NSString").s; kvc(x, s); x.kp[s] = arg(v, "NSNumber").n; return "0x0"; }],
    ];
    const board = add({ cls: "Board", text: null });
    const C = { "CAGainMapLayer layer": () => P(add({ cls: "CAGainMapLayer", kp: { "bounds.size.width": 0, "bounds.size.height": 0, "position.x": 0, "position.y": 0 } })), "NSMutableString string": () => P(add({ cls: "NSMutableString", s: "" })), "UIPasteboard generalPasteboard": () => P(board), "UIWindow allWindowsIncludingInternalWindows:onlyVisibleWindows:": () => P(arr([])),
        "CABasicAnimation animationWithKeyPath:": k => P(add({ cls: "CABasicAnimation", key: arg(k, "NSString").s })), "UIApplication sharedApplication": () => P(app), "UIDevice currentDevice": () => P(device),
        "NSDecimalNumber decimalNumberWithString:": s => { s = arg(s, "NSString").s; assert(/^-?\d+\.\d{4}$/.test(s), s); return P(add({ cls: "NSDecimalNumber", n: parseFloat(s) })); } };
    function arg0(p) { const x = get(p); if (!x || x.cls !== "Class") throw new Crash("not a class"); return x; }
    function ivar(x, k) { const s = arg(k, "NSString").s; if (!x.iv || !(s in x.iv)) throw new Crash("NSUnknownKeyException " + s); return P(x.iv[s]); }
    const find = (x, s) => T.find(t => t[1] === s && kind(x, classes[t[0]]));
    function send(isMain, p, s, a, b) {
        assert.equal(typeof p, "string"); const x = get(p);
        const isNew = !sels.has(isMain + s + (x && x.cls)); sels.add(isMain + s + (x && x.cls));
        stats.rt += isMain ? (isNew ? 24 : 8) : (isNew ? 4 : 1);
        if (!x) return "0x0";
        if (x.freed) throw new Crash("message to freed " + x.s);
        if (x.cls === "Class") {
            if (s === "accessInstanceVariablesDirectly") return B(true);
            const f = C[x.name + " " + s]; if (!f) throw new Crash("+[" + x.name + " " + s + "]"); return loose(isMain, s, f(a, b));
        }
        const t = find(x, s); if (!t) throw new Crash("-[" + x.cls + " " + s + "]");
        if (t[2] && !isMain) throw new Crash("UIKit off the main thread: " + s);
        return loose(isMain, s, t[3](x, a, b));
    }
    // An object returned on the worker thread is not kept alive by anyone.
    function loose(isMain, s, r) { const x = objs.get(r); if (x && !isMain && s !== "objectAtIndex:") x.freed = 1; return r; }
    const run = (values = {}) => {
        logs.length = 0; stats.rt = 0; sels.clear();
        const strings = [], timers = [], prefs = {};
        for (const m of RAW.matchAll(/@param: \w+ \| (\w+) \| [^|]+ \| ([^|\n]*)/g)) prefs[m[1]] = m[2].trim();
        Object.assign(prefs, values);
        const box = { log: m => logs.push(m), r_class: n => { stats.rt += 3; return P(classes[n]); },
            r_pref_str: k => k in prefs ? prefs[k] : "",
            setInterval: f => { timers.push(f); return timers.length; }, clearInterval: i => { timers[i - 1] = null; },
            r_nsstr: s => { stats.rt += 5; const x = string(s); strings.push(x); return x.ptr; },
            r_responds: (p, s) => { stats.rt += 3; const x = get(p); return x && (x.cls === "Class" ? C[x.name + " " + s] : find(x, s)) ? 1 : 0; },
            r_msg2: (p, s, a = 0, b = 0) => send(0, p, s, a, b), r_msg2_main: (p, s, a = 0, b = 0) => send(1, p, s, a, b) };
        if (o.slow) { let t = 0; box.Date = { now: () => t += o.slow }; }
        vm.runInNewContext(compile(RAW, values), box);
        const state = () => { assert(strings.every(s => s.freed), "leaked strings"); return { x: main.layer.kp["sublayerTransform.translation.x"], y: main.layer.kp["sublayerTransform.translation.y"], alpha: bg.alpha,
            shift: black.map(v => v.layer.kp["sublayerTransform.translation.y"]), hid: black.map(v => !!v.layer.anim), fill: black.map(v => v.subs[0].layer.fill !== false), copy: black.map(v => !v.subs[1].layer.anim), own: (curtain.view.layer.subs || []).map(l => [l.mode, l.kp["position.x"], l.kp["position.y"], l.kp["bounds.size.width"]]), scale: top.layer.kp["sublayerTransform.scale.y"], backsHid: [sub, topSub].map(v => !!v.layer.anim), backs: [sub, topSub].map(v => v.layer.kp["sublayerTransform.translation.y"]), back: black.every(v => !v.layer.kp["sublayerTransform.translation.y"] && !v.layer.anim && !v.hidden), clip: board.text, fillHid: !!fill.layer.anim, raised: [raised.alpha, !!raised.layer.anim], siri: (dot.layer.subs || []).map(l => [l.mode, l.kp["position.x"], l.kp["position.y"]]), dotSame: !dot.hidden && dot.alpha === 1 && !dot.layer.anim, borders: [settings.border, !border.layer.anim], log: logs.join("\n"), rt: stats.rt, live: timers.filter(Boolean).length,
            change: v => { logs.length = 0; stats.rt = 0; Object.assign(prefs, v); timers.forEach(f => f && f()); return state(); } }; };
        return state();
    };
    return { run };
}

const near = (a, b) => assert(Math.abs(a - b) < 0.001, a + " != " + b);
const ok = r => { assert.match(r.log, /done in/); assert.doesNotMatch(r.log, /ERROR/); return r; };
const err = (r, re) => { assert.match(r.log, re); assert.doesNotMatch(r.log, /done in/); return r; };
const OFF = { isUseDefault: "false" };
const ALL = { isILook: "true", isHide: "true", isCustomPosition: "true", valueX: "70", valueY: "99", isScalePosition: "true", percent: "0.5", isCustomAlpha: "true", valueAlpha: "0.20", isTransparent: "true" };
const tests = {
    "default setup moves down 6.5 % of the width": () => { const r = ok(world().run()); near(r.y, 25.545); near(r.x, 0); near(r.alpha, 1); assert(r.back); },
    "applying twice does not add up": () => { const w = world(); w.run(); near(ok(w.run()).y, 25.545); },
    "landscape still uses the portrait width": () => near(ok(world({ w: 852, h: 393 }).run()).y, 25.545),
    "custom position, negative and comma decimals": () => { const r = ok(world().run({ ...OFF, isCustomPosition: "true", valueX: "-12,5", valueY: "-30.25" })); near(r.x, -12.5); near(r.y, -30.25); },
    "scale by factor": () => near(ok(world().run({ ...OFF, isScalePosition: "true", percent: "0.1" })).y, 39.3),
    "default settings ignore everything else": () => { const r = ok(world().run({ isUseDefault: "true", ...ALL })); near(r.x, 0); near(r.y, 25.545); near(r.alpha, 1); assert(r.back); assert.match(r.log, /ignored/); },
    "\"i\" look: see-through below the cutouts, without borders": () => { const w = world(), r = ok(w.run({ ...ALL, ...OFF, isILook: "true" })); near(r.x, 0); near(r.y, 44); near(r.alpha, 0.3); assert.deepEqual(r.raised, [0.3, false]); assert(r.fillHid); { const c = ok(w.run({ ...OFF, isILook: "true", islandOpacity: "0.00" })); near(c.alpha, 0); assert.deepEqual(c.raised, [0, true]); } assert.deepEqual(r.shift, [-3000, -3000, -3000]); assert.deepEqual(r.own, [["gainBorderRenderFill", 230, 38.5, 40]]); assert(r.hid.every(Boolean) && r.backsHid.every(Boolean)); assert.deepEqual(r.borders, [false, false]); near(ok(w.run({ ...OFF, isILook: "true", islandOnTop: "true" })).y, 0); near(ok(w.run({ ...OFF, isILook: "true", hideIsland: "true" })).y, -90); assert.deepEqual(ok(world().run()).borders, [true, true]); assert.deepEqual(ok(w.run()).raised, [1, false]); near(ok(w.run({ ...OFF, isCustomAlpha: "true", valueAlpha: "0.30" })).raised[0], 0.3); },
    "cutout methods 1 to 7, one after the other, then off (8 to 10 included)": () => { const w = world(), go = m => ok(w.run({ ...OFF, isHide: "true", cutoutMethod: m })); let r = go("1"); assert.deepEqual(r.shift, [-60, -60, -60]); r = go("2"); assert.deepEqual(r.shift, [-3000, -3000, -3000]); assert(!r.hid.some(Boolean)); r = go("4"); assert(r.hid.every(Boolean)); assert.deepEqual(r.own, [[null, 210, 38.5, 126]]); r = go("5"); assert(!r.hid.some(Boolean)); assert.equal(r.own.length, 1); assert.equal(r.own[0][0], "gainFill"); r = go("6"); assert.equal(r.own.length, 0); near(r.scale, 0.2); near(r.shift[2], (38.3 - 426) * 0.8); r = go("7"); near(r.scale, 1); assert.deepEqual(r.own, [["gainFill", 210, -16.5, 126]]); r = go("3"); assert.deepEqual(r.shift, [0, 0, 0]); assert(!r.fill.some(Boolean) && !r.copy.some(Boolean)); const off = ok(w.run()); assert(off.back && !off.own.length); r = go("9"); assert.deepEqual(r.own, [["gainBorderRenderFill", 230, 38.5, 40]]); assert(r.backsHid.every(Boolean)); r = go("10"); assert.deepEqual(r.own, [["none", 210, 38.5, 126]]); r = go("5"); assert(!r.backsHid.some(Boolean)); assert.equal(go("x").own[0][0], "gainBorderRenderFill"); assert.equal(go("8").own[0][0], "gainBorder"); assert(ok(w.run()).back); },
    "custom wins over scale": () => near(ok(world().run({ ...OFF, isCustomPosition: "true", isScalePosition: "true" })).y, 20),
    "bad and empty text fall back": () => { for (const v of ["", "abc", "1e9", "--4"]) near(ok(world().run({ ...OFF, isCustomPosition: "true", valueY: v })).y, 20); },
    "zero stays zero": () => near(ok(world().run({ ...OFF, isCustomPosition: "true", valueY: "0" })).y, 0),
    "transparent, custom alpha, custom wins": () => { near(world().run({ ...OFF, isTransparent: "true" }).alpha, 0); near(world().run({ ...OFF, isCustomAlpha: "true", valueAlpha: "0.30" }).alpha, 0.3); near(world().run({ ...OFF, isCustomAlpha: "true", isTransparent: "true" }).alpha, 0.6); },
    "the \"i\" stays during Siri, once, and can be switched off": () => { const w = world(), on = { ...OFF, isILook: "true" }; let r = ok(w.run(on)); assert.deepEqual(r.siri, [["gainBorderRenderFill", 230, 38.5]]); assert(r.dotSame); assert.equal(ok(w.run(on)).siri.length, 1); r = ok(w.run({ ...on, siriLook: "false" })); assert.equal(r.siri.length, 0); assert.equal(r.own.length, 1); ok(w.run(on)); assert.equal(ok(w.run()).siri.length, 0); assert.equal(ok(world({ noDot: true }).run(on)).own.length, 1); },
    "everything off restores Apple's look": () => { const w = world(); w.run({ ...OFF, isHide: "true", isTransparent: "true" }); const r = ok(w.run(OFF)); near(r.y, 0); near(r.alpha, 1); assert(r.back); },
    "fallback through SpringBoard": () => near(ok(world({ detached: true }).run()).y, 25.545),
    "fallback through the scene": () => near(ok(world({ detached: true, sceneOwner: true }).run()).y, 25.545),
    "a missing black view is skipped": () => { const r = ok(world({ noHigh: true }).run({ ...OFF, isHide: "true" })); assert.match(r.log, /no highLevelMagiciansCurtainView/); assert.deepEqual(r.shift, [-3000, 0, -3000]); },
    "debug report lands on the clipboard": () => { const r = ok(world().run({ debugReport: "true" })); assert.match(r.clip, /mineland 1[^]*<SBSystemApertureWindow>[^]*all windows/); assert.equal(world().run().clip, null); },
    "classic starts as the transparent island 20 points up": () => { RAW = read("classic.js"); try { const r = ok(world({ w: 420, h: 912 }).run()); near(r.x, 0); near(r.y, -20); near(r.alpha, 0); assert(r.back); assert.equal(r.live, 0); } finally { RAW = read("mineland.js"); } },
    "no timers are left running": () => assert.equal(world().run({ ...OFF, isILook: "true" }).live, 0),
    "island not running": () => err(world({ noIsland: true }).run(), /not running/),
    "class missing": () => err(world({ noClass: true }).run(), /no Dynamic Island code/),
    "unchecked iOS version": () => { err(world({ ios: "28.0" }).run(), /not checked on iOS 28/); err(world({ ios: "26.5" }).run(), /not checked/); },
    "view not loaded": () => err(world({ notLoaded: true }).run(), /not loaded yet/),
    "slow phone stops before the 15 s limit": () => err(world({ slow: 2500 }).run({ ...OFF, isHide: "true" }), /ERROR/),
    "cost": () => { const r = ok(world({ extra: 60 }).run({ ...OFF, isILook: "true" })); console.log(`      about ${r.rt} round trips, ${(r.rt * 0.0069).toFixed(1)} s at 6.9 ms each`); assert(r.rt * 0.0069 < 12.6); },
};
let bad = 0;
for (const [name, fn] of Object.entries(tests)) { try { fn(); console.log("ok    " + name); } catch (e) { bad++; console.log("FAIL  " + name + "\n      " + (e.stack || e)); } }
console.log(bad ? bad + " failed" : Object.keys(tests).length + " passed");
process.exit(bad ? 1 : 0);
