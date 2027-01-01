// AirPods Button for jinsb, iOS 27, by Trustcache. One press of the Action Button toggles the AirPods between Noise
// Cancellation and Transparency while they are connected. When they are not, the press does its normal action (whatever
// you set, in iOS or in RealActionButton), because we pass it straight through.
//
// The Action Button's single press is _performActionForEvent:2. We catch it: if the AirPods are there we switch the mode
// and stop the press; if not, we let it run. Nothing is stored; a respring undoes it. No other press (hold, double) is touched.

const VERSION = "0.1.0", BUTTON = "SBActionHardwareButton";
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
function attempt(what, fn) { try { return fn(); } catch (e) { log(what, "failed:", e); return null; } }
let on = true, told = false;

function items(array) {                       // an NSArray to a JS array
  const out = [];
  if (!has(array, "count")) return out;
  const n = Number(array.count());
  for (let i = 0; i < n && i < 12; i++) out.push(array.objectAtIndex_(i));
  return out;
}

// The output device for the AirPods: the one that has listening modes (Noise Cancellation, Transparency, ...).
function airpods() {
  const Context = cls("AVOutputContext");
  if (!Context) { if (!told) { told = true; log("no AVOutputContext, so AirPods control is not available here"); } return null; }
  for (const getter of ["sharedSystemAudioContext", "sharedAudioPresentationOutputContext"]) {
    if (!has(Context, getter)) continue;
    const context = Context.call(getter);
    if (!context) continue;
    const devices = [];
    if (has(context, "outputDevice") && context.outputDevice()) devices.push(context.outputDevice());
    if (has(context, "outputDevices")) for (const d of items(context.outputDevices())) devices.push(d);
    for (const device of devices) {
      if (!has(device, "availableBluetoothListeningModes")) continue;
      const modes = items(device.availableBluetoothListeningModes());
      if (modes.length) return { device, modes };
    }
  }
  return null;
}

// Toggle the connected AirPods between Noise Cancellation and Transparency. Returns true only if AirPods were found.
function toggleModes() {
  const found = attempt("the AirPods", airpods);
  if (!found) return false;
  const { device, modes } = found;
  const find = re => modes.find(m => re.test(String(m)));
  const nc = find(/NoiseCancell/i), clear = find(/Transparen/i), off = pref("off") ? find(/\bOff\b|ListeningModeOff|Normal/i) : null;
  if (!nc || !clear) { log("AirPods have no Noise Cancellation or Transparency to switch between"); return true; }   // connected, but can't toggle; still our press
  const current = has(device, "currentBluetoothListeningMode") ? String(device.currentBluetoothListeningMode()) : "";
  let target;
  if (off) target = /NoiseCancell/i.test(current) ? clear : /Transparen/i.test(current) ? off : nc;    // NC -> Transparency -> Off -> NC
  else target = /NoiseCancell/i.test(current) ? clear : nc;                                             // NC <-> Transparency
  attempt("the switch", () => {
    if (has(device, "setCurrentBluetoothListeningMode:error:")) device.setCurrentBluetoothListeningMode_error_(target, 0);
    else if (has(device, "setCurrentBluetoothListeningMode:")) device.setCurrentBluetoothListeningMode_(target);
  });
  log("AirPods switched to", String(target).replace(/.*ListeningMode/, ""));
  return true;
}

let placed = 0;
if (hook(BUTTON, "_performActionForEvent:interactionTime:", (self, orig, event, time) => {
  if (on && pref("anc") && Number(event) === 2 && attempt("the press", toggleModes)) return;   // single press + AirPods: switch and stop here
  orig();
})) placed++;

onSwitch(value => { on = !!value; });
log("AirPods Button", VERSION, "on", device.model, device.system + ":", placed ? "watching the Action Button" : "could NOT watch the Action Button on this iOS");
