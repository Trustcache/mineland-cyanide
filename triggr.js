// Triggr for Cyanide (QuickLoader / repo tweak)
//
// Gives the lock button's presses other actions. A port of Triggr Lite 1.0.6 for
// jinsb by Jond_ie: https://github.com/Jond-ie/jinsb-repo
// Ported by Trustcache. GPL-3.0, like the original: see LICENSE-triggr.
//
// Triggr Lite hooks the methods behind the buttons. Cyanide scripts cannot hook.
// But iOS connects the lock button to those methods with gesture recognizers, and
// a recognizer can be pointed at another method. So a press goes straight from iOS
// to iOS, and nothing of Cyanide has to keep running. That only works for presses
// that report once and for actions that need no arguments; see README.md.
//
// Emergency SOS, a single press and holding the button are never touched.
// Nothing is written to disk. A respring gives everything back.
//
// @param: switch | isEnabled | Enabled | true
// @param: text | lockTriple | Lock 3x | Spotlight
// @param: text | lockVolumeUp | Lock + Volume Up | None
// @param: text | lockDouble | Lock 2x (blocks Apple Pay) | None

(function () {
    "use strict";

    var VERSION = "0.1.0";

    function say(text) { log("[Triggr] " + text); }
    function isPtr(v) { return typeof v === "string" && parseInt(v, 16) >= 0x100000000; }
    // Everything here belongs to UIKit, so everything goes through the main thread.
    function ui(obj, sel, a, b) { return isPtr(obj) ? r_msg2_main(obj, sel, a || 0, b || 0) : "0x0"; }
    function has(obj, sel) { return isPtr(obj) && !!r_responds(obj, sel); }
    function get(obj, sel) { return has(obj, sel) ? ui(obj, sel) : "0x0"; }

    var app = "0x0", scene = null;
    function onScene(name) {
        if (scene === null) {
            scene = get(app, "activeDisplayWindowScene");
            if (!isPtr(scene)) scene = get(app, "embeddedDisplayWindowScene");
        }
        return get(scene, name);
    }

    // iOS sends the recognizer along as the only argument. These methods take none,
    // or a BOOL that only says whether to animate. All these objects live as long as
    // SpringBoard does; a recognizer does not keep its target alive.
    var ACTIONS = {
        "spotlight":      [function () { return app; }, "_toggleSearch"],
        "screenshot":     [function () { return app; }, "takeScreenshot"],
        "lock":           [function () { return app; }, "_simulateLockButtonPress"],
        "control center": [function () { return onScene("controlCenterController"); }, "presentAnimated:"],
        "reachability":   [function () { return onScene("reachabilityController"); }, "toggleReachability"],
        "power off":      [function () { return get(r_class("SBMainWorkspace"), "sharedInstance"); }, "presentPowerDownTransientOverlay"]
    };
    var NAMES = "None, Spotlight, Screenshot, Lock, Control Center, Reachability, Power Off";

    function wanted(value, label) {
        var name = String(value).trim().toLowerCase().replace(/\s+/g, " ");
        if (!on || name === "" || name === "none") return null;
        if (!Object.prototype.hasOwnProperty.call(ACTIONS, name)) {
            say(label + ": \"" + value + "\" is not an action. Use one of: " + NAMES);
            return null;
        }
        var target = ACTIONS[name][0](), sel = ACTIONS[name][1];
        if (!has(target, sel)) { say(label + ": " + name + " does not exist on this iOS version"); return null; }
        return { name: name, target: target, sel: sel };
    }

    // Points a recognizer at our action, or back at Apple's method. Apple's target is
    // always removed first and ours are cleared, so applying twice never adds up.
    function point(label, recognizer, owner, appleSel, value) {
        if (!isPtr(recognizer) || !has(owner, appleSel)) { say(label + ": button not found"); return false; }
        var action = wanted(value, label);
        ui(recognizer, "removeTarget:action:", owner, r_sel(appleSel));
        for (var name in ACTIONS) ui(recognizer, "removeTarget:action:", 0, r_sel(ACTIONS[name][1]));
        if (action) ui(recognizer, "addTarget:action:", action.target, r_sel(action.sel));
        else ui(recognizer, "addTarget:action:", owner, r_sel(appleSel));
        say(label + ": " + (action ? action.name : "as Apple made it"));
        return !!action;
    }

    var on = typeof isEnabled === "undefined" || isEnabled === true || isEnabled === "true";
    function run() {
        app = ui(r_class("UIApplication"), "sharedApplication");
        var button = get(app, "lockHardwareButton");
        if (!isPtr(button)) throw new Error("the lock button was not found; nothing changed");
        var twice = get(button, "doublePressGestureRecognizer"), thrice = get(button, "triplePressGestureRecognizer");

        point("Lock 2x", twice, button, "doublePress:", lockDouble);
        if (has(button, "_reconfigureButtonGestureRecognizers")) ui(button, "_reconfigureButtonGestureRecognizers");
        if (point("Lock 3x", thrice, button, "triplePress:", lockTriple)) {
            // iOS only listens for three presses when the Accessibility Shortcut is
            // set. Two presses then have to wait and see whether a third one comes.
            ui(thrice, "setEnabled:", 1);
            if (isPtr(twice)) ui(twice, "requireGestureRecognizerToFail:", thrice);
        }
        point("Lock + Volume Up", get(button, "screenshotGestureRecognizer"), get(app, "combinationHardwareButton"), "screenshotGesture:", lockVolumeUp);
        say("done");
    }

    say("v" + VERSION + " starting");
    try { run(); } catch (error) { say("ERROR: " + error.message + "."); }
})();
