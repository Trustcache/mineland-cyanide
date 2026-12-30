// mineland.js - mineland for Cyanide (QuickLoader / repo tweak)
//
// Port of the jailbreak tweak "mineland" 2.1 by 34306 (Huy Nguyen) and
// Duy Tran Khanh: https://github.com/34306/mineland (MIT, see LICENSE).
//
// The original hooks SpringBoard methods. Cyanide scripts cannot hook; they can
// only send Objective-C messages. So this script finds the live Dynamic Island
// objects and changes the same properties once. Nothing is written to disk: a
// respring undoes everything.
//
// Options. The first two are presets: each one ignores every option below it.
// @param: switch | isUseDefault | Default Settings (ignores all below) | true
// @param: switch | isILook | "i" Look (uses only Cutout Method) | false
// @param: text | cutoutMethod | Cutout Method (1, 2, 3 or 4) | 1
// @param: switch | isHide | Hide Black Pill when not used | false
// @param: switch | isCustomPosition | Custom Position | false
// @param: text | valueX | Offset X (points) | 0
// @param: text | valueY | Offset Y (points) | 20
// @param: switch | isScalePosition | Position by Screen Size | false
// @param: text | percent | Screen Size Factor | 0.065
// @param: switch | isCustomAlpha | Custom Alpha | false
// @param: slider | valueAlpha | Alpha | 0.60 | 0.0-1.0
// @param: switch | isTransparent | Dynamic Island Transparent | false
// @param: switch | debugReport | Copy Debug Report (then paste it) | false

