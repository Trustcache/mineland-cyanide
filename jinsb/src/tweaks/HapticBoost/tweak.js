// Haptic Boost for jinsb, iOS 27, by Trustcache.
//
// Makes the haptics of SpringBoard easier to feel, for a phone with a weaker motor, without making them all the same.
// Every kind keeps a place of its own: tick < light < medium < heavy, and heavy also gets a second pulse. Nothing goes
// above the strength iOS allows. A slider at 0 makes that kind silent.
//
// Apps use three public classes for haptics. iOS itself mostly uses private ones, for example when an icon is held.
// All of them play through one method of UIFeedbackGenerator, which is hooked here as well.

const VERSION = "0.6.0";
const SECOND = 0.07;                         // seconds from a heavy tap to its second pulse
const LIGHT = 0, MEDIUM = 1, HEAVY = 2;      // UIImpactFeedbackStyle; 3 is soft and 4 is rigid
const KIND = ["light", "medium", "heavy", "light", "medium"];

const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
const percent = key => Math.min(100, Math.max(0, Number(pref(key)) || 0)) / 100;

// The strengths of the kinds. A weaker kind stays at least a fifth below the next one, whatever the sliders say.
function strengths() {
  const medium = percent("medium"), below = (key, next) => next > 0 ? Math.min(percent(key), next * 0.8) : percent(key);
  const light = below("light", medium), tick = below("tick", light);
  return { heavy: percent("heavy"), medium, light, tick };
}

let taps = null;                             // our own generators: { soft, strong }
let ours = false;                            // true while our own taps go through the hooks below
function tap(generator, intensity) {
  ours = true;
  try { generator.call("impactOccurredWithIntensity:", intensity); } finally { ours = false; }
}
// `intensity` is what the app or iOS asked for. Half of it is kept, so gentler ones stay gentler.
function play(kind, intensity) {
  if (!taps) return false;
  const amount = strengths()[kind] * (0.5 + 0.5 * Math.min(1, Math.max(0, intensity)));
  if (!(amount > 0)) return true;             // silent
  const generator = kind === "heavy" || kind === "medium" ? taps.strong : taps.soft;
  tap(generator, amount);
  if (kind === "heavy" && pref("double")) after(SECOND, () => tap(generator, amount));
  return true;
}

// ---- which kind a generator is ----
// The description of an impact generator names its style. If it does not, the generator is looked at once, after its
// first tap, so that no tap has to wait.
const known = new Map();                     // description with the address -> kind
let puzzled = false;
function learn(generator, name) {
  let style = NaN;
  for (const sel of ["style", "_style"]) if (isNaN(style) && has(generator, sel)) style = Number(generator.call(sel));
  if (isNaN(style) && has(generator, "_ivarDescription")) {
    const text = String(generator.call("_ivarDescription")), found = /\b_?(?:impactStyle|feedbackStyle|style)\b[^:\n]*:\s*(\d+)/i.exec(text);
    if (found) style = Number(found[1]);
    else if (!puzzled) { puzzled = true; log("cannot tell light from heavy, please send this:", text.slice(0, 1500)); }
  }
  if (known.size > 200) known.clear();
  known.set(name, KIND[style] || "medium");
}
function kindOf(generator) {
  const name = String(generator);
  if (known.has(name)) return known.get(name);
  const style = /style\W+(light|medium|heavy|strong)/i.exec(name), kind = style && style[1].toLowerCase();
  if (kind) return kind === "strong" ? "heavy" : kind;
  known.set(name, "medium");
  after(0.05, () => learn(generator, name));
  return "medium";
}

