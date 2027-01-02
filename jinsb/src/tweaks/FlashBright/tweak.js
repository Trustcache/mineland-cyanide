// Flash Brightness — set the torch to an exact brightness (0.1-100, with decimals) and, if you like, keep it on by default.
// Uses AVFlashlight: setFlashlightLevel:withError: takes 0.0-1.0 (0 turns it off), so the percentage maps to level/100.
const VERSION = "0.5.0";
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || lo));
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
function attempt(what, fn) { try { return fn(); } catch (e) { log(what, "failed:", e); return null; } }
let on = true, torch = null;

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

// AVFlashlight reaches the torch through an XPC link to mediaserverd that is set up asynchronously, so touching it during inject
// (before the link is ready) can respring. Everything below is therefore deferred off the inject path and retried a couple of
// times until the level sticks. "keep" still holds the torch on by default; it just comes on a moment after load.
function drive() {
  if (on && pref("keep")) return setBright(bright());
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
