// Clock Pull for jinsb, iOS 27, by Trustcache. Notification Center grows out of the status-bar clock.
//
// iOS 27 already has this whole effect built in (Apple called it CornerPocket and shipped it switched off). The switch is
// a method, _cornerPocketAvailable, that returns NO. This turns it to YES, so iOS draws its own clock morph when you pull
// Notification Center down. Nothing is written to any system file: a respring undoes everything.
//
// If Apple's version does not run on this build, a plain glass bubble that grows from the clock can be used instead.

const VERSION = "0.3.0", MANAGER = "SBCoverSheetPresentationManager", SLIDER = "SBCoverSheetSlidingViewController";
const Glass = cls("UIGlassEffect"), View = cls("UIView"), Color = cls("UIColor");
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
const number = (key, lo, hi) => Math.min(hi, Math.max(lo, Number(pref(key)) || 0));
function attempt(what, fn) { try { return fn(); } catch (e) { log(what, "failed:", e); return null; } }
let on = true;

// ---- Apple's own clock morph ----
let avail = null, madeSeen = false, moveSeen = false, hasMorph = false, driveSeen = 0, PROG = "_updateClockMorphForProgress:velocity:forPresentationValue:", REVEAL = "_updateStatusBarRevealForProgress:", POS = "_updatePositionViewForProgress:velocity:forPresentationValue:";
function wantReal() { return on && !!pref("real"); }
function setupReal() {
  if (!cls(MANAGER)) return log("no cover sheet manager on this iOS");
  avail = always(MANAGER, "_cornerPocketAvailable", 1);            // cheap, on every thread, and undone on respring
  avail(wantReal());
  // watch iOS build and animate its morph, so the log tells us whether the real path runs
  hasMorph = hook(SLIDER, "_createClockMorphIfNeeded", (self, orig) => { orig(); if (!madeSeen) { madeSeen = true; log("clock morph: iOS created it"); } });
  hook(SLIDER, PROG, (self, orig) => { orig(); if (!moveSeen) { moveSeen = true; log("clock morph: iOS is animating it on its own"); } });
  // iOS builds the morph but (on 27.0.1) never drives it frame by frame. So on every position update of the pull we drive it
  // ourselves with the same progress, but only once the morph label exists, so nothing is half-built. orig() returns a frame.
  hook(SLIDER, POS, (self, orig, progress, velocity, value) => {
    const frame = orig();
    if (wantReal() && pref("drive")) attempt("the morph", () => {
      const label = has(self, "clockMorphLabel") ? self.clockMorphLabel() : null;
      if (!label) return;
      if (has(self, PROG)) self.call(PROG, progress, velocity, value);
      if (has(self, REVEAL)) self.call(REVEAL, progress);
      if (driveSeen < 2) { driveSeen++; log("clock morph: driving it, progress", String(progress)); }
    });
    return frame;
  });
  log("Apple clock morph:", avail ? "switched on," : "no switch found,", hasMorph ? "morph code is present" : "morph code NOT present on this iOS");
}

// ---- the fallback bubble ----
const W = device.width, H = device.height, GUESS = [31, 26, 46, 24], ROOM = [14, 7], CORNER = 62;
let clock = null;
function findClock() {
  for (const view of views("STUIStatusBarStringView")) {
    if (!has(view, "text") || !/^\D{0,2}\d{1,2}\s?[:.]\s?\d{2}/.test(String(view.text()))) continue;
    const r = view.convertRect_toView_(view.bounds(), null);
    if (r[2] > 15 && r[0] >= 0 && r[0] + r[2] < W / 2 && r[1] >= 0 && r[1] < 80) return r;
  }
  return null;
}
function locate() { const found = attempt("the clock", findClock); if (found) clock = found; return !!found; }
let bubble = null, last = 0;
function drop(which) { if (which) attempt("the end", () => which.removeFromSuperview()); if (bubble === which) bubble = null; }
function play(manager) {
  const now = Date.now();
  if (!Glass || now - last < 250) return;
  const window = has(manager, "coverSheetWindow") ? manager.coverSheetWindow() : null;
  if (!window) return log("no window for the bubble");
  last = now;
  drop(bubble);
  const box = clock || GUESS, time = number("time", 0.2, 1.2), dark = 1 - number("glassiness", 0, 100) / 100;
  const effect = Glass.effectWithStyle_(1);
  if (dark > 0) effect.setTintColor_(Color.colorWithWhite_alpha_(0, dark));
  const back = cls("UIVisualEffectView").alloc().initWithEffect_(effect), config = cls("UICornerConfiguration");
  back.setUserInteractionEnabled_(false);
  back.setFrame_([box[0] - ROOM[0], box[1] - ROOM[1], box[2] + 2 * ROOM[0], box[3] + 2 * ROOM[1]]);
  if (has(config, "capsuleConfigurationWithMaximumRadius:") && has(back, "setCornerConfiguration:")) back.setCornerConfiguration_(config.capsuleConfigurationWithMaximumRadius_(CORNER));
  whenGone(back, "removeFromSuperview", 0);
  window.addSubview_(back);
  bubble = back;
  const block = (length, delay, fn) => {
    View.beginAnimations_context_(null, null);
    View.setAnimationDuration_(length);
    if (delay) View.setAnimationDelay_(delay);
    attempt("the animation", fn);
    View.commitAnimations();
  };
  block(time, 0, () => back.setFrame_([0, 0, W, H]));
  block(time * 0.5, time * 0.5, () => back.setEffect_(null));
  after(time + 0.3, () => drop(back));
}

// ---- when Notification Center is pulled down (for the fallback only) ----
let placed = 0;
if (hook(MANAGER, "coverSheetSlidingViewController:prepareForPresentationTransitionForUserGesture:", (self, orig, slider, gesture) => {
  orig();
  if (on && pref("fallback") && gesture) attempt("the bubble", () => play(self));
})) placed++;

// ---- Apple's method names, on request ----
const WANTED = /morph|clock|pocket|corner|transform|scal|feature|enabled|statusbar|spotlight/i;
function names(name) {
  const kind = cls(name);
  if (!kind || !has(kind, "_shortMethodDescription")) return log("NAMES", name, kind ? "cannot be listed" : "does not exist");
  const lines = String(kind.call("_shortMethodDescription")).split("\n").map(line => line.trim()).filter(line => WANTED.test(line));
  log("NAMES", name + ":", lines.length, "of interest");
  for (let i = 0; i < lines.length; i += 10) log("NAMES", lines.slice(i, i + 10).join(" | ").slice(0, 1500));
}

onPrefs(() => { if (avail) avail(wantReal()); });
onSwitch(value => { on = !!value; if (avail) avail(wantReal()); if (!on) drop(bubble); });
setupReal();
const found = pref("fallback") ? locate() : true;
log("Clock Pull", VERSION, "on", device.model, device.system + ":", placed ? "following," : "NOT following,", Glass ? "glass" : "no glass");
if (pref("names")) after(2, () => { for (const n of [SLIDER, "SBCoverSheetPrimarySlidingViewController", MANAGER]) attempt(n, () => names(n)); });