// ---- hooks ----
let on = true; const refused = [], placed = [], seen = new Map();
function listen(name, sel, fn) { const ok = hook(name, sel, fn); (ok ? placed : refused).push(name + " " + sel); return ok; }
function note(line) {                         // each different line at most three times
  const times = seen.get(line) || 0; if (times < 3 && seen.size < 60) { seen.set(line, times + 1); log(line); }
}
// iOS's own tap plays when ours cannot. What it does inside goes through the hooks untouched.
// Silent Mode: three pulses for on, one for off. iOS plays it as a private notification with these numbers.
const RINGER = { 1004: [0, 0.1, 0.2], 1005: [0] };
function ringer(type) {
  if (!taps) return false;
  const amount = percent("ringer"); note("silent mode " + (type === 1004 ? "on" : "off"));
  if (amount > 0) for (const at of RINGER[type]) if (at) after(at, () => tap(taps.strong, amount)); else tap(taps.strong, amount);
  return true;
}
function untouched(orig, args = []) { const was = ours; ours = true; try { orig(...args); } finally { ours = was; } }
function boosted(kind, intensity, orig) {
  note("tap: " + kind);
  if (!play(kind, intensity)) untouched(orig);
}
const free = () => ours || !on;
const IMPACT = "UIImpactFeedbackGenerator";
listen(IMPACT, "impactOccurred", (self, orig) => { if (free()) orig(); else boosted(kindOf(self), 1, orig); });
listen(IMPACT, "impactOccurredWithIntensity:", (self, orig, i) => { if (free()) orig(); else boosted(kindOf(self), i, orig); });
listen(IMPACT, "impactOccurredAtLocation:", (self, orig) => { if (free()) orig(); else boosted(kindOf(self), 1, orig); });
listen(IMPACT, "impactOccurredWithIntensity:atLocation:", (self, orig, i) => { if (free()) orig(); else boosted(kindOf(self), i, orig); });
for (const sel of ["selectionChanged", "selectionChangedAtLocation:"])
  listen("UISelectionFeedbackGenerator", sel, (self, orig) => { if (free()) orig(); else boosted("tick", 1, orig); });

// The private ones. Success, warning and error are little melodies and stay as they are.
let letGo = false;                           // a held icon: the finger goes up again
listen("_UIClickFeedbackGenerator", "pressedUpAtLocation:", (self, orig) => { letGo = true; try { orig(); } finally { letGo = false; } });
const PRIVATE = [
  [/Notification/, null], [/Click|Button/, () => letGo ? "light" : "heavy"], [/Selection|Slider|Snapping|Modulation/, () => "tick"],
  [/Keyboard|Edge/, () => "light"], [/Impact/, self => kindOf(self)], [/./, () => "medium"],
];
const direct = listen("UINotificationFeedbackGenerator", "_privateNotificationOccurred:", (self, orig, type) => {
  if (free()) return orig();
  if (RINGER[type] && ringer(type)) return;
  note("event " + type + ": left as it is"); untouched(orig);
});
if (!direct) listen("SBRingerControl", "_playSoundForRingerMuted:", (self, orig, muted) => { if (free() || !ringer(muted ? 1004 : 1005)) orig(); });
function any(self, orig, feedback) {
  if (free() || !feedback) return orig();
  const name = (/[A-Za-z_]\w*/.exec(String(self)) || ["?"])[0], kind = PRIVATE.find(([pattern]) => pattern.test(name))[1];
  note(name + (kind ? "" : ": left as it is"));
  if (kind) boosted(kind(self), 1, orig); else orig();
}
// The name of the method on iOS 26.1, and what it was called before. One of them is enough.
const PLAY = ["_playFeedback:withMinimumIntervalPassed:since:prefersRegularPace:atLocation:", "_playFeedback:atLocation:", "_playFeedback:withMinimumIntervalPassed:since:atLocation:"];
const central = PLAY.filter(sel => listen("UIFeedbackGenerator", sel, any)).length;

// ---- new taps, where iOS has none ----
// Each has a switch, and one slider sets how strong they are. `gap` keeps a burst of calls from becoming a buzz.
const last = {};
function extra(key, share, strong, gap = 80) {
  if (!on || !taps || !pref(key)) return false;
  const now = Date.now(), amount = percent("extra") * share;
  if (now - (last[key] || 0) < gap) return false;
  last[key] = now; note("new tap: " + key);
  if (amount > 0) tap(strong ? taps.strong : taps.soft, amount);
  return amount > 0;
}
const quietly = (what, fn) => { try { return fn(); } catch (e) { note(what + " failed: " + e); return null; } };

