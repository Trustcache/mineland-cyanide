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
// Options. The first two are new, the rest are the original's:
// @param: switch | liveSettings | Live Settings (keeps Cyanide running) | true
// @param: switch | isILook | "i" Look (show both cutouts) | false
// @param: switch | isUseDefault | Use Default Setup (off = custom) | true
// @param: switch | isHide | Hide Black Pill when not used | false
// @param: switch | isCustomPosition | Custom Position | false
// @param: text | valueX | Offset X (points) | 0
// @param: text | valueY | Offset Y (points) | 20
// @param: switch | isScalePosition | Position by Screen Size | false
// @param: text | percent | Screen Size Factor | 0.065
// @param: switch | isCustomAlpha | Custom Alpha | false
// @param: slider | valueAlpha | Alpha | 0.60 | 0.0-1.0
// @param: switch | isTransparent | Dynamic Island Transparent | false

(function () {
    "use strict";

    var VERSION = "1.2.0";

    // The engine stops a script after 15 s. Stop optional work well before.
    var TIME_BUDGET_MS = 11000;
    var MAX_VIEWS = 400;
    var MAX_LEVELS = 14;
    var MAX_CONTROLLERS = 24;
    // Marks the views this script hid, so only those are shown again.
    var HIDDEN_TAG = 34306;

    // "i" look: the cutouts of the iPhone Air end about 57 points from the top
    // and the island starts at 20, so 44 puts it clear below them.
    var I_LOOK_OFFSET = 44;
    var LIVE_CHECK_MS = 1000;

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

    // Read from Cyanide's saved settings, not from the variables it injects:
    // those are fixed when the script starts, these follow every change.
    var DEFAULTS = {
        liveSettings: "true", isILook: "false", isUseDefault: "true", isHide: "false",
        isCustomPosition: "false", valueX: "0", valueY: "20", isScalePosition: "false",
        percent: "0.065", isCustomAlpha: "false", valueAlpha: "0.60", isTransparent: "false"
    };
    var opt = null;

    function readSettings() {
        var values = {};
        for (var key in DEFAULTS) {
            var text = String(r_pref_str(key) || "").trim();
            values[key] = text === "" ? DEFAULTS[key] : text;
        }
        return values;
    }

    function useSettings(values) {
        function on(key) { return /^(true|yes|1)$/i.test(values[key]); }
        var iLook = on("isILook");
        opt = {
            live:        on("liveSettings"),
            iLook:       iLook,
            useDefault:  on("isUseDefault") && !iLook,
            hide:        on("isHide") || iLook,
            customPos:   on("isCustomPosition"),
            x:           values.valueX,
            y:           values.valueY,
            scalePos:    on("isScalePosition") && !iLook,
            percent:     values.percent,
            customAlpha: on("isCustomAlpha"),
            alpha:       values.valueAlpha,
            transparent: on("isTransparent")
        };
    }

    // Same precedence as the original: default setup, custom position, scale.
    function wantedOffset(screenWidth) {
        if (opt.useDefault) return { x: 0, y: screenWidth * 0.065, why: "default setup" };
        if (opt.customPos) {
            return {
                x: parseNumber(opt.x, 0, -500, 500, "Offset X"),
                y: parseNumber(opt.y, 20, -1000, 1000, "Offset Y"),
                why: "custom position"
            };
        }
        if (opt.iLook) return { x: 0, y: I_LOOK_OFFSET, why: "\"i\" look" };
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

    function findControllers(windows, scenes, controllerClass) {
        var found = [];
        var queue = [];
        var seen = 0;
        windows.forEach(function (win) { addOnce(queue, ui(win, "rootViewController")); });
        while (queue.length && seen < MAX_CONTROLLERS && timeLeft()) {
            var vc = queue.shift();
            seen++;
            if (isKind(vc, controllerClass)) { addOnce(found, vc); continue; }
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
    // in SpringBoard on every iOS version this script allows (17.0 to 27.3).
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

    // iOS switches the pill back on whenever it lays the island out again, and a
    // script cannot hook that. An animation that never ends overrides the value
    // iOS sets, so the pill stays hidden until the animation is removed.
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

    // UIKit sends this to every pill view that iOS creates later.
    function hideFutureOnes(pillClass, hidden) {
        ui(ui(pillClass, "appearance"), "setHidden:", hidden ? 1 : 0);
    }

    // Hides (or shows again) every _SBGainMapView: the black pill itself.
    function applyHide(windows) {
        var pillClass = r_class("_SBGainMapView");
        var result = { found: 0, changed: 0, complete: true };
        if (!isPtr(pillClass) || !windows.length) return result;

        var checked = 0;
        var anim = opt.hide ? hideAnimation() : "0x0";
        windows.forEach(function (win) {
            var level = ui(win, "subviews");
            for (var depth = 0; depth < MAX_LEVELS; depth++) {
                if (!timeLeft()) { result.complete = false; return; }
                var count = toInt(call(level, "count"));
                if (!count) return;
                if (checked + count > MAX_VIEWS) { result.complete = false; return; }
                checked += count;
                each(level, count, function (view) {
                    if (!isKind(view, pillClass)) return;
                    result.found++;
                    var hidden = toBool(ui(view, "isHidden"));
                    var ours = toInt(ui(view, "tag")) === HIDDEN_TAG;
                    if (opt.hide) {
                        // Ours again after iOS showed it, or for the first time.
                        if (!hidden) {
                            ui(view, "setTag:", HIDDEN_TAG);
                            ui(view, "setHidden:", 1);
                            result.changed++;
                        }
                        if (!hidden || ours) {
                            ui(ui(view, "layer"), "addAnimation:forKey:", anim, str("mineland.hide"));
                        }
                    } else if (ours) {
                        ui(ui(view, "layer"), "removeAnimationForKey:", str("mineland.hide"));
                        ui(view, "setHidden:", 0);
                        ui(view, "setTag:", 0);
                        result.changed++;
                    }
                });
                // All subviews of this level, in one main-thread call.
                level = ui(level, "valueForKeyPath:", str("@unionOfArrays.subviews"));
            }
            result.complete = false;
        });
        if (opt.hide && result.found) hideFutureOnes(pillClass, true);
        else if (!opt.hide && result.changed) hideFutureOnes(pillClass, false);
        return result;
    }

    // -------------------------------------------------------------------- run

    function run() {
        var controllerClass = r_class("SBSystemApertureViewController");
        if (!isPtr(controllerClass)) {
            throw new Error("this iOS version has no Dynamic Island code; nothing changed");
        }
        var systemVersion = ui(ui(r_class("UIDevice"), "currentDevice"), "systemVersion");
        var major = toInt(call(systemVersion, "integerValue"));
        if (major < 17 || major > 27) {
            throw new Error("not checked on iOS " + major + "; nothing changed");
        }

        app = ui(r_class("UIApplication"), "sharedApplication");
        var scenes = sceneList();
        var windows = findWindows(scenes);
        var controllers = findControllers(windows, scenes, controllerClass);
        if (!controllers.length) {
            throw new Error("the Dynamic Island is not running. On an iPhone with a notch, turn on " +
                            "Dynamic Island under MobileGestalt first, then respring and apply again");
        }

        if (opt.useDefault && (opt.customPos || opt.scalePos)) {
            say("NOTE: Use Default Setup is on, so the custom position is ignored. Turn it off to use yours.");
        }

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

        var hide = applyHide(windows);
        if (opt.hide && !hide.found) problems.push("black pill view not found, nothing hidden");
        else if (hide.changed) say((opt.hide ? "hid " : "showed ") + hide.changed + " pill view(s)");
        if (!hide.complete) problems.push("the search for the pill was cut short");

        if (problems.length) throw new Error(problems.join("; "));
        say("done in " + (Date.now() - startedAt) + " ms. Respring to undo.");
    }

    // Cyanide reports a script as applied even when it throws, so the log line
    // is what tells success ("done in ...") from failure ("ERROR: ...").
    function apply(values) {
        startedAt = Date.now();
        useSettings(values);
        try {
            run();
        } catch (error) {
            say("ERROR: " + error.message + ".");
        } finally {
            releaseStrings();
        }
    }

    // Cyanide saves a changed option but does not run an installed repo tweak
    // again. So look at the saved settings every second (this reads Cyanide's
    // own preferences and does not touch SpringBoard) and apply a change.
    function watch(current) {
        var timer = setInterval(function () {
            var values = readSettings();
            var text = JSON.stringify(values);
            if (text === current) return;
            current = text;
            say("settings changed, applying");
            apply(values);
            if (!opt.live) {
                clearInterval(timer);
                say("Live Settings is off. The island stays as it is; run the tweak again for new changes.");
            }
        }, LIVE_CHECK_MS);
        say("Live Settings is on: option changes apply within a second or two while Cyanide is running.");
    }

    say("v" + VERSION + " starting");
    var first = readSettings();
    apply(first);
    if (opt.live) watch(JSON.stringify(first));
})();
