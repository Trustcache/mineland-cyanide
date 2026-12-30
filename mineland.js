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
// Options. Default Settings ignores all others; "i" Look uses only the "i" ones.
// @param: switch | isUseDefault | Default Settings | true
// @param: switch | isILook | "i" Look | false
// @param: slider | islandOpacity | "i": Opacity | 0.30 | 0.0-1.0
// @param: switch | islandOnTop | "i": Island on Top | false
// @param: switch | hideIsland | "i": Hide Island | false
// @param: switch | siriLook | "i": Keep in Siri | true
// @param: text | cutoutMethod | "i": Method | 9
// @param: switch | isHide | Hide Black Pill | false
// @param: switch | isTransparent | Transparent | false
// @param: switch | isCustomAlpha | Custom Opacity | false
// @param: slider | valueAlpha | Opacity | 0.60 | 0.0-1.0
// @param: switch | isCustomPosition | Custom Position | false
// @param: text | valueX | Position X | 0
// @param: text | valueY | Position Y | 20
// @param: switch | isScalePosition | Auto Position | false
// @param: text | percent | Auto Position Factor | 0.065
// @param: switch | debugReport | Debug Report | false

(function () {
    "use strict";

    var VERSION = "1.9.0";

    // The engine stops a script after 15 s. Stop optional work well before.
    var TIME_BUDGET_MS = 12000;
    var MAX_CONTROLLERS = 24;
    // CAGainMapLayers tell the display what to do around the camera cutouts. Mode
    // "gainFill" (the idle island) makes it draw its built-in black pill at a
    // fixed place, wherever the layer is; it does the same when there is no such
    // layer. While the island is in use iOS uses the "gainBorder" modes, which
    // leave the area between the cutouts alone. So methods 8 to 10 hide every
    // layer of iOS and leave one of our own in another mode.
    // These variables point to the "curtains" that hold iOS's pill at its
    // original place (present in SpringBoard on all of iOS 27).
    var ISLAND_CURTAINS = ["magiciansCurtainView", "highLevelMagiciansCurtainView"];
    var BLACK_SHAPES = ["blobEnablingBlackFillView", "elevatedGainMapView", "gainMapView", "contentBorderView"];
    var CURTAIN_CURTAINS = ["curtainView"];
    var JUST_ABOVE = -60;    // the pill ends 57 points from the top
    var FAR_ABOVE = -3000;

    // Centre of the long cutout of the iPhone Air, in points.
    var HOLE_X = 230, HOLE_Y = 38.5;
    var SHRINK = 0.2;

    // "i" look: the island stays around the cutouts, goes below them, or off the screen.
    var I_LOOK_BELOW = 44, I_LOOK_AWAY = -90;

    var startedAt = Date.now();

    // ---------------------------------------------------------------- helpers

    function say(text) { log("[mineland] " + text); }

    function isPtr(v) {
        // Class and object pointers are always above 4 GB on arm64.
        return typeof v === "string" && parseInt(v, 16) >= 0x100000000;
    }

    var classes = {};
    function cls(name) {
        if (!(name in classes)) classes[name] = r_class(name);
        return classes[name];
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
    var numbers = {};
    function number(value) {
        var text = value.toFixed(4);
        if (numbers[text]) return numbers[text];
        var dec = ui(cls("NSDecimalNumber"), "decimalNumberWithString:", str(text));
        var num = ui(dec, "valueForKey:", str("doubleValue"));
        numbers[text] = isPtr(num) ? num : dec;
        return numbers[text];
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

    var METHOD = (typeof cutoutMethod === "undefined") ? 9 : parseInt(cutoutMethod, 10);
    if (!(METHOD >= 1 && METHOD <= 10)) METHOD = 9;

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
            none.onTop = typeof islandOnTop !== "undefined" && on(islandOnTop);
            none.siri = typeof siriLook === "undefined" || on(siriLook);
            none.away = typeof hideIsland !== "undefined" && on(hideIsland);
            none.hide = true;
            none.customAlpha = !none.away;
            none.alpha = typeof islandOpacity === "undefined" ? 0.3 : islandOpacity;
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
        if (opt.iLook) return { x: 0, y: opt.away ? I_LOOK_AWAY : opt.onTop ? 0 : I_LOOK_BELOW, why: "\"i\" look" };
        if (opt.customPos) {
            return {
                x: parseNumber(opt.x, 0, -500, 500, "Position X"),
                y: parseNumber(opt.y, 20, -1000, 1000, "Position Y"),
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
        var windowClass = cls("SBSystemApertureWindow");
        var sceneClasses = [cls("SBSystemApertureWindowScene"),
                            cls("SBSystemApertureCurtainWindowScene")];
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
        var curtainClass = cls("SBSystemApertureCurtainViewController");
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
        var ownerClass = cls("SBSystemApertureController");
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
    var readable = {};
    function readVariable(obj, cls, key) {
        if (!(cls in readable)) readable[cls] = toBool(call(cls, "accessInstanceVariablesDirectly"));
        if (!readable[cls]) return "0x0";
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
        if (!isKind(background, cls("UIView"))) return false;
        ui(background, "setValue:forKey:", number(alpha), str("alpha"));
        return true;
    }

    // While Siri is open, iOS draws the island's background in a second place.
    function applyRaisedAlpha(curtains, alpha) {
        var curtainClass = cls("SBSystemApertureCurtainViewController");
        curtains.forEach(function (curtain) {
            var background = readVariable(curtain, curtainClass, "highLevelBackgroundParent");
            if (!isKind(background, cls("UIView"))) { say("no raised background"); return; }
            ui(background, "setValue:forKey:", number(alpha), str("alpha"));
            var layer = ui(background, "layer");
            if (alpha === 0) ui(layer, "addAnimation:forKey:", hideAnimation(), str("mineland.hide"));
            else ui(layer, "removeAnimationForKey:", str("mineland.hide"));
            say("raised background alpha: " + alpha.toFixed(2));
        });
    }

    // iOS shows its black views again whenever it lays the island out, and a
    // script cannot hook that. So nothing that iOS sets itself is changed:
    // the contents are shifted off the screen the same way the island is moved,
    // and a finished animation whose value stays keeps the view hidden as well.
    var hidden = null;
    function hideAnimation() {
        if (!hidden) hidden = newHideAnimation();
        return hidden;
    }
    function newHideAnimation() {
        var anim = ui(cls("CABasicAnimation"), "animationWithKeyPath:", str("hidden"));
        if (!isPtr(anim)) return "0x0";
        var yes = number(1);
        ui(anim, "setFromValue:", yes);
        ui(anim, "setToValue:", yes);
        // Over after a quarter of a second, but its last value stays. An animation that keeps running
        // could make the system redraw all the time and cost battery.
        ui(anim, "setFillMode:", str("forwards"));
        ui(anim, "setRemovedOnCompletion:", 0);
        return anim;
    }

    // A pill of our own. It is remembered on its host layer, so that the next run
    // replaces it instead of adding another one.
    function setOwnPill(host, mode, x, y, w, h) {
        var label = !w ? "" : METHOD === 8 ? "gainBorder" : METHOD === 9 ? "gainBorderRenderFill" : METHOD === 10 ? "none" : METHOD === 4 ? "no mode" : "as iOS";
        var key = str("minelandPill");
        var old = ui(host, "valueForKey:", key);
        if (isPtr(old)) { ui(old, "removeFromSuperlayer"); ui(host, "setValue:forKey:", 0, key); }
        if (!w) return;
        var pill = ui(cls("CAGainMapLayer"), "layer");
        if (!isPtr(pill)) { say("no CAGainMapLayer"); return; }
        ui(pill, "setRenderMode:", mode);
        [["bounds.size.width", w], ["bounds.size.height", h], ["position.x", x], ["position.y", y]]
            .forEach(function (p) { ui(pill, "setValue:forKeyPath:", number(p[1]), str(p[0])); });
        ui(host, "addSublayer:", pill);
        ui(host, "setValue:forKey:", pill, key);
        say("own pill (" + label + ") " + w + " x " + h + " at " + x + ", " + y);
    }

    // The mode in which iOS's own pill paints, taken from that pill.
    function paintingMode(curtain, gainClass) {
        var mode = "0x0";
        each(ui(curtain, "subviews"), 6, function (sub) {
            if (!isPtr(mode) && isKind(sub, gainClass)) mode = ui(ui(sub, "layer"), "valueForKey:", str("renderMode"));
        });
        if (isPtr(mode)) return mode;
        say("iOS's pill has no mode, using gainFill");
        return str("gainFill");
    }

    function setScale(layer, scale) {
        ui(layer, "setValue:forKeyPath:", number(scale), str("sublayerTransform.scale.x"));
        ui(layer, "setValue:forKeyPath:", number(scale), str("sublayerTransform.scale.y"));
    }

    // Deals with the curtains by one of ten methods, or gives them back to iOS.
    // Every method sets the whole state, so another one can follow directly.
    function applyHide(controllers, curtains, controllerClass) {
        var viewClass = cls("UIView");
        var curtainClass = cls("SBSystemApertureCurtainViewController");
        var gainClass = cls("_SBGainMapView");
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
        var shift = number(method === 1 ? JUST_ABOVE : method === 0 || method === 3 ? 0 : FAR_ABOVE);
        var anim = method === 3 || method === 4 || method >= 8 ? hideAnimation() : "0x0";
        var changed = 0;
        views.forEach(function (view) {
            var layer = ui(view, "layer");
            ui(layer, "setValue:forKeyPath:", shift, str("sublayerTransform.translation.y"));
            if (method === 4 || method >= 8) ui(layer, "addAnimation:forKey:", anim, str("mineland.hide"));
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
        curtains.forEach(function (curtain) {
            var host = ui(ui(curtain, "viewIfLoaded"), "layer");
            var top = readVariable(curtain, curtainClass, "curtainView");
            if (!isPtr(host) || !isKind(top, viewClass)) return;
            var topLayer = ui(top, "layer");
            if (method === 6 || method === 7 || !method) setScale(topLayer, method === 6 ? SHRINK : 1);
            if (method === 6) {
                // Shrinks towards the middle of the pill, wherever its view is centred.
                var height = toInt(call(ui(topLayer, "valueForKeyPath:", str("bounds.size.height")), "integerValue"));
                var down = height > 100 ? (38.3 - height / 2) * (1 - SHRINK) : 0;
                ui(topLayer, "setValue:forKeyPath:", number(down), str("sublayerTransform.translation.y"));
                say("shrunk iOS's pill, view height " + height);
            }
            if (method === 4) setOwnPill(host, "0x0", 210, 38.5, 126, 37);
            else if (method === 5) setOwnPill(host, paintingMode(top, gainClass), HOLE_X, HOLE_Y, 40, 16);
            else if (method === 7) setOwnPill(host, paintingMode(top, gainClass), 210, -16.5, 126, 37);
            else if (method === 8) setOwnPill(host, str("gainBorder"), 210, 38.5, 126, 37);
            else if (method === 9) setOwnPill(host, str("gainBorderRenderFill"), HOLE_X, HOLE_Y, 40, 16);
            else if (method === 10) setOwnPill(host, str("none"), 210, 38.5, 126, 37);
            else setOwnPill(host, "0x0", 0, 0, 0, 0);
        });

        // The black shape behind a transparent island that is in use.
        var backs = [];
        controllers.forEach(function (c) { addOnce(backs, readVariable(c, controllerClass, "containerSubBackgroundParent")); });
        curtains.forEach(function (c) { addOnce(backs, readVariable(c, curtainClass, "highLevelSubBackgroundParent")); });
        var clear = method >= 5 && wantedAlpha() === 0;
        backs.forEach(function (back) {
            if (!isKind(back, viewClass)) return;
            var backLayer = ui(back, "layer");
            ui(backLayer, "setValue:forKeyPath:", number(clear || method >= 8 ? FAR_ABOVE : 0), str("sublayerTransform.translation.y"));
            // Its idle pill is in "gainFill" mode too.
            if (method >= 8) ui(backLayer, "addAnimation:forKey:", anim, str("mineland.hide"));
            else ui(backLayer, "removeAnimationForKey:", str("mineland.hide"));
        });
        if (method) say("cutout method " + method + " on " + views.length + " curtain(s)" + (method === 3 ? ", " + changed + " pill(s) emptied" : ""));
        return views.length;
    }

    // The black outline that iOS draws around the island's content. A transparent
    // island does not need it. The setting covers islands that iOS creates later.
    function hideBlackShapes(controllers, controllerClass) {
        var containerClass = cls("SBSystemApertureContainerView");
        var done = 0;
        controllers.forEach(function (controller) {
            var settings = readVariable(controller, controllerClass, "settings");
            if (has(settings, "setContentBorderEnabled:")) { ui(settings, "setContentBorderEnabled:", 0); say("content border switched off"); }
            else say("no content border setting");
            // Black shapes that iOS shows for a moment when the island empties,
            // and while Siri is open. The background itself is not one of them.
            var containers = readVariable(controller, controllerClass, "orderedContainerViews");
            if (!has(containers, "objectAtIndex:")) return;
            var list = [];
            each(containers, 4, function (container) { if (isKind(container, containerClass)) list.push(container); });
            BLACK_SHAPES.forEach(function (key) {
                list.forEach(function (container) {
                    if (!timeLeft()) return;
                    var shape = readVariable(container, containerClass, key);
                    if (!isKind(shape, cls("UIView"))) return;
                    ui(ui(shape, "layer"), "addAnimation:forKey:", hideAnimation(), str("mineland.hide"));
                    done++;
                });
            });
        });
        if (done) say("hid " + done + " black shape(s)");
    }

    // Siri covers the windows of the island, and the display then fills its pill
    // again. The window of the camera and microphone dot stays above Siri, so it
    // gets a second pill. Nothing that iOS put there is changed.
    function applySiri(scenes) {
        var windowClass = cls("SBRecordingIndicatorWindow");
        if (!isPtr(windowClass)) { say("no window above Siri"); return; }
        var host = "0x0";
        each(scenes, 48, function (scene) {
            if (isPtr(host)) return;
            each(uiIfHas(scene, "windows"), 24, function (win) {
                if (!isPtr(host) && isKind(win, windowClass)) host = ui(win, "layer");
            });
        });
        if (!isPtr(host)) { say("the window above Siri was not found"); return; }
        if (opt.iLook && opt.siri) setOwnPill(host, str("gainBorderRenderFill"), HOLE_X, HOLE_Y, 40, 16);
        else setOwnPill(host, "0x0", 0, 0, 0, 0);
    }

    // Puts a description of the island's views on the clipboard.
    function copyReport(windows) {
        var text = ui(cls("NSMutableString"), "string");
        function add(string) { if (isPtr(string)) ui(text, "appendString:", string); }
        add(str("mineland " + VERSION + " " + JSON.stringify(opt) + "\n"));
        windows.forEach(function (win) {
            add(str("\n== island window\n"));
            if (has(win, "recursiveDescription")) add(ui(win, "recursiveDescription"));
        });
        var windowClass = cls("UIWindow");
        if (has(windowClass, "allWindowsIncludingInternalWindows:onlyVisibleWindows:")) {
            add(str("\n== all windows\n"));
            add(ui(ui(windowClass, "allWindowsIncludingInternalWindows:onlyVisibleWindows:", 1, 0), "description"));
        }
        ui(ui(cls("UIPasteboard"), "generalPasteboard"), "setString:", text);
        say("debug report copied, " + toInt(call(text, "length")) + " characters. Paste it to share it.");
    }

    // -------------------------------------------------------------------- run

    function run() {
        var controllerClass = cls("SBSystemApertureViewController");
        if (!isPtr(controllerClass)) {
            throw new Error("this iOS version has no Dynamic Island code; nothing changed");
        }
        var systemVersion = ui(ui(cls("UIDevice"), "currentDevice"), "systemVersion");
        var major = toInt(call(systemVersion, "integerValue"));
        if (major !== 27) {
            throw new Error("not checked on iOS " + major + "; nothing changed");
        }

        app = ui(cls("UIApplication"), "sharedApplication");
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

        applyRaisedAlpha(curtains, alpha);
        var black = applyHide(controllers, curtains, controllerClass);
        if (opt.iLook && !opt.away) hideBlackShapes(controllers, controllerClass);
        if (timeLeft()) applySiri(scenes);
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
