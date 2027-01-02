// Action Button for jinsb, iOS 27, by Trustcache. One tweak that owns the Action Button: one press, two presses, and a
// special case for the AirPods. Replaces RealActionButton (remove that one).
//
// - One press: if the AirPods are connected, switch them between Noise Cancellation and Transparency. If not, do the
//   one-press action you set (Screenshot, Flashlight, open an App, run a Shortcut, or Nothing).
// - Two presses: the two-press action you set.
// - Hold: whatever iOS is set to do (we don't touch it).
//
// The single press is iOS's _performActionForEvent:2. We catch it, count presses for the time you set, and do our own
// thing instead of iOS's. Nothing is stored; a respring undoes it.

const VERSION = "0.8.0", BUTTON = "SBActionHardwareButton", COORD = "SBHardwareButtonCoordinator";
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || lo));
function attempt(what, fn) { try { return fn(); } catch (e) { log(what, "failed:", e); return null; } }
function klass(names) { for (const n of names) { const c = cls(n); if (c) return [n, c]; } return [null, null]; }   // first class name that resolves
let on = true, told = false;

// ---- the actions ----
let shotManager = null, torch = null;
const SHOT_MGR = ["SBScreenshotManager", "SBSUIScreenshotManager", "SBMainScreenshotManager", "SBScreenshotController"];
const SHOT_DS = ["SBScreenshotManagerDataSource", "SBMainDisplayScreenshotManagerDataSource"];
function screenshot() {
  const [dn, Data] = klass(SHOT_DS), [mn, Mgr] = klass(SHOT_MGR);
  if (!Data || !Mgr) return log("screenshot: not found on this iOS, dataSource =", String(dn), "manager =", String(mn));
  if (!has(Mgr, "alloc")) return log("screenshot: no alloc on", mn);
  const ds = has(Data, "alloc") ? Data.alloc().init() : null;
  shotManager = has(Mgr.alloc(), "initWithDataSource:") ? Mgr.alloc().initWithDataSource_(ds) : Mgr.alloc().init();
  if (!has(shotManager, "saveScreenshots")) return log("screenshot: no saveScreenshots on", mn);
  shotManager.saveScreenshots();
  log("screenshot: saved via", mn);
}
// Native silent toggle: read the current ringer state from SpringBoard's cache, flip it through AVSystemController. SpringBoard
// observes that change and shows its own ringer HUD — the native Action-Button behaviour, not the Control Center toggle.
function silent() {
  const Cache = cls("SBAVSystemControllerCache"), cache = Cache && has(Cache, "sharedInstance") ? Cache.sharedInstance() : null;
  if (!cache || !has(cache, "isRingerMuted")) return log("silent: can't read the ringer state on this iOS");
  const muted = !!cache.isRingerMuted();
  const AV = cls("AVSystemController"), av = AV && has(AV, "sharedAVSystemController") ? AV.sharedAVSystemController() : null;
  if (av && has(av, "setSilentMode:untilTime:reason:clientType:")) {
    av.setSilentMode_untilTime_reason_clientType_(!muted, 0, "Trustcache Action Button", 1);
    return log("silent: toggled", muted ? "off" : "on");
  }
  log("silent: no setSilentMode API on this iOS");
}
function flashlight() {
  const Flash = cls("AVFlashlight");
  if (!Flash || !Flash.call("hasFlashlight")) return log("no flashlight here");
  if (!torch) torch = Flash.alloc().init();
  const level = Number(torch.flashlightLevel());
  torch.setFlashlightLevel_withError_(level > 0 ? 0 : 1, 0);
}
function workspace() { const W = cls("LSApplicationWorkspace"); return W && has(W, "defaultWorkspace") ? W.defaultWorkspace() : null; }
function openApp(id) { const w = workspace(); if (w && id) w.openApplicationWithBundleID_(id); else log("no app id set"); }
function runShortcut(name) {
  const w = workspace(), URL = cls("NSURL");
  if (!w || !URL || !name) return log("no shortcut name set");
  const url = URL.URLWithString_("shortcuts://run-shortcut?name=" + encodeURIComponent(name));
  if (has(w, "openURL:withOptions:error:")) w.openURL_withOptions_error_(url, null, 0);
  else if (has(w, "openSensitiveURL:withOptions:error:")) w.openSensitiveURL_withOptions_error_(url, null, 0);
}
function perform(action, value) {
  if (action === "Screenshot") return attempt("screenshot", screenshot);
  if (action === "Flashlight") return attempt("flashlight", flashlight);
  if (action === "App") return attempt("app", () => openApp(value));
  if (action === "Shortcut") return attempt("shortcut", () => runShortcut(value));
  if (action === "Silent") return attempt("silent", silent);
  // "Nothing": nothing
}

