// i-shaped Check for Cyanide (QuickLoader / repo tweak), by Trustcache.
//
// Changes nothing on the screen. It looks whether this iOS has Apple's own
// status item of the iPhone Duo, and copies a list of the status bar's views to
// the clipboard, together with everything the Dynamic Island shows right now.
// It can contain the clock, the carrier name and names such as a song title.

(function () {
    "use strict";

    var startedAt = Date.now();
    function say(text) { log("[check] " + text); }
    function isPtr(v) { return typeof v === "string" && parseInt(v, 16) >= 0x100000000; }
    function timeLeft() { return Date.now() - startedAt < 11000; }
    // Main thread for everything that returns an object: Cyanide keeps those alive.
    function ui(obj, sel, a, b) { return isPtr(obj) ? r_msg2_main(obj, sel, a || 0, b || 0) : "0x0"; }
    function count(obj, sel) { return isPtr(obj) ? parseInt(r_msg2(obj, sel, 0, 0), 16) || 0 : 0; }
    function has(obj, sel) { return isPtr(obj) && !!r_responds(obj, sel); }

    var strings = [];
    function str(text) { var s = r_nsstr(text); strings.push(s); return s; }

    var CLASSES = ["STUIStatusBarCombinedItem", "STUIStatusBarCombinedView",
                   "STUIStatusBarVisualProvider_AxisAlignableSplitV68Cover",
                   "STUIVisualProviderSettings", "STUIStatusBarSettingsDomain", "STUIStatusBar"];

    function run() {
        var text = ui(r_class("NSMutableString"), "string");
        function add(line) { ui(text, "appendString:", str(line)); }

        add("i-shaped Check 0.2, iOS ");
        ui(text, "appendString:", ui(ui(r_class("UIDevice"), "currentDevice"), "systemVersion"));
        var lines = CLASSES.map(function (name) { return (isPtr(r_class(name)) ? "yes " : "NO  ") + name; });
        lines.forEach(say);
        add("\n" + lines.join("\n") + "\n");

        var newline = str("\n");
        var filter = ui(r_class("NSPredicate"), "predicateWithFormat:argumentArray:",
                        str("SELF CONTAINS 'StatusBar' OR SELF CONTAINS 'Battery'"), ui(r_class("NSArray"), "array"));
        if (!isPtr(filter)) throw new Error("no filter");

        var islandClass = r_class("SBSystemApertureWindow");
        var app = ui(r_class("UIApplication"), "sharedApplication");
        var scenes = ui(ui(app, "connectedScenes"), "allObjects");
        var seen = [];
        for (var i = 0, n = Math.min(count(scenes, "count"), 48); i < n && timeLeft(); i++) {
            var scene = r_msg2(scenes, "objectAtIndex:", i, 0);
            if (!has(scene, "windows")) continue;
            var windows = ui(scene, "windows");
            for (var j = 0, m = Math.min(count(windows, "count"), 32); j < m && timeLeft(); j++) {
                var win = r_msg2(windows, "objectAtIndex:", j, 0);
                if (!isPtr(win) || seen.indexOf(win) >= 0 || !has(win, "recursiveDescription")) continue;
                seen.push(win);
                if (isPtr(islandClass) && parseInt(r_msg2(win, "isKindOfClass:", islandClass, 0).slice(-1), 16)) {
                    add("\n== island\n");
                    ui(text, "appendString:", ui(win, "recursiveDescription"));
                    add("\n");
                    continue;
                }
                var all = ui(ui(win, "recursiveDescription"), "componentsSeparatedByString:", newline);
                var found = ui(all, "filteredArrayUsingPredicate:", filter);
                if (!count(found, "count")) continue;
                add("\n== window " + seen.length + "\n");
                ui(text, "appendString:", ui(found, "componentsJoinedByString:", newline));
                add("\n");
            }
        }
        ui(ui(r_class("UIPasteboard"), "generalPasteboard"), "setString:", text);
        say("looked at " + seen.length + " windows, copied " + count(text, "length") + " characters. Paste it to share it");
        say("done in " + (Date.now() - startedAt) + " ms");
    }

    try { run(); } catch (e) { say("ERROR: " + (e && e.message ? e.message : e)); }
    strings.forEach(function (s) { if (isPtr(s)) r_msg2(s, "release", 0, 0); });
})();
