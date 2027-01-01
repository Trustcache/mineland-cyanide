// Clock Pull for jinsb, iOS 27, by Trustcache. A Liquid Glass panel grows out of the status-bar clock when you open
// Notification Center, echoing Apple's own unused "CornerPocket" morph.
//
// Why a lookalike and not the real thing: iOS 27 has the morph built in, but it only draws it through its own transition
// transformers. Calling those from a tweak crashes SpringBoard (tested), and the feature's gate is wired to a boot-time
// feature flag, not something a tweak can flip live. So this draws its own glass panel instead — it never touches Apple's
// morph, so it can't crash it, and a respring removes it. The panel sits in the status-bar window, which is ABOVE
// Notification Center, so it is actually visible (the first try drew it behind the panel).

const VERSION = "0.4.0", MANAGER = "SBCoverSheetPresentationManager";
const Glass = cls("UIGlassEffect"), View = cls("UIView"), Color = cls("UIColor");
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
const number = (key, lo, hi) => Math.min(hi, Math.max(lo, Number(pref(key)) || 0));
function attempt(what, fn) { try { return fn(); } catch (e) { log(what, "failed:", e); return null; } }
let on = true;

const W = device.width, H = device.height, GUESS = [W / 2 - 60, 22, 120, 36], ROOM = [18, 8], CORNER = 46;

// The window that holds the status-bar clock. It sits above Notification Center, so anything added here shows over it.
function topWindow() {
  for (const name of ["SBStatusBarWindow", "SBRecordingIndicatorWindow"]) {
    const found = views(name);
    if (found && found.length) return found[0];
  }
  return null;
}
// Where the clock is, in screen points.
function clockRect() {
  for (const view of views("STUIStatusBarStringView")) {
    if (!has(view, "text") || !/^\D{0,2}\d{1,2}\s?[:.]\s?\d{2}/.test(String(view.text()))) continue;
    const r = view.convertRect_toView_(view.bounds(), null);
    if (r[2] > 15 && r[0] >= 0 && r[0] + r[2] < W && r[1] >= 0 && r[1] < 90) return r;
  }
  return null;
}

let panel = null, busy = 0;
function drop(which) { if (which) attempt("the end", () => which.removeFromSuperview()); if (panel === which) panel = null; }
function grow() {
  const now = Date.now();
  if (!Glass || !on || now - busy < 200) return;
  const host = topWindow();
  if (!host) return log("no status-bar window, so nothing to show");
  busy = now;
  drop(panel);
  const box = attempt("the clock", clockRect) || GUESS;
  const time = number("time", 0.2, 1.2), dark = 1 - number("glassiness", 0, 100) / 100, drops = number("size", 30, 100) / 100;
  const effect = Glass.effectWithStyle_(1);
  if (dark > 0) effect.setTintColor_(Color.colorWithWhite_alpha_(0, dark));
  const view = cls("UIVisualEffectView").alloc().initWithEffect_(effect), config = cls("UICornerConfiguration");
  view.setUserInteractionEnabled_(false);
  const start = [box[0] - ROOM[0], box[1] - ROOM[1], box[2] + 2 * ROOM[0], box[3] + 2 * ROOM[1]];
  view.setFrame_(start);
  if (has(config, "capsuleConfigurationWithMaximumRadius:") && has(view, "setCornerConfiguration:")) view.setCornerConfiguration_(config.capsuleConfigurationWithMaximumRadius_(CORNER));
  view.setAlpha_(0);
  whenGone(view, "removeFromSuperview", 0);
  host.addSubview_(view);
  host.setClipsToBounds_(false);                         // the status-bar window is short; let the panel spill below it
  panel = view;
  const tall = Math.round(H * drops), grown = [12, start[1], W - 24, tall];
  const block = (length, delay, fn) => { View.beginAnimations_context_(null, null); View.setAnimationDuration_(length); if (delay) View.setAnimationDelay_(delay); attempt("the animation", fn); View.commitAnimations(); };
  block(time, 0, () => { view.setFrame_(grown); view.setAlpha_(1); });                 // grow out of the clock
  block(time * 0.6, time * 0.7, () => view.setAlpha_(0));                              // fade, handing over to Notification Center
  after(time * 1.5 + 0.2, () => drop(view));
}

let placed = 0;
if (hook(MANAGER, "coverSheetSlidingViewController:prepareForPresentationTransitionForUserGesture:", (self, orig, slider, gesture) => {
  orig();
  if (on && gesture) attempt("the panel", grow);
})) placed++;

onSwitch(value => { on = !!value; if (!on) drop(panel); });
const host = topWindow();
log("Clock Pull", VERSION, "on", device.model, device.system + ":", placed ? "following," : "NOT following,", Glass ? "glass," : "no glass,", host ? "status-bar window found" : "no status-bar window");
if (!attempt("the clock", clockRect)) after(4, () => log("clock", attempt("the clock", clockRect) ? "found" : "not found, using its usual place"));
