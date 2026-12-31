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
    for (const n of ["NSArray", "NSSet", "NSString", "NSNumber", "UIApplication", "UIDevice", "CABasicAnimation", "UIColor", "Board", "UIPasteboard", "UIView", "UIViewController", "UIScene", "CALayer", "SBSystemApertureController"]) cls(n, "NSObject");
    cls("NSDecimalNumber", "NSNumber"); cls("NSMutableString", "NSString"); cls("CAGainMapLayer", "CALayer"); cls("Settings", "NSObject"); cls("SBSystemApertureContainerView", "UIView"); cls("UIWindow", "UIView"); cls("SAUIElementView", "UIView"); cls("Proxy", "NSObject"); cls("NSBundle", "NSObject"); cls("UIImage", "NSObject"); cls("NSData", "NSObject"); cls("NSValue", "NSObject"); cls("CAFilter", "NSObject"); cls("UIImageView", "UIView"); cls("UIImageAsset", "NSObject"); cls("_UIImageContent", "NSObject"); if (!o.noCI) cls("CIColor", "NSObject"); const proxy = { color: null }; cls("SBRecordingIndicatorWindow", "UIWindow"); cls("SBStatusBarWindow", "UIWindow"); cls("SBSystemApertureWindow", "UIWindow");
    cls("SBSystemApertureWindowScene", "UIScene"); cls("SBSystemApertureCurtainWindowScene", "UIScene");
    cls("Shim", "UIViewController"); if (!o.oldSiri) cls("SBAssistantIslandStageController", "NSObject"); for (const n of ["NSNotificationCenter", "NSNotification", "NSMutableDictionary", "NSExpression", "NSInvocation", "NSMethodSignature"]) cls(n, "NSObject"); cls("NSMutableData", "NSData"); cls("NSMutableArray", "NSArray"); const center = add({ cls: "NSNotificationCenter", seen: [] }); cls("SBSystemApertureCurtainViewController", "UIViewController");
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
    const border = view("UIView"), fill = view("UIView"), shadow = view("UIView"), settings = add({ cls: "Settings", border: true, width: num(3) });
    const pic = (n, c) => add({ cls: "UIImage", asset: add({ cls: "UIImageAsset", n }), content: add({ cls: "_UIImageContent", s: c }) });
    const shared = pic("elementContentTransitionShadow", "black"), own = o.ownPicture ? pic("elementContentTransitionShadow", "black") : shared, art = pic("cover", "art");
    const shade = view("UIImageView", [], { image: own }), cover = view("UIImageView", [], { image: art }), bare = view("UIImageView", [], { image: null });
    const element = view("SAUIElementView");
    const rotating = view("UIView", o.idle ? [] : [view("UIView", [element, bare, cover, shade])]);
    const line = view("UIView"), group = view("UIView", [view("UIView"), line, view("UIView")]); line.parent = group;
    if (ap) Object.assign(ap.iv, { settings, orderedContainerViews: arr([view("SBSystemApertureContainerView", [], { iv: { rotatingContentView: rotating, contentBorderView: border, blobEnablingBlackFillView: fill, darkBkgKeyLineView: line, subBackgroundGroupingView: group, elevatedGainMapView: null, gainMapView: view("UIView"), shadowView: shadow } }), view("SBSystemApertureContainerView", [], { iv: { rotatingContentView: null, contentBorderView: null, blobEnablingBlackFillView: null, darkBkgKeyLineView: null, subBackgroundGroupingView: null, elevatedGainMapView: null, gainMapView: null, shadowView: null } })]) });
    const shim = vc("Shim", view("UIView", [main]), ap && !o.detached ? [ap] : []);
    const curtain = vc("SBSystemApertureCurtainViewController", view("UIView", [top]), [], { curtainView: top, highLevelSubBackgroundParent: topSub, highLevelBackgroundParent: raised });
    const owner = add({ cls: "SBSystemApertureController", iv: { systemApertureViewController: ap } });
    const scenes = o.noIsland ? [] : [
        add({ cls: "SBSystemApertureWindowScene", windows: [win(shim, [shim.view])], owner: o.sceneOwner ? owner : null }),
        add({ cls: "SBSystemApertureCurtainWindowScene", windows: [win(curtain, [curtain.view])] })];
    const dot = view("SBRecordingIndicatorWindow"), barWindow = view("SBStatusBarWindow");
    scenes.unshift(add({ cls: "UIScene", windows: [...Array.from({ length: 5 }, () => view("UIWindow")), ...(o.noDot ? [] : [dot]), barWindow, view("UIWindow")] }));
    const app = add({ cls: "UIApplication", scenes, owner: o.detached && !o.sceneOwner ? owner : null });
    const device = add({ cls: "UIDevice" });

    const get = p => { if (p === "0x0") return null; const x = objs.get(p); if (!x) throw new Crash("bad pointer " + p); return x; };
    const P = x => x ? x.ptr : "0x0", B = b => "0xdeadbeef000000" + (b ? "01" : "00"); // garbage above the BOOL
    const I = n => "0x" + BigInt.asUintN(64, BigInt(Math.trunc(n))).toString(16);
    const arg = (p, c) => { const x = get(p); if (!x || !kind(x, classes[c])) throw new Crash("argument is not " + c); if (x.freed) throw new Crash("freed argument"); return x; };
    const kvc = (x, k) => { const r = x.kp && x.kp[k]; if (r === undefined) throw new Crash("NSUnknownKeyException " + k); return P(num(r)); };
    // [class, selector, main thread needed, implementation]
    const T = [
        ["CABasicAnimation", "setFromValue:", 0, (x, v) => { if (get(v).cls === "NSNotification") return "0x0"; x.from = get(v).cls === "UIColor" ? get(v).s : arg(v, "NSNumber").n; return "0x0"; }], ["CABasicAnimation", "setToValue:", 0, (x, v) => { x.to = get(v).cls === "UIColor" ? get(v).s : arg(v, "NSNumber").n; return "0x0"; }],
        ["CABasicAnimation", "setValue:forKey:", 1, (x, v, k) => { assert.equal(arg(k, "NSString").s, "duration"); x.duration = arg(v, "NSNumber").n; return "0x0"; }], ["CABasicAnimation", "setFillMode:", 0, (x, v) => { x.fill = arg(v, "NSString").s; return "0x0"; }], ["CABasicAnimation", "setRemovedOnCompletion:", 0, (x, v) => { x.stay = !Number(v); return "0x0"; }],
        ["CALayer", "addAnimation:forKey:", 1, (x, a, k) => { a = arg(a, "CABasicAnimation"); if (a.key === "backgroundColor") { assert.equal(arg(k, "NSString").s, "mineland.clear"); assert(a.from === a.to && a.fill === "forwards" && a.stay); x.clear = a.to; return "0x0"; } assert(a.key === "hidden" && a.from === 1 && a.to === 1 && a.duration === undefined && a.fill === "forwards" && a.stay); x.anim = arg(k, "NSString").s; return "0x0"; }],
        ["CALayer", "removeAnimationForKey:", 1, (x, k) => { k = arg(k, "NSString").s; if (k === "mineland.clear") x.clear = null; if (x.anim === k) x.anim = null; return "0x0"; }], ["UIView", "superview", 1, x => P(x.parent)], ["UIView", "insertSubview:atIndex:", 1, (x, v, i) => { v = arg(v, "UIView"); v.parent.subs = v.parent.subs.filter(s => s !== v); v.parent = x; x.subs.splice(Number(i), 0, v); stats.ring = stats.rt; return "0x0"; }],
        ["NSMutableString", "appendString:", 1, (x, v) => { x.s += arg(v, "NSString").s; return "0x0"; }], ["NSString", "length", 0, x => I(x.s.length)], ["Board", "setString:", 1, (x, v) => { x.text = arg(v, "NSString").s; return "0x0"; }],
        ["NSArray", "description", 1, () => P(string("[windows]"))], ["UIView", "recursiveDescription", 1, x => P(string("<" + x.cls + ">"))],
        ["NSObject", "isKindOfClass:", 0, (x, c) => B(kind(x, arg0(c)))], ["NSObject", "release", 0, x => { if (x.freed) throw new Crash("over-release"); x.freed = 1; return "0x0"; }],
        ["NSArray", "count", 0, x => I(x.a.length)], ["NSArray", "objectAtIndex:", 0, (x, i) => { i = Number(i); if (!(i in x.a)) throw new Crash("NSRangeException"); return P(x.a[i]); }],
        ["NSArray", "valueForKey:", 1, (x, k) => { assert.equal(arg(k, "NSString").s, "class"); return P(arr(x.a.map(v => classes[v.cls]))); }], ["NSArray", "containsObject:", 0, (x, o) => B(x.a.includes(get(o)))],
        ["NSArray", "valueForKeyPath:", 1, (x, k) => { assert.equal(arg(k, "NSString").s, "@unionOfArrays.subviews"); return P(arr(x.a.flatMap(v => v.subs))); }],
        ["NSMutableArray", "addObject:", 0, (x, v) => { assert(get(v)); x.a.push(get(v)); return "0x0"; }], ["NSMutableDictionary", "setObject:forKey:", 0, (x, v, k) => { arg(v, "NSNumber"); arg(k, "NSString"); return "0x0"; }], ["NSMutableData", "mutableBytes", 1, x => P(add({ cls: "NSData" }))], ["NSObject", "methodSignatureForSelector:", 1, () => P(add({ cls: "NSMethodSignature" }))], ["NSInvocation", "setTarget:", 0, (x, v) => { x.target = get(v); assert(x.target); return "0x0"; }], ["NSInvocation", "setSelector:", 0, (x, v) => { x.sel = v; return "0x0"; }], ["NSInvocation", "setArgument:atIndex:", 0, (x, v, i) => { assert(Number(v) > 0x100000000 && Number(i) >= 2); return "0x0"; }], ["NSNotificationCenter", "addObserver:selector:name:object:", 1, (x, v) => { x.seen.push(get(v).cls); return "0x0"; }], ["NSNotificationCenter", "removeObserver:", 1, (x, v) => { const i = x.seen.indexOf(get(v).cls); assert(i >= 0); x.seen.splice(i, 1); return "0x0"; }], ["NSSet", "allObjects", 1, x => P(arr(x.a))],
        ["NSString", "integerValue", 0, x => I(parseInt(x.s) || 0)], ["NSNumber", "integerValue", 0, x => I(x.n)],
        ["NSDecimalNumber", "valueForKey:", 0, (x, k) => { assert.equal(arg(k, "NSString").s, "doubleValue"); return P(num(x.n)); }],
        ["UIApplication", "connectedScenes", 1, x => P(add({ cls: "NSSet", a: x.scenes }))],
        ["UIApplication", "systemApertureControllerForMainDisplay", 1, x => P(x.owner)],
        ["UIDevice", "systemVersion", 1, () => P(string(o.ios || "27.2.1"))],
        ["UIScene", "windows", 1, x => P(arr(x.windows))], ["UIScene", "systemApertureController", 1, x => P(x.owner)],
        ["UIWindow", "rootViewController", 1, x => P(x.root)], ["UIView", "subviews", 1, x => P(arr(x.subs))], ["UIView", "layer", 1, x => P(x.layer)],
        ["UIView", "isHidden", 1, x => B(x.hidden)], ["UIView", "tag", 1, x => I(x.tag)],
        ["UIView", "setHidden:", 1, (x, v) => { x.hidden = !!Number(v); return "0x0"; }], ["UIView", "setTag:", 1, (x, v) => { x.tag = Number(v); return "0x0"; }],
        ["UIView", "setValue:forKey:", 1, (x, v, k) => { k = arg(k, "NSString").s; assert(k === "alpha" || k === "borderWidth"); if (k === "alpha") x.alpha = arg(v, "NSNumber").n; else (x.kv = x.kv || {}).borderWidth = arg(v, "NSNumber").n; return "0x0"; }],
        ["UIViewController", "viewIfLoaded", 1, x => o.notLoaded ? "0x0" : P(x.view)], ["UIViewController", "childViewControllers", 1, x => P(arr(x.kids))],
        ["UIViewController", "valueForKey:", 1, ivar], ["SBSystemApertureContainerView", "valueForKey:", 1, ivar], ["NSData", "initWithBase64EncodedString:options:", 1, (x, b) => { x.raw = Buffer.from(arg(b, "NSString").s, "base64"); return P(x); }], ["NSData", "bytes", 1, x => P(add({ cls: "NSData", raw: x.raw }))], ["CAFilter", "setValue:forKey:", 0, (x, v, k) => { assert.equal(arg(k, "NSString").s, "inputColorMatrix"); x.m = arg(v, "NSValue").m; return "0x0"; }], ["CALayer", "setFilters:", 1, (x, a) => { x.filters = Number(a) ? arg(a, "NSArray").a : null; return "0x0"; }],
        ["UIImageView", "image", 1, x => P(x.image)], ["UIImage", "imageAsset", 1, x => P(x.asset)], ["UIImageAsset", "assetName", 1, x => P(string(x.n))], ["NSString", "isEqualToString:", 0, (x, y) => B(x.s === arg(y, "NSString").s)],
        ["UIImage", "valueForKey:", 1, (x, k) => { assert.equal(arg(k, "NSString").s, "content"); return P(x.content); }], ["UIImage", "setValue:forKey:", 1, (x, v, k) => { assert.equal(arg(k, "NSString").s, "content"); x.content = arg(v, "_UIImageContent"); return "0x0"; }], ["Settings", "valueForKey:", 1, (x, k) => { assert.equal(arg(k, "NSString").s, "contentBorderWidth"); return P(x.width); }], ["Settings", "setValue:forKey:", 1, (x, v, k) => { assert.equal(arg(k, "NSString").s, "contentBorderWidth"); x.width = arg(v, "NSNumber"); return "0x0"; }], ["CALayer", "setBorderColor:", 1, (x, c) => { x.line = arg(c, "UIColor").s; return "0x0"; }], ["Settings", "setContentBorderEnabled:", 1, (x, v) => { x.border = !!Number(v); return "0x0"; }], ["SBSystemApertureController", "valueForKey:", 1, ivar],
        ["CALayer", "valueForKey:", 1, (x, k) => { const s = arg(k, "NSString").s; return s === "renderMode" ? (x.fill === false ? "0x0" : P(string("gainFill"))) : P((x.any || {})[s]); }], ["CALayer", "setValue:forKey:", 1, (x, v, k) => { (x.any = x.any || {})[arg(k, "NSString").s] = get(v || "0x0"); return "0x0"; }], ["CALayer", "removeFromSuperlayer", 1, x => { x.host.subs = x.host.subs.filter(l => l !== x); return "0x0"; }],
        ["Proxy", "setBackgroundColor:", 1, (x, c) => { proxy.color = Number(c) ? arg(c, "UIColor").s : null; return "0x0"; }], ["UIColor", "CGColor", 1, x => P(x)], ["SAUIElementView", "setBackgroundColor:", 1, (x, c) => { x.bg = Number(c) ? arg(c, "UIColor").s : null; return "0x0"; }], ["NSBundle", "load", 1, x => { cls("CIColor", "NSObject"); return B(1); }],
        ["CALayer", "addSublayer:", 1, (x, l) => { l = arg(l, "CAGainMapLayer"); l.host = x; (x.subs = x.subs || []).push(l); return "0x0"; }], ["CALayer", "setRenderMode:", 1, (x, m) => { x.mode = m === 0 || m === "0x0" ? null : arg(m, "NSString").s; if (!x.mode) x.fill = false; return "0x0"; }],
        ["CALayer", "valueForKeyPath:", 1, (x, k) => kvc(x, arg(k, "NSString").s)],
        ["CALayer", "setValue:forKeyPath:", 1, (x, v, k) => { const s = arg(k, "NSString").s, n = arg(v, "NSNumber").n; if (s === "sublayerTransform.scale") { x.kp[s + ".x"] = x.kp[s + ".y"] = n; return "0x0"; } kvc(x, s); x.kp[s] = n; return "0x0"; }],
    ];
    const board = add({ cls: "Board", text: null });
    const C = { "SBAssistantIslandStageController instancesRespondToSelector:": () => B(true), "NSNotificationCenter defaultCenter": () => P(center), "NSMutableDictionary dictionary": () => P(add({ cls: "NSMutableDictionary" })), "NSNotification notificationWithName:object:": () => P(add({ cls: "NSNotification" })), "NSExpression expressionWithFormat:argumentArray:": k => { arg(k, "NSString"); return P(add({ cls: "NSExpression" })); }, "NSMutableData dataWithLength:": n => { assert.equal(n, 8); return P(add({ cls: "NSMutableData" })); }, "NSInvocation invocationWithMethodSignature:": k => { arg(k, "NSMethodSignature"); return P(add({ cls: "NSInvocation" })); }, "NSMutableArray array": () => P(add({ cls: "NSMutableArray", a: [] })), "CABasicAnimation animation": () => P(add({ cls: "CABasicAnimation" })), "UIColor blackColor": () => P(add({ cls: "UIColor", s: "black" })), "NSData alloc": () => P(add({ cls: "NSData" })), "NSArray arrayWithObject:": x => P(arr([get(x)])), "CAFilter filterWithType:": n => { assert.equal(arg(n, "NSString").s, "colorMatrix"); return P(add({ cls: "CAFilter" })); },
        "NSValue valueWithBytes:objCType:": (b, y) => { assert.equal(get(y).raw.toString("latin1"), "{CAColorMatrix=" + "f".repeat(20) + "}\0"); const m = get(b).raw; assert.equal(m.length, 80); return P(add({ cls: "NSValue", m: Array.from({ length: 20 }, (_, i) => m.readFloatLE(i * 4)) })); }, "NSNumber numberWithInteger:": n => { assert(Number.isInteger(Number(n)) && Number(n) >= 0); return P(num(Number(n))); }, "NSBundle bundleForClass:": () => P(add({ cls: "NSBundle" })), "UIImage new": () => P(add({ cls: "UIImage", content: add({ cls: "_UIImageContent", s: "empty" }) })), "UIImage imageNamed:inBundle:withConfiguration:": (n, b) => { arg(b, "NSBundle"); return arg(n, "NSString").s === "elementContentTransitionShadow" ? P(shared) : "0x0"; }, "SAUIElementView appearance": () => P(add({ cls: "Proxy" })), "NSBundle bundleWithPath:": k => { assert.match(arg(k, "NSString").s, /CoreImage/); return P(add({ cls: "NSBundle" })); },
        "CIColor colorWithString:": k => { k = arg(k, "NSString").s; const n = k.split(" ").map(Number); assert(n.length === 4 && n.every(v => v >= 0 && v <= 1)); return P(add({ cls: "CIColor", s: n[0] ? "grey " + (n[0] * 3).toFixed(2) + " " + n[3] : n[3] })); }, "UIColor colorWithCIColor:": c => P(add({ cls: "UIColor", s: arg(c, "CIColor").s })), "UIColor colorWithCGColor:": c => P(add({ cls: "UIColor", s: arg(c, "UIColor").s })), "CAGainMapLayer layer": () => P(add({ cls: "CAGainMapLayer", kp: { "bounds.size.width": 0, "bounds.size.height": 0, "position.x": 0, "position.y": 0 } })), "NSMutableString string": () => P(add({ cls: "NSMutableString", s: "" })), "UIPasteboard generalPasteboard": () => P(board), "UIWindow allWindowsIncludingInternalWindows:onlyVisibleWindows:": () => P(arr([])),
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
    const run = (values = {}, script = "") => {
        logs.length = 0; stats.rt = 0; sels.clear();
        const strings = [], timers = [], prefs = {};
        for (const m of RAW.matchAll(/@param: \w+ \| (\w+) \| [^|]+ \| ([^|\n]*)/g)) prefs[m[1]] = m[2].trim();
        Object.assign(prefs, values);
        const box = { log: m => logs.push(m), r_class: n => { stats.rt += 3; return P(classes[n]); },
            r_pref_str: k => k in prefs ? prefs[k] : "",
            setInterval: f => { timers.push(f); return timers.length; }, clearInterval: i => { timers[i - 1] = null; },
            r_nsstr: s => { stats.rt += 5; const x = string(s); strings.push(x); return x.ptr; },
            r_sel: s => { stats.rt += 1; return "0x1f00" + Buffer.from(s).toString("hex").slice(-6).padStart(6, "0"); }, r_responds: (p, s) => { stats.rt += 3; const x = get(p); return x && (x.cls === "Class" ? C[x.name + " " + s] : find(x, s)) ? 1 : 0; },
            r_msg2: (p, s, a = 0, b = 0) => send(0, p, s, a, b), r_msg2_main: (p, s, a = 0, b = 0) => send(1, p, s, a, b) };
        if (o.slow) { let t = 0; box.Date = { now: () => t += o.slow }; }
        vm.runInNewContext(script || compile(RAW, values), box);
        const state = () => { assert(strings.every(s => s.freed), "leaked strings"); return { x: main.layer.kp["sublayerTransform.translation.x"], y: main.layer.kp["sublayerTransform.translation.y"], alpha: bg.alpha,
            shift: black.map(v => v.layer.kp["sublayerTransform.translation.y"]), hid: black.map(v => !!v.layer.anim), fill: black.map(v => v.subs[0].layer.fill !== false), copy: black.map(v => !v.subs[1].layer.anim), own: (curtain.view.layer.subs || []).map(l => [l.mode, l.kp["position.x"], l.kp["position.y"], l.kp["bounds.size.width"]]), scale: top.layer.kp["sublayerTransform.scale.y"], backsHid: [sub, topSub].map(v => !!v.layer.anim), backs: [sub, topSub].map(v => v.layer.kp["sublayerTransform.translation.y"]), back: black.every(v => !v.layer.kp["sublayerTransform.translation.y"] && !v.layer.anim && !v.hidden), clip: board.text, size: main.layer.kp["sublayerTransform.scale.y"], bar: (barWindow.layer.subs || []).map(l => [l.mode, l.kp["position.x"], l.kp["position.y"]]), search: [...center.seen, !!(main.layer.any && main.layer.any.minelandSearch)], tint: proxy.color, live2: element.bg ?? null, fillHid: !!fill.layer.anim, key: { parent: line.parent === group ? "group" : line.parent.cls === "SBSystemApertureContainerView" ? "container" : "?", index: line.parent.subs.indexOf(line), width: line.layer.any && line.layer.any.borderWidth ? line.layer.any.borderWidth.n : 0, line: line.layer.line || null, clear: line.layer.clear ?? null }, filter: rotating.layer.filters ? rotating.layer.filters[0].m.slice(15).join() : "", picture: [shared.content.s, own.content.s, art.content.s, !!shade.layer.anim, !!cover.layer.anim], raised: [raised.alpha, !!raised.layer.anim], siri: (dot.layer.subs || []).map(l => [l.mode, l.kp["position.x"], l.kp["position.y"]]), dotSame: !dot.hidden && dot.alpha === 1 && !dot.layer.anim, borders: [settings.border, !border.layer.anim], log: logs.join("\n"), rt: stats.rt, ringAt: stats.ring || 0, live: timers.filter(Boolean).length,
            change: v => { logs.length = 0; stats.rt = 0; Object.assign(prefs, v); timers.forEach(f => f && f()); return state(); } }; };
        return state();
    };
    return { run };
}

