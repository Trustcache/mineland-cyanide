// Flash Brightness — set the torch to an exact brightness (1-100, with decimals) and, if you like, keep it on by default.
// Uses AVFlashlight: setFlashlightLevel:withError: takes 0.0-1.0 (0 turns it off), so 1-100 maps to level/100.
// Optional beam focus: the Pro phones' adjustable beam is setBeamWidth:, gated by a gestalt-derived support flag. That flag
// and the min/max aren't exposed as methods, so we discover the range on-device — beamWidth() after init is the minimum,
// and we probe upward for the maximum. If nothing above the minimum sticks, the device doesn't expose beam control.
const VERSION = "0.4.0";
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || lo));
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
function attempt(what, fn) { try { return fn(); } catch (e) { log(what, "failed:", e); return null; } }
let on = true, torch = null, range = null;

function flash() {
  const Flash = cls("AVFlashlight");
  if (!Flash || !Flash.call("hasFlashlight")) return null;
  if (!torch) torch = Flash.alloc().init();                 // kept in a module variable so the torch isn't released and snuffed
  return torch;
}
function bright() { return clamp(Number(pref("level")), 0.1, 100) / 100; }   // 0.001 .. 1.00 (0.1% lets the torch glow as faintly as the hardware allows)
function setBright(level) {
  const t = flash(); if (!t) return false;
  return attempt("the flashlight", () => t.setFlashlightLevel_withError_(level, 0)) !== false;
}
function lightOff() {
  const t = flash(); if (!t) return;
  attempt("off", () => { if (has(t, "turnPowerOff")) t.turnPowerOff(); else t.setFlashlightLevel_withError_(0, 0); });
}

// Work out the beam-width range once, while the torch is on (setBeamWidth: only takes effect when it is). beamWidth() after
// init is the minimum; grow a test value until it stops "sticking" to find a bound, then binary-search the maximum.
function beamRange(t) {
  if (range || !has(t, "setBeamWidth:") || !has(t, "beamWidth")) return range || (range = { ok: false, min: 0, max: 0 });
  const min = Number(t.beamWidth());
  const stick = w => { attempt("beam", () => t.setBeamWidth_(w)); return Math.abs(Number(t.beamWidth()) - w) < 1e-3; };
  let hi = min > 0 ? min : 0.1, last = min;
  for (let i = 0; i < 20; i++) { const n = hi > 0 ? hi * 2 : 0.1; if (stick(n)) { last = n; hi = n; } else break; }
  let a = last, b = hi > last ? hi : (last > 0 ? last * 2 : 0.1);
  if (stick(b)) b = b * 2 || 0.2;
  for (let i = 0; i < 24; i++) { const mid = (a + b) / 2; if (stick(mid)) a = mid; else b = mid; }
  range = { ok: a > min + 1e-3, min, max: a };
  log("beam focus:", range.ok ? ("supported, width range " + min.toFixed(3) + " to " + a.toFixed(3)) : "not exposed on this device");
  return range;
}
function setFocus() {
  const t = flash(); if (!t) return;
  const r = beamRange(t); if (!r.ok) return;
  const width = r.min + clamp(Number(pref("width")), 0, 100) / 100 * (r.max - r.min);   // 0% = narrowest (focused), 100% = widest
  attempt("focus", () => t.setBeamWidth_(width));
}

// AVFlashlight reaches the torch through an XPC link to mediaserverd that is set up asynchronously, so touching it during inject
// (before the link is ready) can respring. Everything below is therefore deferred off the inject path and retried a couple of
// times until the level sticks. "keep" still holds the torch on by default; it just comes on a moment after load.
function drive() {
  if (on && pref("keep")) { if (setBright(bright())) { if (pref("focus")) setFocus(); return true; } return false; }
  lightOff(); return true;
}
let pending = false;
function apply() {
  if (pending) return;
  pending = true;
  let tries = 0;
  const go = () => { tries++; const done = attempt("the flashlight", drive); if (done || tries >= 4) { pending = false; return; } after(1.2, go); };
  after(1.2, go);               // let inject finish and the flashlight server connect before we touch the torch
}

onSwitch(value => { on = !!value; apply(); });
onPrefs(apply);
apply();
const ready = !!(cls("AVFlashlight") && cls("AVFlashlight").call("hasFlashlight"));
log("Flash Brightness", VERSION, "on", device.model, device.system + ":", ready ? ("brightness " + Math.round(bright() * 100) + "%, keep " + (pref("keep") ? "on" : "off")) : "no flashlight on this device");
