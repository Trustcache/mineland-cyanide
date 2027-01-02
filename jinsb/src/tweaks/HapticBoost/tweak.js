// Haptic Boost for jinsb, iOS 27, by Trustcache.
//
// Strengthens SpringBoard's native haptics on a phone with a weak motor. Each kind of haptic ("part") has its own switch and
// its own Strong / Medium / Small level, so you tune exactly which ones get boosted and how hard. A boosted tap plays on the
// heavy (strongest) motor setting; Strong also stacks a second pulse a few ms later so it lands as one harder thud. A part
// switched off is left exactly as iOS plays it.
//
// Parts: impact (taps/bumps), selection (pickers & scrolling), keyboard, press (buttons, long-press, toggles), edge (scroll
// limits), alert (success/warning/error — off by default so the melodies survive), ringer (the silent switch).
//
// Battery: this only ever fires in response to a haptic iOS was already going to play. No polling, no timer loop, and it never
// "prepares"/pre-warms the engine (the one thing that would drain battery). Extra pulses are a few ms of motor each, so nothing
// happens while the phone is idle and boosting costs effectively nothing.

const VERSION = "0.9.0";
const HEAVY = 2;                              // UIImpactFeedbackStyle: strongest amplitude
const GAP = 0.05;                            // seconds between stacked pulses — close enough to feel like one bigger hit
const LEVEL = { strong: [1, 2], medium: [0.7, 1], small: [0.4, 1] };   // name -> [intensity 0..1, pulse count]
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);

let gen = null, ours = false;
function pulse(amount) { ours = true; try { gen.call("impactOccurredWithIntensity:", amount); } finally { ours = false; } }
// A part's current setting: null if its switch is off (leave it to iOS), else [intensity, pulses] for its chosen level.
function setting(part) {
  if (!pref(part + "On")) return null;
  const name = String(pref(part + "Level") || "strong").toLowerCase();
  return LEVEL[/strong/.test(name) ? "strong" : /med/.test(name) ? "medium" : "small"];
}
// Play a part at its level: N heavy pulses at the set intensity. Returns false when the part is off, so the caller lets the
// original native haptic play instead.
function boost(part) {
  const lvl = setting(part); if (!lvl || !gen) return false;
  const [amount, pulses] = lvl;
  pulse(amount);
  for (let i = 1; i < pulses; i++) after(GAP * i, () => pulse(amount));
  return true;
}

// ---- hooks ----
let on = true; const refused = [], placed = [], seen = new Map();
function listen(name, sel, fn) { const ok = hook(name, sel, fn); (ok ? placed : refused).push(name + " " + sel); return ok; }
function note(line) { const t = seen.get(line) || 0; if (t < 3 && seen.size < 60) { seen.set(line, t + 1); log(line); } }
function untouched(orig, args = []) { const was = ours; ours = true; try { orig(...args); } finally { ours = was; } }
const free = () => ours || !on;              // our own pulses, and the off state, pass straight through
function hit(part, orig) { note("tap: " + part); if (!boost(part)) untouched(orig); }

const IMPACT = "UIImpactFeedbackGenerator";
for (const sel of ["impactOccurred", "impactOccurredWithIntensity:", "impactOccurredAtLocation:", "impactOccurredWithIntensity:atLocation:"])
  listen(IMPACT, sel, (self, orig) => { if (free()) orig(); else hit("impact", orig); });
for (const sel of ["selectionChanged", "selectionChangedAtLocation:"])
  listen("UISelectionFeedbackGenerator", sel, (self, orig) => { if (free()) orig(); else hit("selection", orig); });

// Silent-mode switch: iOS plays it as a private notification (1004 on, 1005 off); its own 3-/1-pulse pattern at the ringer level.
const RINGER = { 1004: [0, 0.1, 0.2], 1005: [0] };
function ringer(type) {
  const lvl = setting("ringer"); if (!lvl || !gen) return false;
  const amount = lvl[0]; note("silent mode " + (type === 1004 ? "on" : "off"));
  for (const at of RINGER[type]) if (at) after(at, () => pulse(amount)); else pulse(amount);
  return true;
}
const direct = listen("UINotificationFeedbackGenerator", "_privateNotificationOccurred:", (self, orig, type) => {
  if (free()) return orig();
  if (RINGER[type]) { if (ringer(type)) return; return untouched(orig); }
  note("alert " + type); if (!boost("alert")) untouched(orig);        // success/warning/error melodies, off by default
});
if (!direct) listen("SBRingerControl", "_playSoundForRingerMuted:", (self, orig, muted) => { if (free() || !ringer(muted ? 1004 : 1005)) orig(); });

// Everything else routes through one UIFeedbackGenerator method; classify it to a part and boost (or leave) accordingly.
const PARTS = [
  [/Notification/, "alert"], [/Keyboard/, "keyboard"], [/Click|Button/, "press"], [/Edge/, "edge"],
  [/Selection|Slider|Snapping|Modulation/, "selection"], [/Impact/, "impact"], [/./, "impact"],
];
function any(self, orig, feedback) {
  if (free() || !feedback) return orig();
  const name = (/[A-Za-z_]\w*/.exec(String(self)) || ["?"])[0];
  const part = PARTS.find(([re]) => re.test(name))[1];
  hit(part, orig);
}
const PLAY = ["_playFeedback:withMinimumIntervalPassed:since:prefersRegularPace:atLocation:", "_playFeedback:atLocation:", "_playFeedback:withMinimumIntervalPassed:since:atLocation:"];
const central = PLAY.filter(sel => listen("UIFeedbackGenerator", sel, any)).length;

// ---- settings ----
let round = 0;
function sample() {
  if (!on || !gen || !pref("sample")) return;
  const mine = ++round;                      // only the last change counts while a slider moves
  after(0.4, () => { if (mine === round && on) boost("impact"); });
}
onPrefs(sample);
onSwitch(value => { on = !!value; round++; sample(); });

after(1, () => {                             // after inject settles; creating the generator here, once, never pre-warms the motor
  gen = cls(IMPACT).alloc().initWithStyle_(HEAVY);
  log("Haptic Boost", VERSION, "ready on", device.model, device.system + ",", placed.length, "hooks" + (refused.length ? ", not on this iOS: " + refused.join(", ") : ""));
  if (!central) log("note: the central feedback method wasn't found on this iOS; some system haptics may be unboosted");
  sample();
});
