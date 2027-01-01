// Liquid Island for jinsb, iOS 27, by Trustcache.
//
// Puts Apple's own Liquid Glass (UIGlassEffect) behind what the Dynamic Island shows. iOS keeps one container per
// island or bubble and tells it which activity it shows, so the glass comes and goes with the activity, and a second
// bubble gets its own. It sits behind the island, grows and shrinks with it, and is a little bigger on every side: the
// cameras are as high as the island, so they would cover the bright edge of glass that has the same size.
// Made to go with i-shaped for Cyanide, which opens the gap between the cameras.

const VERSION = "0.2.0", CONTAINER = "SBSystemApertureContainerView", TAG = 7118;
const Glass = cls("UIGlassEffect"), Color = cls("UIColor"), View = cls("UIView");
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
let on = true;

// ---- the glass ----
function effect() {
  const glass = Glass.effectWithStyle_(pref("style") === "Frosted" ? 0 : 1);
  const dark = Math.min(80, Math.max(0, Number(pref("dark")) || 0)) / 100;
  if (dark) glass.setTintColor_(Color.colorWithWhite_alpha_(0, dark));
  return glass;
}
// The island is a pill until it is as high as the roundest corner that iOS gives it. The glass has the same shape.
function fit(container, glass) {
  const box = container.bounds(), more = Math.min(8, Math.max(0, Number(pref("size")) || 0));
  glass.setFrame_([box[0] - more, box[1] - more, box[2] + 2 * more, box[3] + 2 * more]);
  const config = cls("UICornerConfiguration");
  if (!has(config, "capsuleConfigurationWithMaximumRadius:") || !has(glass, "setCornerConfiguration:")) return;
  const kind = cls(CONTAINER), sel = "_defaultCornerRadiusForBounds:inWindow:";
  const most = has(kind, sel) ? Number(kind.call(sel, [0, 0, 1000, 1000], container.window())) : 0;
  glass.setCornerConfiguration_(config.capsuleConfigurationWithMaximumRadius_((most > 10 && most < 200 ? most : 44) + more));
}
function make(container) {
  const glass = cls("UIVisualEffectView").alloc().initWithEffect_(null);
  glass.setTag_(TAG);
  glass.setUserInteractionEnabled_(false);
  glass.setOverrideUserInterfaceStyle_(2);               // dark: the island's text and symbols are light
  glass.setAutoresizingMask_(18);                        // width and height follow, also while iOS animates them
  fit(container, glass);
  whenGone(glass, "removeFromSuperview", 0);
  container.insertSubview_atIndex_(glass, 0);
  return glass;
}

// ---- the black of the island ----
// Backgrounds are hidden. The black behind icons belongs to the apps, so a colour filter turns darkness into
// transparency: alpha = red + green + blue. i-shaped does the same; what it did already is left alone.
const NAME = "liquidisland", BACKGROUNDS = ["subBackgroundGroupingView", "backgroundGroupingView"];
let clearer;
function filter() {
  if (clearer !== undefined) return clearer;
  clearer = null;
  const value = cls("NSValue"), kind = cls("CAFilter");
  if (has(value, "valueWithCAColorMatrix:") && kind) {
    clearer = kind.filterWithType_("colorMatrix");
    clearer.setName_(NAME);
    clearer.setValue_forKey_(value.valueWithCAColorMatrix_([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 1, 0, 0]), "inputColorMatrix");
  } else log("no colour filter");
  return clearer;
}
function black(container, hide) {
  for (const key of BACKGROUNDS) {
    const view = container.valueForKey_(key);
    if (!view || !!view.isHidden() === hide) continue;
    if (hide) whenGone(view, "setHidden:", 0);
    view.setHidden_(hide);
  }
  const content = container.valueForKey_("rotatingContentView"), layer = content && content.layer();
  if (!layer) return;
  const have = layer.filters() || [], ours = have.length === 1 && String(have[0].name()) === NAME;
  if (hide && !have.length && filter()) { whenGone(layer, "setFilters:", 0); layer.setFilters_([filter()]); }
  else if (!hide && ours) layer.setFilters_(null);
}

// ---- following the island ----
// iOS repeats itself a lot, so a container that is right already costs three messages.
function dress(container, animated, again) {
  const full = on && !!container.elementViewController();
  let glass = container.viewWithTag_(TAG);
  if (!glass) {
    if (!full) return;
    black(container, true);
    glass = make(container);
  } else if (again) fit(container, glass);
  else if (!!glass.effect() === full) return;
  const next = full ? effect() : null;
  // Only inside a hook does SpringBoard wait, so only there nothing else can slip into the animation.
  if (animated && has(View, "beginAnimations:context:")) {
    View.beginAnimations_context_(null, null);
    View.setAnimationDuration_(full ? 0.35 : 0.25);
    glass.setEffect_(next);
    View.commitAnimations();
  } else glass.setEffect_(next);
  if (notes < 12) { notes++; log(full ? "glass on" : "glass off"); }
}
let notes = 0;
function all(again) { for (const container of views(CONTAINER)) try { dress(container, false, again); } catch (e) { log("an island was skipped:", e); } }
function undress() {
  for (const container of views(CONTAINER)) {
    const glass = container.viewWithTag_(TAG);
    if (!glass) continue;
    glass.removeFromSuperview();
    black(container, false);
  }
}

if (!Glass) log("there is no Liquid Glass on this iOS");
else {
  const hooked = hook(CONTAINER, "setElementViewController:", (self, orig) => {
    orig();
    try { dress(self, true, false); } catch (e) { log("an island was skipped:", e); }
  });
  all(false);
  log("Liquid Island", VERSION, hooked ? "ready on" : "cannot follow the island on", device.model, device.system);
  let round_ = 0;
  onPrefs(() => { const mine = ++round_; after(0.15, () => { if (mine === round_ && on) all(true); }); });
  onSwitch(value => { on = !!value; if (on) all(true); else undress(); });
}
