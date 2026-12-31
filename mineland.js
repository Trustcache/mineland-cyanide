// i-shaped for Cyanide (QuickLoader / repo tweak)
//
// Shows the two camera cutouts of the iPhone Air separately (the "i" look) and
// makes the Dynamic Island see-through. The "i" look and this port are by
// Trustcache. Based on the jailbreak tweak "mineland"
// 2.1 by 34306 (Huy Nguyen) and Duy Tran Khanh:
// https://github.com/34306/mineland (MIT, see LICENSE).
//
// The original hooks SpringBoard methods. Cyanide scripts cannot hook; they can
// only send Objective-C messages. So this script finds the live Dynamic Island
// objects and changes them once. Every run sets the whole state, so a run with
// other options needs no respring, and a run with Enabled off undoes it all.
// Nothing is written to disk.
//
// @param: switch | isEnabled | Enabled | true
// @param: slider | islandOpacity | Island Opacity | 0.30 | 0.0-1.0
// @param: switch | islandOutline | Island Outline | false
// @param: switch | blackToClear | Black to Clear | true
// @param: switch | islandOnTop | Island on Top | false
// @param: switch | hideIsland | Disable Island Functionality | false

(function () {
    "use strict";

    var VERSION = "3.4.0";

    // The engine stops a script after 15 s. Stop optional work well before.
    var TIME_BUDGET_MS = 13000;
    var MAX_CONTROLLERS = 24;

    // CAGainMapLayers tell the display what to do around the camera cutouts. Mode
    // "gainFill" (the idle island) makes it draw its built-in black pill at a
    // fixed place, wherever the layer is; it does the same when there is no such
    // layer. While the island is in use iOS uses the "gainBorder" modes, which
    // leave the area between the cutouts alone. So this script hides every such
    // layer of iOS and adds a small one of its own, inside the long cutout.
    var PILL_MODE = "gainBorderRenderFill";
    var PILL = [["bounds.size.width", 40], ["bounds.size.height", 16], ["position.x", 230], ["position.y", 38.5]];

    // The variables that hold iOS's own black shapes (the same on iOS 27.0 to 27.3).
    var ISLAND_PILLS = ["magiciansCurtainView", "highLevelMagiciansCurtainView", "containerSubBackgroundParent"];
    var CURTAIN_PILLS = ["curtainView", "highLevelSubBackgroundParent"];
    // Their gain map views are inside the two "...SubBackgroundParent", see above.
    var CONTAINER_SHAPES = ["blobEnablingBlackFillView", "contentBorderView"];
    var OFF_SCREEN = -3000;

    // How far the island moves, in points.
    var BELOW = 44, AWAY = OFF_SCREEN;

    var startedAt = Date.now();

    // ---------------------------------------------------------------- helpers

    function say(text) { log("[i-shaped] " + text); }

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

    function timeLeft(needed) { return Date.now() - startedAt < TIME_BUDGET_MS - (needed || 0); }

    // Worker thread, much faster. Only for objects that nothing else uses yet, and
    // for results that need nobody to keep them alive: numbers, BOOLs and array
    // elements. Nothing retains an object returned
    // here, so SpringBoard may free it before the next call.
    function call(obj, sel, a, b) {
        return isPtr(obj) ? r_msg2(obj, sel, a || 0, b || 0) : "0x0";
    }

    // Main thread: everything in UIKit and Core Animation, and every call that
    // returns an object. Cyanide keeps the objects returned here alive.
    function ui(obj, sel, a, b, c, d) {
        return isPtr(obj) ? r_msg2_main(obj, sel, a || 0, b || 0, c || 0, d || 0) : "0x0";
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
        if (value >= 0 && value === Math.floor(value)) return numbers[text] = ui(cls("NSNumber"), "numberWithInteger:", value);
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

    var opt = {
        enabled: typeof isEnabled === "undefined" || on(isEnabled),
        opacity: typeof islandOpacity === "undefined" ? 0.3 : islandOpacity,
        outline: typeof islandOutline !== "undefined" && on(islandOutline),
        clear:   typeof blackToClear === "undefined" || on(blackToClear),
        onTop:   typeof islandOnTop !== "undefined" && on(islandOnTop),
        away:    typeof hideIsland !== "undefined" && on(hideIsland)
    };

    function wantedOffset() { return !opt.enabled ? 0 : opt.away ? AWAY : opt.onTop ? 0 : BELOW; }
    function stillAlpha() { return !opt.enabled || opt.away ? 0 : parseNumber(opt.opacity, 0.3, 0, 1, "Island Opacity"); }
    // iOS's own background only shows while the island moves, and is cut off at the
    // end. The tint of applyTint replaces it.
    function movingAlpha() { return opt.enabled ? 0 : 1; }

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

    // The offset is stored on the layer as an absolute value, so applying twice
    // never adds up, and a layout pass that resets the frame does not lose it.
    function applyOffset(layer, y) {
        ui(layer, "setValue:forKeyPath:", number(y), str("sublayerTransform.translation.y"));
    }

    // iOS shows its black views again whenever it lays the island out, and a
    // script cannot hook that. So iOS's own "hidden" is left alone: a finished
    // animation whose last value stays keeps the view hidden. It is over at once,
    // because one that keeps running could cost battery.
    var hidden = null;
    function hideAnimation() {
        if (hidden) return hidden;
        hidden = ui(cls("CABasicAnimation"), "animationWithKeyPath:", str("hidden"));
        call(hidden, "setFromValue:", number(1));
        call(hidden, "setToValue:", number(1));
        call(hidden, "setFillMode:", str("forwards"));
        call(hidden, "setRemovedOnCompletion:", 0);
        return hidden;
    }
    function setHidden(layer, hide) {
        if (hide) ui(layer, "addAnimation:forKey:", hideAnimation(), str("mineland.hide"));
        else ui(layer, "removeAnimationForKey:", str("mineland.hide"));
    }

    // The background exists twice: the second one is used while Siri is open.
    function applyAlpha(owner, ownerClass, key, alpha) {
        var background = readVariable(owner, ownerClass, key);
        if (!isKind(background, cls("UIView"))) return false;
        ui(background, "setValue:forKey:", number(alpha), str("alpha"));
        if (key === "highLevelBackgroundParent") setHidden(ui(background, "layer"), alpha === 0);
        return true;
    }

    // Hides iOS's own pills, or gives them back.
    function applyPills(owner, ownerClass, keys) {
        var done = 0;
        keys.forEach(function (key) {
            var view = readVariable(owner, ownerClass, key);
            if (!isKind(view, cls("UIView"))) { say("no " + key); return; }
            var layer = ui(view, "layer");
            ui(layer, "setValue:forKeyPath:", number(opt.enabled ? OFF_SCREEN : 0), str("sublayerTransform.translation.y"));
            setHidden(layer, opt.enabled);
            done++;
        });
        return done;
    }

    // Our own layer. It is remembered on its host layer, so that the next run
    // does not add another one.
    function setOwnPill(host) {
        var key = str("minelandPill");
        var old = ui(host, "valueForKey:", key);
        if (opt.enabled && isPtr(old)) return;
        if (isPtr(old)) { ui(old, "removeFromSuperlayer"); ui(host, "setValue:forKey:", 0, key); }
        if (!opt.enabled) return;
        var pill = ui(cls("CAGainMapLayer"), "layer");
        if (!isPtr(pill)) { say("no CAGainMapLayer"); return; }
        ui(pill, "setRenderMode:", str(PILL_MODE));
        PILL.forEach(function (p) { ui(pill, "setValue:forKeyPath:", number(p[1]), str(p[0])); });
        ui(host, "addSublayer:", pill);
        ui(host, "setValue:forKey:", pill, key);
    }

    // iOS's own background stays on the screen while the island is empty. So it is
    // hidden, and the view that iOS makes for each running activity gets a colour
    // instead. The appearance proxy gives it to every such view made from now on.
    // The bridge cannot pass a CGFloat, but CIColor reads its values from text.
    function makeColor(text) {
        if (!isPtr(r_class("CIColor"))) {
            ui(ui(cls("NSBundle"), "bundleWithPath:", str("/System/Library/Frameworks/CoreImage.framework")), "load");
        }
        var mixed = ui(r_class("CIColor"), "colorWithString:", str(text));
        return isPtr(mixed) ? ui(ui(cls("UIColor"), "colorWithCIColor:", mixed), "CGColor") : "0x0";
    }
    // Icons with a black background of their own lose it to Black to Clear, and any
    // tint behind them as well. So the tint is behind the island's content instead,
    // in Apple's outline view (see applyOutline), which iOS shows at 35 %. Only what
    // is above that still goes to the activity's view.
    var LINE_ALPHA = 0.35;
    function behindAlpha(alpha) { return opt.clear ? Math.min(1, alpha / LINE_ALPHA) : 0; }
    var tint = "0x0";
    function applyTint(alpha) {
        var proxy = uiIfHas(cls("SAUIElementView"), "appearance");
        if (!isPtr(proxy)) { say("no view to tint"); return false; }
        if (alpha) {
            var text = "0 0 0 " + alpha.toFixed(3);
            if (opt.clear && alpha > LINE_ALPHA) {
                // With Black to Clear, brightness decides the opacity: a third of it in
                // each of red, green and blue adds up to the wanted one.
                var third = ((1 - (1 - alpha) / (1 - LINE_ALPHA)) / 3).toFixed(4);
                text = third + " " + third + " " + third + " 1";
            }
            // Black is invisible with Black to Clear. It is for a second bubble that
            // iOS makes later, which does not have the filter.
            tint = ui(cls("UIColor"), "colorWithCGColor:", makeColor(text));
            if (!isPtr(tint)) { say("could not make the colour"); return false; }
        }
        ui(proxy, "setBackgroundColor:", isPtr(tint) ? tint : 0);
        return true;
    }

    // The proxy does not reach the activities that are on the screen already.
    function applyLiveTint(containers, containerClass) {
        var elementClass = cls("SAUIElementView");
        function paint(view) {
            if (!isKind(view, elementClass)) return false;
            ui(view, "setBackgroundColor:", isPtr(tint) ? tint : 0);
            return true;
        }
        containers.forEach(function (container) {
            each(ui(readVariable(container, containerClass, "rotatingContentView"), "subviews"), 3, function (view) {
                if (!paint(view)) each(ui(view, "subviews"), 6, paint);
            });
        });
    }

    // When an activity leaves, iOS fades in a black picture over the cameras to
    // hide them, keeps it for a second and then drops it at once. Every activity
    // has an image view of its own for it, but UIKit shares the picture. So its
    // content is swapped for an empty one, and Apple's is kept to put it back.
    function applyShadowPicture(home, containers, containerClass) {
        var key = str("minelandPicture"), empty = opt.enabled && !opt.clear;
        var apple = ui(home, "valueForKey:", key);
        if (!empty && !isPtr(apple)) return; // never swapped
        var name = str("elementContentTransitionShadow");
        var pictures = [], views = [];
        // The activity on the screen now has the picture for certain.
        containers.forEach(function (container) {
            var content = readVariable(container, containerClass, "rotatingContentView");
            each(ui(content, "subviews"), 3, function (element) {
                each(ui(element, "subviews"), 6, function (view) {
                    if (views.length || !isKind(view, cls("UIImageView"))) return;
                    var picture = ui(view, "image"), asset = uiIfHas(picture, "imageAsset");
                    if (!has(asset, "assetName") || !toBool(call(ui(asset, "assetName"), "isEqualToString:", name))) return;
                    addOnce(pictures, picture);
                    addOnce(views, view);
                });
            });
        });
        // Nothing runs now: ask UIKit for the picture that it will share later.
        if (!pictures.length) {
            var bundle = ui(cls("NSBundle"), "bundleForClass:", cls("SAUIElementView"));
            addOnce(pictures, ui(cls("UIImage"), "imageNamed:inBundle:withConfiguration:", name, bundle, 0));
        }
        if (!pictures.length) { say("no shadow picture"); return; }
        if (!isPtr(apple) && empty) {
            apple = ui(pictures[0], "valueForKey:", str("content"));
            ui(home, "setValue:forKey:", apple, key);
        }
        if (isPtr(apple)) {
            var content = empty ? ui(ui(cls("UIImage"), "new"), "valueForKey:", str("content")) : apple;
            if (!isPtr(content)) { say("no empty picture"); return; }
            pictures.forEach(function (picture) { ui(picture, "setValue:forKey:", content, str("content")); });
        }
        views.forEach(function (view) { setHidden(ui(view, "layer"), empty); });
        say("shadow picture " + (empty ? "emptied" : "as Apple made it") + ", " + pictures.length + " found, " + views.length + " on the screen");
    }

    // Turns black into clear in everything the island shows: a colour matrix that
    // keeps the colours and makes red + green + blue the new opacity. iOS fades a
    // black picture over an activity that leaves, so the activity now fades out.
    // The bridge has no floats, so the 20 numbers come as base64 data.
    var MATRIX = "AACAPwAAAAAAAAAAAAAAAAAAAAAAAAAAAACAPwAAAAAAAAAAAAAAAAAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAgD8AAIA/AAAAAAAAAAA=";
    var MATRIX_TYPE = "e0NBQ29sb3JNYXRyaXg9ZmZmZmZmZmZmZmZmZmZmZmZmZmZ9AA=="; // {CAColorMatrix=ffffffffffffffffffff}
    function dataBytes(base64) {
        return ui(ui(ui(cls("NSData"), "alloc"), "initWithBase64EncodedString:options:", str(base64), 0), "bytes");
    }
    function applyBlackToClear(containers, containerClass) {
        var filters = "0x0";
        if (opt.enabled && opt.clear && containers.length) {
            var bytes = dataBytes(MATRIX), type = dataBytes(MATRIX_TYPE);
            var matrix = isPtr(bytes) && isPtr(type) ? ui(cls("NSValue"), "valueWithBytes:objCType:", bytes, type) : "0x0";
            var filter = ui(cls("CAFilter"), "filterWithType:", str("colorMatrix"));
            if (!isPtr(matrix) || !isPtr(filter)) { say("no colour filter"); return; }
            call(filter, "setValue:forKey:", matrix, str("inputColorMatrix"));
            filters = ui(cls("NSArray"), "arrayWithObject:", filter);
        }
        containers.forEach(function (container) {
            var content = readVariable(container, containerClass, "rotatingContentView");
            if (isKind(content, cls("UIView"))) ui(ui(content, "layer"), "setFilters:", isPtr(filters) ? filters : 0);
        });
        say("black to clear " + (isPtr(filters) ? "on" : "off") + ", " + containers.length + " island(s)");
    }

    // Apple's outline is a grey shape behind the island, a little bigger than it on
    // every side, so the cutouts never cover it. It follows the island's shape and
    // goes away with it. Here its inside becomes the island's tint and it gets a
    // border. It is in a view that has to stay hidden, so it moves into the island's
    // own view, which has the same position and size.
    var OUTLINE = "1 1 1 1", OUTLINE_WIDTH = 1.67;
    function applyOutline(containers, containerClass, alpha) {
        var fill = behindAlpha(alpha);
        var show = opt.enabled && !opt.away && (opt.outline || fill > 0);
        var color = "0x0", inside = "0x0";
        containers.forEach(function (container) {
            var line = readVariable(container, containerClass, "darkBkgKeyLineView");
            if (!isKind(line, cls("UIView"))) { say("no outline view"); return; }
            var moved = ui(line, "superview") === container;
            if (!show && !moved) return;
            var layer = ui(line, "layer");
            if (show) {
                if (!isPtr(inside)) {
                    inside = ui(cls("CABasicAnimation"), "animationWithKeyPath:", str("backgroundColor"));
                    var paint = makeColor("0 0 0 " + fill.toFixed(3));
                    call(inside, "setFromValue:", paint);
                    call(inside, "setToValue:", paint);
                    call(inside, "setFillMode:", str("forwards"));
                    call(inside, "setRemovedOnCompletion:", 0);
                    if (opt.outline) color = makeColor(OUTLINE);
                }
                ui(layer, "addAnimation:forKey:", inside, str("mineland.clear"));
                if (opt.outline) ui(layer, "setBorderColor:", color);
                ui(layer, "setValue:forKey:", number(opt.outline ? OUTLINE_WIDTH : 0), str("borderWidth"));
                if (!moved) ui(container, "insertSubview:atIndex:", line, 0);
            } else {
                var group = readVariable(container, containerClass, "subBackgroundGroupingView");
                if (isPtr(group)) ui(group, "insertSubview:atIndex:", line, 1);
                ui(layer, "setValue:forKey:", number(0), str("borderWidth"));
                ui(layer, "removeAnimationForKey:", str("mineland.clear"));
            }
        });
        say("outline " + (show && opt.outline ? "on" : "off") + ", behind the island " + (show ? fill : 0).toFixed(2) + ", " + containers.length + " island(s)");
    }

    // The black outline and the black shapes that iOS shows for a moment when the
    // island empties and while Siri is open. The setting covers islands that iOS
    // creates later.
    function applyContainers(controller, controllerClass, home, alpha) {
        var settings = readVariable(controller, controllerClass, "settings");
        if (has(settings, "setContentBorderEnabled:")) ui(settings, "setContentBorderEnabled:", opt.enabled ? 0 : 1);
        var containers = readVariable(controller, controllerClass, "orderedContainerViews");
        if (!has(containers, "objectAtIndex:")) return function () {};
        var containerClass = cls("SBSystemApertureContainerView");
        var list = [];
        each(containers, 4, function (container) { if (isKind(container, containerClass)) list.push(container); });
        // The parts that show come first. A part that has no time left stays as it is.
        applyOutline(list, containerClass, alpha);
        if (timeLeft()) applyBlackToClear(list, containerClass);
        else say("no time left for Black to Clear");
        // The rest comes after everything else.
        return function () {
            if (timeLeft()) applyLiveTint(list, containerClass);
            CONTAINER_SHAPES.forEach(function (key) {
                list.forEach(function (container) {
                    if (!timeLeft()) return;
                    var shape = readVariable(container, containerClass, key);
                    if (isKind(shape, cls("UIView"))) setHidden(ui(shape, "layer"), opt.enabled);
                });
            });
            if (timeLeft()) applyShadowPicture(home, list, containerClass);
            else say("no time left for the shadow picture");
        };
    }

    // When Search or Siri is closed, it shrinks back into a black island. iOS keeps
    // that on the screen for 0.7 s more and only then makes its window invisible,
    // because its own island is meant to be in front of it. iOS posts a notification
    // right before that wait. From then on this chain of plain Foundation objects
    // answers it, and does what iOS does later, with iOS's own method:
    //     window's alpha = 1 - (Search is closed and no gesture is running)
    // Nothing of Cyanide has to run for it. A respring or Enabled off removes it.
    var SEARCH_NOTE = "SBAssistantIslandLayoutDidChangeNotification";
    function pointerBytes(hex) { // little-endian, 8 bytes
        var text = String(hex).replace(/^0x/, ""), out = [];
        while (text.length < 16) text = "0" + text;
        for (var i = 14; i >= 0; i -= 2) out.push(parseInt(text.substr(i, 2), 16));
        return out;
    }
    function base64(bytes) {
        var set = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", out = "";
        for (var i = 0; i < bytes.length; i += 3) {
            var n = bytes[i] << 16 | (bytes[i + 1] || 0) << 8 | (bytes[i + 2] || 0);
            out += set[n >> 18 & 63] + set[n >> 12 & 63] + (i + 1 < bytes.length ? set[n >> 6 & 63] : "=") + (i + 2 < bytes.length ? set[n & 63] : "=");
        }
        return out;
    }
    function applySearch(store) {
        var key = str("minelandSearch"), center = ui(cls("NSNotificationCenter"), "defaultCenter");
        var old = ui(store, "valueForKey:", key);
        if (isPtr(old)) {
            if (opt.enabled) { say("search was set up before"); return; }
            for (var i = 0; i < 2; i++) ui(center, "removeObserver:", ui(old, "objectAtIndex:", i));
            ui(store, "setValue:forKey:", 0, key);
            return;
        }
        if (!opt.enabled) return;
        var stage = cls("SBAssistantIslandStageController");
        var fits = ["isResidentInactive", "_setHostWindowAlpha:"].every(function (name) {
            return isPtr(stage) && toBool(call(stage, "instancesRespondToSelector:", r_sel(name)));
        });
        if (!fits) { say("no search window code"); return; }

        // Nobody else knows these objects yet, so whatever returns nothing can be sent
        // from the worker thread, which is much faster.
        // An object that keeps the last notification in a plain property. It starts
        // with one about a dictionary, so that there is always something to read.
        var last = ui(cls("CABasicAnimation"), "animation");
        var nobody = ui(cls("NSMutableDictionary"), "dictionary");
        call(nobody, "setObject:forKey:", number(0), str("residentInactive"));
        call(last, "setFromValue:", ui(cls("NSNotification"), "notificationWithName:object:", str("mineland"), nobody));

        var alpha = ui(cls("NSExpression"), "expressionWithFormat:argumentArray:", str("1 - fromValue.object.residentInactive"), 0);
        var path = str("fromValue.object.hostWindowAlpha");
        var slot = ui(cls("NSMutableData"), "dataWithLength:", 8), result = ui(slot, "mutableBytes");
        // The arguments are read from memory: last, path, result, 2, "invoke".
        var words = [last, path, result, "0x2", r_sel("invoke")];
        var memory = ui(ui(cls("NSData"), "alloc"), "initWithBase64EncodedString:options:", str(base64([].concat.apply([], words.map(pointerBytes)))), 0);
        var start = ui(memory, "bytes");
        if (![last, alpha, path, result, start].every(isPtr)) { say("could not set up search"); return; }
        function word(i) { // start + 8 * i, without losing digits
            var text = String(start).replace(/^0x/, ""), low = parseInt(text.slice(-8), 16) + 8 * i;
            var high = parseInt(text.slice(0, -8) || "0", 16) + Math.floor(low / 0x100000000);
            return "0x" + high.toString(16) + ("0000000" + (low % 0x100000000).toString(16)).slice(-8);
        }
        function later(target, sel, signature, args) {
            var invocation = ui(cls("NSInvocation"), "invocationWithMethodSignature:", signature);
            call(invocation, "setSelector:", r_sel(sel));
            call(invocation, "setTarget:", target);
            args.forEach(function (i, n) { if (i !== null) call(invocation, "setArgument:atIndex:", word(i), n + 2); });
            return invocation;
        }
        var LAST = 0, PATH = 1, RESULT = 2, TWO = 3, INVOKE = 4;
        var read = later(alpha, "expressionValueWithObject:context:", ui(alpha, "methodSignatureForSelector:", r_sel("expressionValueWithObject:context:")), [LAST]);
        // Two pointer-sized arguments and no result: fits the other four messages.
        var plain = ui(read, "methodSignatureForSelector:", r_sel("setArgument:atIndex:"));
        var write = later(last, "setValue:forKeyPath:", plain, [null, PATH]);
        var steps = ui(cls("NSMutableArray"), "array");
        [read, later(read, "getReturnValue:", plain, [RESULT]), later(write, "setArgument:atIndex:", plain, [RESULT, TWO]), write].forEach(function (step) {
            call(steps, "addObject:", step);
        });
        var all = later(steps, "makeObjectsPerformSelector:", plain, [INVOKE]);
        if (toInt(call(steps, "count")) !== 4 || !isPtr(all)) { say("could not set up search"); return; }
        // The notification centre does not keep its observers alive, our layer does.
        var keep = ui(cls("NSMutableArray"), "array");
        [last, all, steps, alpha, path, slot, memory].forEach(function (object) { call(keep, "addObject:", object); });
        ui(store, "setValue:forKey:", keep, key);
        ui(center, "addObserver:selector:name:object:", last, r_sel("setFromValue:"), str(SEARCH_NOTE), 0);
        ui(center, "addObserver:selector:name:object:", all, r_sel("invoke"), str(SEARCH_NOTE), 0);
        say("search leaves at once");
    }

    // -------------------------------------------------------------------- run

    function run() {
        var controllerClass = cls("SBSystemApertureViewController");
        if (!isPtr(controllerClass)) {
            throw new Error("this iOS version has no Dynamic Island code; nothing changed");
        }
        // repo.json limits the iOS versions; Cyanide does not run it on others.

        app = ui(cls("UIApplication"), "sharedApplication");
        var scenes = sceneList();
        var curtains = [];
        var windows = findWindows(scenes);
        var controllers = findControllers(windows, scenes, controllerClass, curtains);
        if (!controllers.length) {
            throw new Error("the Dynamic Island is not running; nothing changed");
        }

        var problems = [];
        var y = wantedOffset(), still = stillAlpha(), alpha = movingAlpha();
        if (!applyTint(still)) problems.push("opacity not changed");
        var moved = 0, pills = 0, homes = [];
        controllers.forEach(function (controller) {
            var layer = ui(ui(controller, "viewIfLoaded"), "layer");
            homes.push(layer);
            if (!isPtr(layer)) return;
            applyOffset(layer, y);
            moved++;
            if (!applyAlpha(controller, controllerClass, "containerBackgroundParent", alpha)) problems.push("background not found");
            pills += applyPills(controller, controllerClass, ISLAND_PILLS);
        });
        if (!moved && !problems.length) problems.push("the island's view is not loaded yet, apply again");

        var curtainClass = cls("SBSystemApertureCurtainViewController");
        curtains.forEach(function (curtain) {
            applyAlpha(curtain, curtainClass, "highLevelBackgroundParent", alpha);
            pills += applyPills(curtain, curtainClass, CURTAIN_PILLS);
            var host = ui(ui(curtain, "viewIfLoaded"), "layer");
            if (isPtr(host)) setOwnPill(host);
        });
        if (!curtains.length) problems.push("the curtain was not found");
        var rest = controllers.map(function (controller, i) { return applyContainers(controller, controllerClass, homes[i], still); });
        if (!isPtr(homes[0])) say("search not set up");
        else if (timeLeft(2000) || !opt.enabled) applySearch(homes[0]);
        else say("no time left for search, install again");
        rest.forEach(function (finish) { finish(); });
        say((opt.enabled ? "on" : "off") + ", island y " + y + ", opacity " + still.toFixed(2) + " still, " + alpha.toFixed(2) + " moving" + ", " + pills + " pill views");

        if (problems.length) throw new Error(problems.join("; "));
        say("done in " + (Date.now() - startedAt) + " ms");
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
