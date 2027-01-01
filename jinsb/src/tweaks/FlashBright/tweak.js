// Flash Brightness — set the torch to an exact brightness (1-100, with decimals) and, if you like, keep it on by default.
// Uses AVFlashlight: setFlashlightLevel:withError: takes 0.0-1.0 (0 turns it off), so 1-100 maps to level/100.
const VERSION = "0.1.0";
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
function bright() { return clamp(Number(pref("level")), 1, 100) / 100; }   // 0.01 .. 1.00
function setBright(level) {
  const t = flash(); if (!t) return false;
  return attempt("the flashlight", () => t.setFlashlightLevel_withError_(level, 0)) !== false;
}
function lightOff() {
  const t = flash(); if (!t) return;
  attempt("off", () => { if (has(t, "turnPowerOff")) t.turnPowerOff(); else t.setFlashlightLevel_withError_(0, 0); });
}
// When on and "keep" is set, hold the torch at the chosen brightness. Otherwise leave it off. Runs at load (so it comes on
// by default after a respring or inject) and again whenever the brightness or the keep switch changes.
function apply() {
  if (on && pref("keep")) setBright(bright());
  else lightOff();
}

onSwitch(value => { on = !!value; apply(); });
onPrefs(apply);
apply();
const ready = !!(cls("AVFlashlight") && cls("AVFlashlight").call("hasFlashlight"));
log("Flash Brightness", VERSION, "on", device.model, device.system + ":", ready ? ("brightness " + Math.round(bright() * 100) + "%, keep " + (pref("keep") ? "on" : "off")) : "no flashlight on this device");