(function () {
    "use strict";

    var VERSION = "1.4.0";

    // The engine stops a script after 15 s. Stop optional work well before.
    var TIME_BUDGET_MS = 11000;
    var MAX_CONTROLLERS = 24;
    // The display itself draws the black pill, from CAGainMapLayers. When none is
    // on screen it seems to fall back to a black pill of its own, so hiding them
    // all brings the pill back. These variables point to the "curtains" that hold
    // the pill at its original place (present in SpringBoard on all of iOS 27).
    var ISLAND_CURTAINS = ["magiciansCurtainView", "highLevelMagiciansCurtainView"];
    var CURTAIN_CURTAINS = ["curtainView"];
    var JUST_ABOVE = -60;    // the pill ends 57 points from the top
    var FAR_ABOVE = -3000;

    // "i" look: the island goes up and becomes transparent, as on a jailbreak.
    var I_LOOK_OFFSET = -20;

    var startedAt = Date.now();

    // ---------------------------------------------------------------- helpers

    function say(text) { log("[mineland] " + text); }

    function isPtr(v) {
        // Class and object pointers are always above 4 GB on arm64.
        return typeof v === "string" && parseInt(v, 16) >= 0x100000000;
    }

    function toInt(v) {
        var n = parseInt(v, 16);
        return isFinite(n) ? n : 0;
    }

    // A BOOL result only fills the low byte of the returned register.
    function toBool(v) {
        var hex = String(v).replace(/^0x/, "");
        return (parseInt(hex.slice(-2), 16) || 0) !== 0;
    }

    function timeLeft() { return Date.now() - startedAt < TIME_BUDGET_MS; }

    // Worker thread. Only for results that need nobody to keep them alive:
    // numbers, BOOLs and array elements. Nothing retains an object returned
    // here, so SpringBoard may free it before the next call.
    function call(obj, sel, a, b) {
        return isPtr(obj) ? r_msg2(obj, sel, a || 0, b || 0) : "0x0";
    }

    // Main thread: everything in UIKit and Core Animation, and every call that
    // returns an object. Cyanide keeps the objects returned here alive.
    function ui(obj, sel, a, b) {
        return isPtr(obj) ? r_msg2_main(obj, sel, a || 0, b || 0) : "0x0";
    }

    function has(obj, sel) { return isPtr(obj) && !!r_responds(obj, sel); }

    function uiIfHas(obj, sel) { return has(obj, sel) ? ui(obj, sel) : "0x0"; }

    function isKind(obj, cls) {
        return isPtr(obj) && isPtr(cls) && toBool(call(obj, "isKindOfClass:", cls));
    }

    function each(array, limit, fn) {
        var n = Math.min(toInt(call(array, "count")), limit);
        for (var i = 0; i < n && timeLeft(); i++) {
            var item = call(array, "objectAtIndex:", i);
            if (isPtr(item)) fn(item);
        }
    }

    function addOnce(list, item) {
        if (isPtr(item) && list.indexOf(item) < 0) list.push(item);
    }

    // NSString constants, made once and released at the end.
    var strings = {};
    function str(text) {
        if (!strings[text]) strings[text] = r_nsstr(text);
        return strings[text];
    }
    function releaseStrings() {
        for (var text in strings) {
            if (isPtr(strings[text])) call(strings[text], "release");
        }
        strings = {};
    }

    // The bridge cannot pass a CGFloat, but it can pass an NSNumber object.
    // valueForKey:"doubleValue" turns the NSDecimalNumber into a plain NSNumber.
    function number(value) {
        var dec = ui(r_class("NSDecimalNumber"), "decimalNumberWithString:", str(value.toFixed(4)));
        var num = ui(dec, "valueForKey:", str("doubleValue"));
        return isPtr(num) ? num : dec;
    }

    // Accepts "0.065" and "0,065". Falls back when the field is empty or wrong.
    function parseNumber(value, fallback, lo, hi, name) {
        var text = String(value).replace(",", ".").trim();
        var n = /^[+-]?(\d+\.?\d*|\.\d+)$/.test(text) ? parseFloat(text) : NaN;
        if (!isFinite(n)) {
            say(name + " \"" + value + "\" is not a number; using " + fallback + ".");
            return fallback;
        }
        var clamped = Math.min(hi, Math.max(lo, n));
        if (clamped !== n) say(name + " " + n + " is out of range; using " + clamped + ".");
        return clamped;
    }

    // ---------------------------------------------------------------- options

    function on(value) { return value === true || value === "true"; }

    var METHOD = (typeof cutoutMethod === "undefined") ? 1 : parseInt(cutoutMethod, 10);
    if (!(METHOD >= 1 && METHOD <= 4)) METHOD = 1;

    // The presets come first and use none of the other options, so nothing set
    // earlier can mix with them.
    function readOptions() {
        var none = { useDefault: false, iLook: false, hide: false, customPos: false, x: "0", y: "20",
                     scalePos: false, percent: "0.065", customAlpha: false, alpha: 0.6, transparent: false };
        if (typeof isUseDefault === "undefined" || on(isUseDefault)) {
            none.useDefault = true;
            return none;
        }
        none.method = METHOD;
        if (typeof isILook !== "undefined" && on(isILook)) {
            none.iLook = true;
            none.hide = true;
            none.transparent = true;
            return none;
        }
        return {
            useDefault:  false,
            iLook:       false,
            hide:        on(isHide),
            method:      METHOD,
            customPos:   on(isCustomPosition),
            x:           valueX,
            y:           valueY,
            scalePos:    on(isScalePosition),
            percent:     percent,
            customAlpha: on(isCustomAlpha),
            alpha:       valueAlpha,
            transparent: on(isTransparent)
        };
    }
    var opt = readOptions();

    // Same precedence as the original: default setup, custom position, scale.
    function wantedOffset(screenWidth) {
        if (opt.useDefault) return { x: 0, y: screenWidth * 0.065, why: "default setup" };
        if (opt.iLook) return { x: 0, y: I_LOOK_OFFSET, why: "\"i\" look" };
        if (opt.customPos) {
            return {
                x: parseNumber(opt.x, 0, -500, 500, "Offset X"),
                y: parseNumber(opt.y, 20, -1000, 1000, "Offset Y"),
                why: "custom position"
            };
        }
        if (opt.scalePos) {
            var p = parseNumber(opt.percent, 0.065, -1, 1, "Screen size factor");
            return { x: 0, y: screenWidth * p, why: "screen size x " + p };
        }
        return { x: 0, y: 0, why: "Apple's position" };
    }

    // Same precedence as the original: custom alpha, transparent, opaque.
    function wantedAlpha() {
        if (opt.customAlpha) return parseNumber(opt.alpha, 0.6, 0, 1, "Alpha");
        return opt.transparent ? 0 : 1;
    }

    // ------------------------------------------------- finding the live island

    var app = "0x0";

    function sceneList() { return ui(ui(app, "connectedScenes"), "allObjects"); }

    function findWindows(scenes) {
        var windowClass = r_class("SBSystemApertureWindow");
        var sceneClasses = [r_class("SBSystemApertureWindowScene"),
                            r_class("SBSystemApertureCurtainWindowScene")];
        var found = [];
        each(scenes, 48, function (scene) {
            if (!isKind(scene, sceneClasses[0]) && !isKind(scene, sceneClasses[1])) return;
            each(uiIfHas(scene, "windows"), 8, function (win) {
                if (isKind(win, windowClass)) addOnce(found, win);
            });
        });
        return found;
    }

    // Returns the island's controllers and adds the curtain's to curtains.
    function findControllers(windows, scenes, controllerClass, curtains) {
        var curtainClass = r_class("SBSystemApertureCurtainViewController");
        var found = [];
        var queue = [];
        var seen = 0;
        windows.forEach(function (win) { addOnce(queue, ui(win, "rootViewController")); });
        while (queue.length && seen < MAX_CONTROLLERS && timeLeft()) {
            var vc = queue.shift();
            seen++;
            if (isKind(vc, controllerClass)) { addOnce(found, vc); continue; }
            if (isKind(vc, curtainClass)) { addOnce(curtains, vc); continue; }
            each(ui(vc, "childViewControllers"), 8, function (child) { addOnce(queue, child); });
        }
        if (found.length) return found;

        // Fallback: ask SpringBoard for the object that owns the island.
        var ownerClass = r_class("SBSystemApertureController");
        var owners = [];
        addOnce(owners, uiIfHas(app, "systemApertureControllerForMainDisplay"));
        if (!owners.length) {
            each(scenes, 48, function (scene) {
                addOnce(owners, uiIfHas(scene, "systemApertureController"));
            });
        }
        owners.forEach(function (owner) {
            if (!isKind(owner, ownerClass)) return;
            var vc = readVariable(owner, ownerClass, "systemApertureViewController");
            if (isKind(vc, controllerClass)) addOnce(found, vc);
        });
        return found;
    }

    // Reads a private variable with key-value coding. The names used here exist
    // in SpringBoard on every iOS version this script allows (27.0 to 27.3).
    function readVariable(obj, cls, key) {
        if (!toBool(call(cls, "accessInstanceVariablesDirectly"))) return "0x0";
        return ui(obj, "valueForKey:", str(key));
    }

    // ---------------------------------------------------------------- changes

    // The original adds the offset to the view's frame. Here the same shift is
    // stored on the layer as an absolute value, so applying twice never adds up
    // and a layout pass that resets the frame does not lose it.
    function applyOffset(layer, offset) {
        ui(layer, "setValue:forKeyPath:", number(offset.x), str("sublayerTransform.translation.x"));
        ui(layer, "setValue:forKeyPath:", number(offset.y), str("sublayerTransform.translation.y"));
        var now = ui(layer, "valueForKeyPath:", str("sublayerTransform.translation.y"));
        // integerValue drops the fraction; its low 32 bits are enough here.
        var got = parseInt(String(call(now, "integerValue")).slice(-8).replace(/^0x/, ""), 16) | 0;
        return isPtr(now) && Math.abs(got - offset.y) <= 1.01;
    }

    // Portrait width in points, like [UIScreen mainScreen].bounds.size.width.
    function screenWidthFrom(layer) {
        var w = toInt(call(ui(layer, "valueForKeyPath:", str("bounds.size.width")), "integerValue"));
        var h = toInt(call(ui(layer, "valueForKeyPath:", str("bounds.size.height")), "integerValue"));
        var width = Math.min(w, h);
        return width >= 300 && width <= 1100 ? width : 0;
    }

    function applyAlpha(controller, controllerClass, alpha) {
        var background = readVariable(controller, controllerClass, "containerBackgroundParent");
        if (!isKind(background, r_class("UIView"))) return false;
        ui(background, "setValue:forKey:", number(alpha), str("alpha"));
        return true;
    }

    // iOS shows its black views again whenever it lays the island out, and a
    // script cannot hook that. So nothing that iOS sets itself is changed:
    // the contents are shifted off the screen the same way the island is moved,
    // and an animation that never ends keeps the view hidden as well.
    function hideAnimation() {
        var anim = ui(r_class("CABasicAnimation"), "animationWithKeyPath:", str("hidden"));
        if (!isPtr(anim)) return "0x0";
        var yes = number(1);
        ui(anim, "setFromValue:", yes);
        ui(anim, "setToValue:", yes);
        ui(anim, "setValue:forKey:", number(1000000), str("duration"));
        ui(anim, "setRemovedOnCompletion:", 0);
        return anim;
    }

    // A layer of the display's own kind that draws nothing (renderMode nil), so
    // that the display does not fall back to its default pill.
    function addEmptyPill(host, width) {
        var pill = ui(r_class("CAGainMapLayer"), "layer");
        if (!isPtr(pill)) { say("no CAGainMapLayer"); return; }
        ui(pill, "setRenderMode:", 0);
        [["bounds.size.width", 126], ["bounds.size.height", 37], ["position.x", width / 2], ["position.y", 38.5]]
            .forEach(function (p) { ui(pill, "setValue:forKeyPath:", number(p[1]), str(p[0])); });
        ui(host, "addSublayer:", pill);
        say("added an empty pill");
    }

    // Deals with the curtains by one of four methods, or gives them back to iOS.
    // Every method sets the whole state, so another one can follow directly.
    function applyHide(controllers, curtains, controllerClass) {
        var viewClass = r_class("UIView");
        var curtainClass = r_class("SBSystemApertureCurtainViewController");
        var gainClass = r_class("_SBGainMapView");
        var views = [];
        function collect(owners, cls, keys) {
            owners.forEach(function (owner) {
                keys.forEach(function (key) {
                    var view = readVariable(owner, cls, key);
                    if (!isKind(view, viewClass)) { say("no " + key); return; }
                    if (views.indexOf(view) < 0) views.push(view);
                });
            });
        }
        collect(controllers, controllerClass, ISLAND_CURTAINS);
        collect(curtains, curtainClass, CURTAIN_CURTAINS);

        var method = opt.hide ? opt.method : 0;
        var shift = number(method === 1 ? JUST_ABOVE : method === 2 || method === 4 ? FAR_ABOVE : 0);
        var anim = method >= 3 ? hideAnimation() : "0x0";
        var changed = 0;
        views.forEach(function (view) {
            var layer = ui(view, "layer");
            ui(layer, "setValue:forKeyPath:", shift, str("sublayerTransform.translation.y"));
            if (method === 4) ui(layer, "addAnimation:forKey:", anim, str("mineland.hide"));
            else ui(layer, "removeAnimationForKey:", str("mineland.hide"));
            if (method === 3) {
                // The pill stays, but draws nothing; its plain black copy is hidden.
                each(ui(view, "subviews"), 6, function (sub) {
                    var subLayer = ui(sub, "layer");
                    if (isKind(sub, gainClass)) { ui(subLayer, "setRenderMode:", 0); changed++; }
                    else ui(subLayer, "addAnimation:forKey:", anim, str("mineland.hide"));
                });
            }
        });
        if (method === 4) curtains.slice(0, 1).forEach(function (curtain) {
            var host = ui(ui(curtain, "viewIfLoaded"), "layer");
            addEmptyPill(host, screenWidthFrom(host) || 420);
        });
        if (method) say("cutout method " + method + " on " + views.length + " curtain(s)" + (method === 3 ? ", " + changed + " pill(s) emptied" : ""));
        return views.length;
    }

    // Puts a description of the island's views on the clipboard.
    function copyReport(windows) {
        var text = ui(r_class("NSMutableString"), "string");
        function add(string) { if (isPtr(string)) ui(text, "appendString:", string); }
        add(str("mineland " + VERSION + " " + JSON.stringify(opt) + "\n"));
        windows.forEach(function (win) {
            add(str("\n== island window\n"));
            if (has(win, "recursiveDescription")) add(ui(win, "recursiveDescription"));
        });
        var windowClass = r_class("UIWindow");
        if (has(windowClass, "allWindowsIncludingInternalWindows:onlyVisibleWindows:")) {
            add(str("\n== all windows\n"));
            add(ui(ui(windowClass, "allWindowsIncludingInternalWindows:onlyVisibleWindows:", 1, 0), "description"));
        }
        ui(ui(r_class("UIPasteboard"), "generalPasteboard"), "setString:", text);
        say("debug report copied, " + toInt(call(text, "length")) + " characters. Paste it to share it.");
    }

    // -------------------------------------------------------------------- run

    function run() {
        var controllerClass = r_class("SBSystemApertureViewController");
        if (!isPtr(controllerClass)) {
            throw new Error("this iOS version has no Dynamic Island code; nothing changed");
        }
        var systemVersion = ui(ui(r_class("UIDevice"), "currentDevice"), "systemVersion");
        var major = toInt(call(systemVersion, "integerValue"));
        if (major !== 27) {
            throw new Error("not checked on iOS " + major + "; nothing changed");
        }

        app = ui(r_class("UIApplication"), "sharedApplication");
        var scenes = sceneList();
        var windows = findWindows(scenes);
        var curtains = [];
        var controllers = findControllers(windows, scenes, controllerClass, curtains);
        if (!controllers.length) {
            throw new Error("the Dynamic Island is not running. On an iPhone with a notch, turn on " +
                            "Dynamic Island under MobileGestalt first, then respring and apply again");
        }

        if (opt.useDefault) say("using Default Settings, all other options are ignored");
        else if (opt.iLook) say("using the \"i\" look, all other options are ignored");

        var problems = [];
        var alpha = wantedAlpha();
        var moved = 0;
        controllers.forEach(function (controller) {
            var layer = ui(ui(controller, "viewIfLoaded"), "layer");
            if (!isPtr(layer)) return;
            var width = opt.useDefault || (opt.scalePos && !opt.customPos) ? screenWidthFrom(layer) : 1;
            if (!width) { problems.push("could not read the screen width, position not changed"); return; }
            var offset = wantedOffset(width);
            if (applyOffset(layer, offset)) {
                moved++;
                say("position: x " + offset.x.toFixed(1) + ", y " + offset.y.toFixed(1) + " (" + offset.why + ")");
            } else {
                problems.push("the new position did not stick");
            }
            if (applyAlpha(controller, controllerClass, alpha)) say("background alpha: " + alpha.toFixed(2));
            else problems.push("background view not found, alpha not changed");
        });
        if (!moved && !problems.length) problems.push("the island's view is not loaded yet, apply again");

        var black = applyHide(controllers, curtains, controllerClass);
        if (opt.hide && !black) problems.push("no curtains found, black pill unchanged");
        if (opt.hide && !curtains.length) problems.push("the curtain was not found");
        if (typeof debugReport !== "undefined" && on(debugReport)) copyReport(windows);

        if (problems.length) throw new Error(problems.join("; "));
        say("done in " + (Date.now() - startedAt) + " ms. Respring to undo.");
    }

    // Cyanide reports a script as applied even when it throws, so the log line
    // is what tells success ("done in ...") from failure ("ERROR: ...").
    // It runs once and starts no timers: a running script would keep Cyanide
    // connected to SpringBoard, which makes the phone stutter.
    say("v" + VERSION + " starting");
    try {
        run();
    } catch (error) {
        say("ERROR: " + error.message + ".");
    } finally {
        releaseStrings();
    }
})();