// ---- AirPods: switch Noise Cancellation <-> Transparency ----
function items(array) {
  const out = [];
  if (!has(array, "count")) return out;
  const n = Number(array.count());
  for (let i = 0; i < n && i < 12; i++) out.push(array.objectAtIndex_(i));
  return out;
}
const AV_CTX = ["AVOutputContext", "MPAVOutputContext", "MPCAVOutputContext", "MRAVOutputDeviceManager"];
function airpods() {
  const [cn, Context] = klass(AV_CTX);
  if (!Context) { if (!told) { told = true; log("airpods: no output-context class found in SpringBoard (AV framework not loaded)"); } return null; }
  log("airpods: using", cn);
  const name = d => { for (const k of ["name", "deviceName", "modelID"]) if (has(d, k)) { const v = d.call(k); if (v) return String(v); } return "device"; };
  for (const getter of ["sharedSystemAudioContext", "sharedAudioPresentationOutputContext"]) {
    if (!has(Context, getter)) { log("airpods:", getter, "missing"); continue; }
    const context = Context.call(getter);
    if (!context) { log("airpods:", getter, "gave no context"); continue; }
    const devices = [];
    if (has(context, "outputDevice") && context.outputDevice()) devices.push(context.outputDevice());
    if (has(context, "outputDevices")) for (const d of items(context.outputDevices())) devices.push(d);
    log("airpods:", getter, "has", String(devices.length), "device(s)");
    for (const device of devices) {
      const hasModes = has(device, "availableBluetoothListeningModes");
      const modes = hasModes ? items(device.availableBluetoothListeningModes()) : [];
      log("airpods: -", name(device), "modes:", hasModes ? (modes.map(m => String(m).replace(/.*ListeningMode/, "")).join(",") || "(none)") : "(no modes selector)");
      if (modes.length) return device;
    }
  }
  log("airpods: no connected device exposes listening modes (AirPods may need to be the active audio route)");
  return null;
}
function switchAirpods() {
  const device = attempt("the AirPods", airpods);
  if (!device) return false;
  const modes = items(device.availableBluetoothListeningModes()), find = re => modes.find(m => re.test(String(m)));
  const nc = find(/NoiseCancell/i), clear = find(/Transparen/i), off = pref("off") ? find(/\bOff\b|ListeningModeOff|Normal/i) : null;
  if (!nc || !clear) { log("AirPods have no Noise Cancellation or Transparency to switch"); return true; }
  const current = has(device, "currentBluetoothListeningMode") ? String(device.currentBluetoothListeningMode()) : "";
  const target = off ? (/NoiseCancell/i.test(current) ? clear : /Transparen/i.test(current) ? off : nc)
                     : (/NoiseCancell/i.test(current) ? clear : nc);
  attempt("the switch", () => {
    if (has(device, "setCurrentBluetoothListeningMode:error:")) device.setCurrentBluetoothListeningMode_error_(target, 0);
    else if (has(device, "setCurrentBluetoothListeningMode:")) device.setCurrentBluetoothListeningMode_(target);
  });
  log("AirPods switched to", String(target).replace(/.*ListeningMode/, ""));
  return true;
}

// ---- one press vs two ----
let count = 0, token = 0;
function onePress() { log("one press: airpods =", String(pref("airpods")), "single =", String(pref("single"))); if (pref("airpods") && attempt("AirPods", switchAirpods)) { log("one press: handled by AirPods"); return; } log("one press: doing", String(pref("single"))); perform(pref("single"), pref("singleValue")); }
function twoPresses() { perform(pref("double"), pref("doubleValue")); }
function press() {
  count++;
  if (count >= 2) { count = 0; token++; return attempt("two presses", twoPresses); }   // the second press: act now, cancel the wait
  const mine = ++token, delay = clamp(pref("delay"), 0.15, 0.8);
  after(delay, () => { if (mine === token && on) { count = 0; attempt("one press", onePress); } });
}

// iOS decides whether to run its own Action-button action from buttonShouldStart:"Action" on button-down: if it returns
// NO, iOS sets _inhibitActions and does nothing for the whole press (down, long-press, up) while still creating and
// invalidating the button's assertion normally. So we make it return NO and then owns the button ourselves — no stuck
// button, no double action, and no poking private ivars (which resprung).
let held = false, placed = 0;
const owned = hook(COORD, "buttonShouldStart:", (self, orig, which) => (on && /Action/i.test(String(which))) ? 0 : orig());
hook(BUTTON, "performActionsForButtonLongPress:", (self, orig, longPress) => { held = true; orig(); });
if (hook(BUTTON, "performActionsForButtonUp:", (self, orig, up) => {
  orig();                                               // always clean up (invalidates the assertion), so the button never sticks
  if (!on) return;
  if (held) { held = false; return; }                   // this release ended a hold: iOS already handled the cleanup, don't count it
  log("button: tap");
  attempt("the press", press);
})) placed++;
if (!owned) log("could NOT inhibit the stock action; set the Action Button to Nothing in Settings so it doesn't fire too");

onSwitch(value => { on = !!value; if (!on) { count = 0; token++; } });
log("Action Button", VERSION, "on", device.model, device.system + ":", placed ? "watching the Action Button" : "could NOT watch the Action Button on this iOS");
// one-time probe: which screenshot / audio-route classes actually exist here, so the names can be fixed if the defaults miss
const PROBE = ["SBScreenshotManager", "SBScreenshotManagerDataSource", "SBSUIScreenshotManager", "SBMainScreenshotManager", "SBScreenshotController", "AVOutputContext", "MPAVOutputContext", "MPCAVOutputContext", "MRAVOutputDeviceManager", "AVSystemController", "SBAVSystemControllerCache"];
after(2, () => log("classes present:", PROBE.filter(n => cls(n)).join(", ") || "none"));
