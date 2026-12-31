// Haptic Boost for jinsb, iOS 27, by Trustcache.
//
// Makes the haptics of SpringBoard easier to feel, for a phone with a weaker motor, without making them all the same.
// Every kind keeps a place of its own: tick < light < medium < heavy, and heavy also gets a second pulse. Nothing goes
// above the strength iOS allows.

const VERSION = "0.1.0";
const SECOND = 0.07;                         // seconds from a heavy tap to its second pulse
const LIGHT = 0, MEDIUM = 1, HEAVY = 2;      // UIImpactFeedbackStyle; 3 is soft and 4 is rigid
const KIND = ["light", "medium", "heavy", "light", "medium"];

const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
const percent = key => Math.min(100, Math.max(0, Number(pref(key)) || 0)) / 100;

// The strengths of the kinds. A weaker kind always stays at least a fifth below the next one, whatever the sliders say.
function strengths() {
  const medium = Math.max(0.3, percent("medium")), light = Math.min(percent("light"), medium * 0.8);
  return { heavy: 1, medium, light, tick: Math.min(percent("tick"), light * 0.8) };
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
  if (!(amount > 0)) return false;
  tap(kind === "heavy" || kind === "medium" ? taps.strong : taps.soft, amount);
  if (kind === "heavy" && pref("double")) after(SECOND, () => tap(taps.strong, amount));
  return true;
}

// ---- which kind a generator is ----
// iOS has no public way to ask. A generator is looked at once, after its first tap, so that no tap has to wait.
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
  known.set(name, "medium");
  after(0.05, () => learn(generator, name));
  return "medium";
}

// ---- hooks ----
let on = true, seen = 0; const refused = [], placed = [];
function listen(name, sel, fn) { (hook(name, sel, fn) ? placed : refused).push(name + " " + sel); }
// iOS's own tap plays when ours cannot.
function boosted(kind, intensity, orig) {
  if (seen < 5) { seen++; log("tap:", kind, intensity.toFixed(2)); }
  if (!play(kind, intensity)) orig();
}
const free = () => ours || !on;
const IMPACT = "UIImpactFeedbackGenerator";
listen(IMPACT, "impactOccurred", (self, orig) => { if (free()) orig(); else boosted(kindOf(self), 1, orig); });
listen(IMPACT, "impactOccurredWithIntensity:", (self, orig, i) => { if (free()) orig(); else boosted(kindOf(self), i, orig); });
listen(IMPACT, "impactOccurredAtLocation:", (self, orig) => { if (free()) orig(); else boosted(kindOf(self), 1, orig); });
listen(IMPACT, "impactOccurredWithIntensity:atLocation:", (self, orig, i) => { if (free()) orig(); else boosted(kindOf(self), i, orig); });
for (const sel of ["selectionChanged", "selectionChangedAtLocation:"])
  listen("UISelectionFeedbackGenerator", sel, (self, orig) => { if (free()) orig(); else boosted("tick", 1, orig); });

// ---- settings ----
let round = 0;
function sample() {
  if (!on || !taps || !pref("sample")) return;
  const mine = ++round;                      // only the last change counts while a slider moves
  ["light", "medium", "heavy"].forEach((kind, i) => after(0.4 + i * 0.6, () => { if (mine === round && on) play(kind, 1); }));
}
onPrefs(sample);
onSwitch(value => { on = !!value; round++; sample(); });

after(1, () => {
  const make = style => cls(IMPACT).alloc().initWithStyle_(style);
  taps = { soft: make(MEDIUM), strong: make(HEAVY) };
  log("Haptic Boost", VERSION, "ready on", device.model, device.system + ",", placed.length, "hooks" + (refused.length ? ", not on this iOS: " + refused.join(", ") : ""));
  if (pref("details")) for (const name of ["UIFeedbackGenerator", IMPACT, "UINotificationFeedbackGenerator", "_UIFeedback", "_UIFeedbackEngine"]) {
    const c = cls(name); log(name + ":", has(c, "_shortMethodDescription") ? String(c.call("_shortMethodDescription")).slice(0, 6000) : "not found");
  }
  sample();
});
