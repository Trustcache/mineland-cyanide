// Clock Pull for jinsb, iOS 27, by Trustcache. Pulling Notification Center down starts a bubble of Liquid Glass on the
// clock of the status bar, which grows to the whole screen and melts away.
//
// It is started once per pull and then played by iOS, so nothing runs for every frame. Nothing is written to the system.
//
// iOS 27 has an animation of Apple's own for this that is never used (SBCoverSheetSlidingViewController has a
// "clockMorphLabel"). What its methods are called is not known, so this version also writes their names to the log.

const VERSION = "0.1.0", MANAGER = "SBCoverSheetPresentationManager", SLIDER = "SBCoverSheetSlidingViewController";
const Glass = cls("UIGlassEffect"), View = cls("UIView"), Color = cls("UIColor");
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
const number = (key, lo, hi) => Math.min(hi, Math.max(lo, Number(pref(key)) || 0));
function attempt(what, fn) { try { return fn(); } catch (e) { log(what, "failed:", e); return null; } }
let on = true;

// ---- where the clock is ----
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

// ---- the bubble ----
let bubble = null, last = 0;
function drop(which) { if (which) attempt("the end", () => which.removeFromSuperview()); if (bubble === which) bubble = null; }
function play(manager) {
  const now = Date.now();
  if (!Glass || now - last < 250) return;               // iOS can say it twice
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

// ---- when Notification Center is pulled down ----
let placed = 0;
if (hook(MANAGER, "coverSheetSlidingViewController:prepareForPresentationTransitionForUserGesture:", (self, orig, slider, gesture) => {
  orig();
  if (on && gesture) attempt("the bubble", () => play(self));
})) placed++;

// ---- Apple's names ----
const WANTED = /morph|clock|pocket|corner|transform|scal|feature|enabled|statusbar|spotlight/i;
function names(name) {
  const kind = cls(name);
  if (!kind || !has(kind, "_shortMethodDescription")) return log("NAMES", name, kind ? "cannot be listed" : "does not exist");
  const lines = String(kind.call("_shortMethodDescription")).split("\n").map(line => line.trim()).filter(line => WANTED.test(line));
  log("NAMES", name + ":", lines.length, "of interest");
  for (let i = 0; i < lines.length; i += 10) log("NAMES", lines.slice(i, i + 10).join(" | ").slice(0, 1500));
}
function look() {
  for (const name of [SLIDER, "SBCoverSheetPrimarySlidingViewController", MANAGER]) attempt(name, () => names(name));
  attempt("the settings", () => {
    const kind = cls(MANAGER), manager = has(kind, "sharedInstance") ? kind.sharedInstance() : null;
    const slider = has(manager, "coverSheetSlidingViewController") ? manager.coverSheetSlidingViewController() : null;
    if (!slider) return log("NAMES no slider");
    for (const key of ["dismissalTransformMode", "dismissalSlidingMode", "roundsCorners"]) if (has(slider, key)) log("NAMES", key, "=", String(slider.call(key)));
    const seen = new Set();
    for (const [owner, key] of [[slider, "transitionSettings"], [manager, "transitionSettings"], [slider, "lockScreenSettings"], [manager, "lockScreenSettings"]]) {
      const settings = has(owner, key) ? owner.call(key) : null, type = settings && (/^<?([\w.]+)/.exec(String(settings)) || [])[1];
      if (type && !seen.has(type)) { seen.add(type); names(type); }
    }
  });
}

onSwitch(value => { on = !!value; if (!on) drop(bubble); else locate(); });
const found = locate();
log("Clock Pull", VERSION, "on", device.model, device.system + ":", placed ? "following," : "NOT following,", Glass ? "glass," : "NO glass,", found ? "clock at " + clock.map(Math.round).join(" ") : "clock not found yet");
if (!found) after(5, () => log("clock", locate() ? "at " + clock.map(Math.round).join(" ") : "not found, so its usual place is used"));
if (pref("names")) after(2, look);
