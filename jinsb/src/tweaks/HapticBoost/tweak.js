// Haptic Boost for jinsb, iOS 27, by Trustcache.
//
// Makes SpringBoard's native haptics as strong as the Taptic Engine allows, for a phone with a weak motor. Every impact,
// selection and press is replaced with the heavy (strongest) setting at full intensity, and can stack two or three pulses a
// few milliseconds apart so a weak motor feels like one harder thud. Notification melodies (success/warning/error) are left
// alone so they still feel right.
//
// Battery: this only ever fires in response to a haptic iOS was already going to play. There is NO polling, NO timer loop, and
// it never "prepares"/pre-warms the engine (the one thing that actually drains battery). Each extra pulse is a few ms of motor,
// so stacking costs effectively nothing and nothing at all happens while the phone is idle.

const VERSION = "0.8.0";
const HEAVY = 2;                              // UIImpactFeedbackStyle: strongest amplitude (3 soft, 4 rigid, 0/1 light/medium)
const GAP = 0.05;                            // seconds between stacked pulses — close enough to feel like one bigger hit
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || lo));
const strength = () => clamp(pref("strength"), 0, 100) / 100;
const punches = () => Math.round(clamp(pref("punch"), 1, 3));

let gen = null, ours = false;
function pulse(amount) { ours = true; try { gen.call("impactOccurredWithIntensity:", amount); } finally { ours = false; } }
// The strongest tap we can make: N heavy pulses at the set strength. Whatever the app asked for (light/medium/heavy) becomes
// full strength — the whole point is a weak motor hitting hard.
function boost() {
  if (!gen) return false;
  const amount = strength();
  if (!(amount > 0)) return true;            // 0 = silent
  pulse(amount);
  const n = punches();
  for (let i = 1; i < n; i++) after(GAP * i, () => pulse(amount));
  return true;
}

// ---- hooks ----
let on = true; const refused = [], placed = [], seen = new Map();
function listen(name, sel, fn) { const ok = hook(name, sel, fn); (ok ? placed : refused).push(name + " " + sel); return ok; }
function note(line) { const t = seen.get(line) || 0; if (t < 3 && seen.size < 60) { seen.set(line, t + 1); log(line); } }
function untouched(orig, args = []) { const was = ours; ours = true; try { orig(...args); } finally { ours = was; } }
const free = () => ours || !on;              // our own pulses, and the off state, pass straight through
function hit(label, orig) { note("tap: " + label); if (!boost()) untouched(orig); }

const IMPACT = "UIImpactFeedbackGenerator";
for (const sel of ["impactOccurred", "impactOccurredWithIntensity:", "impactOccurredAtLocation:", "impactOccurredWithIntensity:atLocation:"])
  listen(IMPACT, sel, (self, orig) => { if (free()) orig(); else hit("impact", orig); });
for (const sel of ["selectionChanged", "selectionChangedAtLocation:"])
  listen("UISelectionFeedbackGenerator", sel, (self, orig) => { if (free()) orig(); else hit("selection", orig); });

// Silent-mode switch: iOS plays it as a private notification (1004 on, 1005 off). Boost it too, if the ringer slider is up.
const RINGER = { 1004: [0, 0.1, 0.2], 1005: [0] };
function ringer(type) {
  if (!gen) return false;
  const amount = clamp(pref("ringer"), 0, 100) / 100; note("silent mode " + (type === 1004 ? "on" : "off"));
  if (amount > 0) for (const at of RINGER[type]) if (at) after(at, () => pulse(amount)); else pulse(amount);
  return true;
}
const direct = listen("UINotificationFeedbackGenerator", "_privateNotificationOccurred:", (self, orig, type) => {
  if (free()) return orig();
  if (RINGER[type] && ringer(type)) return;
  note("event " + type + ": left as it is"); untouched(orig);        // success/warning/error melodies stay as they are
});
if (!direct) listen("SBRingerControl", "_playSoundForRingerMuted:", (self, orig, muted) => { if (free() || !ringer(muted ? 1004 : 1005)) orig(); });

// Everything routes through one UIFeedbackGenerator method; boost all of it except the notification melodies.
const LEAVE = /Notification/;
function any(self, orig, feedback) {
  if (free() || !feedback) return orig();
  const name = (/[A-Za-z_]\w*/.exec(String(self)) || ["?"])[0];
  if (LEAVE.test(name)) { note(name + ": left as it is"); return untouched(orig); }
  hit(name, orig);
}
const PLAY = ["_playFeedback:withMinimumIntervalPassed:since:prefersRegularPace:atLocation:", "_playFeedback:atLocation:", "_playFeedback:withMinimumIntervalPassed:since:atLocation:"];
const central = PLAY.filter(sel => listen("UIFeedbackGenerator", sel, any)).length;

// ---- settings ----
let round = 0;
function sample() {
  if (!on || !gen || !pref("sample")) return;
  const mine = ++round;                      // only the last change counts while a slider moves
  after(0.4, () => { if (mine === round && on) boost(); });
}
onPrefs(sample);
onSwitch(value => { on = !!value; round++; sample(); });

after(1, () => {                             // after inject settles; creating the generator here, once, never pre-warms the motor
  gen = cls(IMPACT).alloc().initWithStyle_(HEAVY);
  log("Haptic Boost", VERSION, "ready on", device.model, device.system + ",", placed.length, "hooks" + (refused.length ? ", not on this iOS: " + refused.join(", ") : ""));
  if (!central) log("note: the central feedback method wasn't found on this iOS; some system haptics may be unboosted");
  sample();
});