// The Home Screen and folders with more than one page. iOS changes the page when it is half way in.
listen("SBFolderController", "folderView:currentPageIndexDidChange:", (self, orig) => { orig(); extra("pages", 0.85, false); });
// Every step, also while a button is held.
for (const sel of ["increaseVolume", "decreaseVolume"]) listen("SBVolumeControl", sel, (self, orig) => { orig(); extra("volume", 0.55, true, 120); });   // one firm tick per press, not a buzz while held

// Not for what has a tap of its own (Face ID, Siri, Silent Mode, the flashlight), nor for the dot of the camera.
const OWN = /IdentifierLock|SBLock|AssistantIsland|Ringer|RecordingIndicator|Flashlight/;
function nameOf(controller) {
  const provider = has(controller, "elementViewProvider") ? controller.elementViewProvider() : null;
  return String(provider) + (has(provider, "elementIdentifier") ? " " + provider.elementIdentifier() : "");
}
listen("SBSystemApertureContainerView", "setElementViewController:", (self, orig, next) => {
  const before = on && pref("island") ? quietly("the island", () => self.elementViewController()) : null;
  orig();
  if (!on || !pref("island") || !!before === !!next) return;
  quietly("the island", () => { if (!OWN.test(nameOf(next || before))) extra("island", next ? 1 : 0.6, false, 500); });
});

// Charger: iOS calls ACPowerChanged when power is connected or removed; the battery state says which way.
let plugged = null;
function charging() {
  const device = cls("UIDevice").currentDevice();
  try { if (!device.isBatteryMonitoringEnabled()) device.setBatteryMonitoringEnabled_(true); } catch (e) {}
  return Number(device.batteryState()) > 1;             // 1 unplugged, 2 charging, 3 full
}
listen("SBUIController", "ACPowerChanged", (self, orig) => {
  orig();
  if (!on || !pref("charger")) return;
  let now; try { now = charging(); } catch (e) { note("charger failed: " + e); return; }
  const was = plugged; plugged = now;
  if (was === null || was === now) return;
  if (extra("charger", 1, true, 300) && now) after(0.14, () => { if (on) tap(taps.strong, percent("extra")); });
});
// Locking the phone: on the side-button press itself, and on auto-lock when the screen times out. The 300 ms gap keeps
// a button press that then locks from tapping twice.
listen("SBLockHardwareButtonActions", "performSinglePressAction", (self, orig) => { orig(); extra("lock", 1, true, 300); });
listen("SBLockScreenManager", "lockUIFromSource:withOptions:completion:", (self, orig) => { orig(); extra("lock", 1, true, 300); });

// ---- settings ----
let round = 0, strength = null;
function sample() {
  if (!on || !taps || !pref("sample")) return;
  const mine = ++round;                      // only the last change counts while a slider moves
  const before = strength; strength = percent("extra");
  if (before !== null && before !== strength) return after(0.4, () => { if (mine === round && on && strength > 0) tap(taps.soft, strength); });
  ["light", "medium", "heavy"].forEach((kind, i) => after(0.4 + i * 0.6, () => { if (mine === round && on) play(kind, 1); }));
}
onPrefs(sample);
onSwitch(value => { on = !!value; round++; sample(); });

after(1, () => {
  const make = style => cls(IMPACT).alloc().initWithStyle_(style);
  taps = { soft: make(MEDIUM), strong: make(HEAVY) };
  log("Haptic Boost", VERSION, "ready on", device.model, device.system + ",", placed.length, "hooks" + (refused.length ? ", not on this iOS: " + refused.join(", ") : ""));
  if (pref("details") || !central) for (const name of ["UIFeedbackGenerator", "_UIFeedback", "_UIFeedbackEngine"]) {
    const c = cls(name); log(name + ":", has(c, "_shortMethodDescription") ? String(c.call("_shortMethodDescription")).slice(0, 6000) : "not found");
  }
  try { plugged = charging(); } catch (e) {}
  sample();
});