const near = (a, b) => assert(Math.abs(a - b) < 0.001, a + " != " + b);
const ok = r => { assert.match(r.log, /done in/); assert.doesNotMatch(r.log, /ERROR/); return r; };
const err = (r, re) => { assert.match(r.log, re); assert.doesNotMatch(r.log, /done in/); return r; };
const pillMove = r => 456 + r.size * (38.33 - 456) + r.y - 38.33;
const START = JSON.stringify((({ log, rt, ringAt, live, ...r }) => r)(world().run({}, "log('done in 0')")));
const same = r => { const { log, rt, ringAt, live, ...rest } = r; assert.equal(JSON.stringify(rest), START); };
const classic = (name, fn) => { RAW = read("classic.js"); try { fn(); } finally { RAW = read("mineland.js"); } };
const C = { isUseDefault: "false", isCustomPosition: "false", isTransparent: "false" };
const tests = {
    "the \"i\" look, as in 1.9.0": () => { const r = ok(world().run({ blackToClear: "false" })); near(r.x, 0); near(pillMove(r), 44); near(r.alpha, 0); assert.deepEqual(r.raised, [0, true]); assert.equal(r.tint, 0.3); assert.deepEqual(r.shift, [-3000, -3000, -3000]); assert(r.hid.every(Boolean) && r.backsHid.every(Boolean)); assert.deepEqual(r.own, [["gainBorderRenderFill", 230, 38.5, 40]]); assert.deepEqual(r.borders, [false, false]); assert(r.fillHid && r.dotSame); },
    "island on top, disabled, clear, black": () => { const w = world(), p = { blackToClear: "false" }; near(pillMove(ok(w.run({ ...p, islandOnTop: "true" }))), 0); let r = ok(w.run({ ...p, hideIsland: "true", islandOnTop: "true" })); near(pillMove(r), -3000); assert.equal(r.tint, null); assert.equal(ok(w.run({ ...p, islandOpacity: "0.00" })).tint, null); assert.equal(ok(w.run({ ...p, islandOpacity: "1.00" })).tint, 1); },
    "outline": () => { const w = world(), on = { islandOutline: "true" }, off = { parent: "group", index: 1, width: 0, line: null, clear: null }; let r = ok(w.run({ islandOpacity: "0.00" })); assert.deepEqual(r.borders, [false, false]); assert.deepEqual(r.key, off); for (let i = 0; i < 2; i++) { r = ok(w.run(on)); assert.deepEqual(r.key, { parent: "container", index: 0, width: 1.67, line: "grey 3.00 1", clear: 0.857 }); assert.deepEqual(r.borders, [false, false]); } r = ok(w.run({ ...on, islandOpacity: "0.00" })); assert.deepEqual(r.key, { parent: "container", index: 0, width: 1.67, line: "grey 3.00 1", clear: 0 }); assert.equal(r.live2, null); r = ok(w.run({ ...on, blackToClear: "false" })); assert.equal(r.key.clear, 0); assert.equal(r.live2, 0.3); assert.equal(ok(w.run({ ...on, hideIsland: "true" })).key.parent, "group"); ok(w.run(on)); r = ok(w.run({ ...on, isEnabled: "false" })); assert.deepEqual({ ...r.key, line: null }, off); assert.deepEqual(r.borders, [true, true]); },
    "CoreImage not loaded yet": () => assert.equal(ok(world({ noCI: true }).run({ blackToClear: "false" })).tint, 0.3),
    "without black to clear, the black picture is left out": () => { const w = world(), p = { blackToClear: "false" }, A = ["black", "black", "art", false, false], E = ["empty", "empty", "art", true, false]; assert.deepEqual(ok(w.run(p)).picture, E); assert.deepEqual(ok(w.run(p)).picture, E); assert.deepEqual(ok(w.run()).picture, A); ok(w.run(p)); assert.deepEqual(ok(w.run({ isEnabled: "false" })).picture, A); { const q = ok(world({ ownPicture: true }).run(p)).picture; assert.equal(q[1], "empty"); assert(q[3]); } assert.deepEqual(ok(world({ idle: true }).run(p)).picture, ["empty", "empty", "art", false, false]); },
    "black to clear": () => { const w = world(), plain = { blackToClear: "false" }; ok(w.run(plain)); const r = ok(w.run({ islandOpacity: "0.15" })); assert.equal(r.filter, "1,1,1,0,0"); assert.equal(r.tint, 0.15); assert.equal(r.live2, 0.15); assert.deepEqual(r.key, { parent: "container", index: 0, width: 0, line: null, clear: 0.429 }); { const h = ok(world().run({ islandOpacity: "0.80" })); assert.equal(h.tint, "grey 0.69 1"); assert.equal(h.key.clear, 1); } near(r.alpha, 0); assert.deepEqual(r.picture, ["black", "black", "art", false, false]); assert.equal(ok(w.run(plain)).filter, ""); ok(w.run()); assert.equal(ok(w.run({ isEnabled: "false" })).filter, ""); assert.equal(ok(world().run({ islandOpacity: "0.00" })).tint, null); },
    "search leaves at once": () => { const w = world(), on = ["CABasicAnimation", "NSInvocation", true]; assert.deepEqual(ok(w.run()).search, on); assert.deepEqual(ok(w.run()).search, on); assert.deepEqual(ok(w.run({ isEnabled: "false" })).search, [false]); assert.deepEqual(ok(world({ oldSiri: true }).run()).search, [false]); },
    "applying again changes nothing": () => { const w = world(), a = ok(w.run()), b = ok(w.run()); assert.equal(JSON.stringify({ ...a, rt: 0, log: 0 }), JSON.stringify({ ...b, rt: 0, log: 0 })); },
    "Enabled off gives the untouched island back": () => { for (const v of [{}, { islandOpacity: "0.00" }, { hideIsland: "true" }, { islandOnTop: "true" }]) { const w = world(); ok(w.run(v)); same(ok(w.run({ ...v, isEnabled: "false" }))); } same(ok(world().run({ isEnabled: "false" }))); },
    "fallback through SpringBoard": () => near(pillMove(ok(world({ detached: true }).run())), 44),
    "fallback through the scene": () => near(pillMove(ok(world({ detached: true, sceneOwner: true }).run())), 44),
    "a missing black view is skipped": () => { const r = ok(world({ noHigh: true }).run()); assert.match(r.log, /no highLevelMagiciansCurtainView/); assert.deepEqual(r.shift, [-3000, 0, -3000]); },
    "no timers are left running": () => assert.equal(world().run().live, 0),
    "island not running": () => err(world({ noIsland: true }).run(), /not running/),
    "class missing": () => err(world({ noClass: true }).run(), /no Dynamic Island code/),
    "view not loaded": () => err(world({ notLoaded: true }).run(), /not loaded yet/),
    "slow phone stops before the 15 s limit": () => err(world({ slow: 2500 }).run(), /ERROR/),
    "cost": () => { const w = world({ extra: 60 }); for (const v of [{}, { islandOutline: "true" }, { isEnabled: "false" }]) { const r = ok(w.run(v)); console.log(`      about ${r.rt} round trips, ${(r.rt * 0.0069).toFixed(1)} s at 6.9 ms each`); assert(r.rt * 0.0069 < 17.5); /* what does not fit is skipped */ assert(r.ringAt * 0.0069 < 11.5); console.log(`      ring after ${(r.ringAt * 0.0069).toFixed(1)} s`); } },
    "classic: starts transparent, 20 points up": () => classic("", () => { const r = ok(world({ w: 420, h: 912 }).run()); near(r.x, 0); near(r.y, -20); near(r.alpha, 0); assert(r.back); assert.equal(r.live, 0); }),
    "classic: position, scale, alpha": () => classic("", () => { near(ok(world().run({ ...C, isUseDefault: "true" })).y, 25.545); const r = ok(world().run({ ...C, isCustomPosition: "true", valueX: "-12,5", valueY: "-30.25" })); near(r.x, -12.5); near(r.y, -30.25); near(ok(world().run({ ...C, isScalePosition: "true", percent: "0.1" })).y, 39.3); near(ok(world().run({ ...C, isCustomAlpha: "true", valueAlpha: "0.30" })).alpha, 0.3); }),
};
let bad = 0;
for (const [name, fn] of Object.entries(tests)) { try { fn(); console.log("ok    " + name); } catch (e) { bad++; console.log("FAIL  " + name + "\n      " + (e.stack || e)); } }
console.log(bad ? bad + " failed" : Object.keys(tests).length + " passed");
process.exit(bad ? 1 : 0);
