// i-shaped for jinsb, iOS 27, by Trustcache. The "i" look of the iPhone Air, a see-through Dynamic Island, and Apple's
// Liquid Glass behind what the island shows.
//
// Based on the jailbreak tweak "mineland" by 34306 (Huy Nguyen) and Duy Tran Khanh: https://github.com/34306/mineland
// (MIT). The same as i-shaped for Cyanide (mineland.js in this repository, which explains more) and Liquid Island.
//
// What makes the "i" is set once and stays until a respring, also when iOS closes jinsb. What follows the island, the
// glass or the tint, goes away by itself when jinsb does.

const VERSION = "2.2.0", CONTAINER = "SBSystemApertureContainerView";
const Glass = cls("UIGlassEffect"), Color = cls("UIColor"), View = cls("UIView"), Layer = cls("CAGainMapLayer");
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
const between = (value, lo, hi) => Math.min(hi, Math.max(lo, Number(value) || 0));
let on = true, opt = {};
function read() {
  opt = { look: !!pref("look"), search: !!pref("search"), glass: !!pref("glass") && !!Glass, clear: between(pref("glassiness"), 0, 100) / 100, // how dark: 1 - clear, with and without glass
    frost: between(pref("frost"), 0, 100) / 100, outline: !!pref("outline"), more: between(pref("size"), 0, 8), below: !!pref("below"), away: !!pref("away") };
}
function attempt(what, fn) { try { return fn(); } catch (e) { log(what, "failed:", e); return null; } }

// ---- the "i" ----
// CAGainMapLayers tell the display what to do around the cameras. Mode "gainFill" (the empty island), or no such layer
// at all, makes it draw its black pill. The "gainBorder" modes leave the space between the cameras alone. So iOS's
// layers are hidden, and a black one of a single pixel, exactly on the display's grid, takes their place.
// Without that pixel it is the pill again, now also while the island is in use, with the glass around it.
const PIXEL = 1 / 3, SPOT = [PIXEL / 2, PIXEL / 2], MODE = "gainBorderRenderFill", HIDE = "mineland.hide", KEY = "minelandPill";
const SHIFT = "sublayerTransform.translation.y", FAR = -3000, BELOW = 44;

// iOS shows its black views again whenever it lays the island out. A finished animation whose last value stays keeps
// them hidden, without a hook and without touching iOS's own "hidden".
let hiding = null;
function setHidden(view, hide) {
  const layer = view.layer();
  if (!hide) return layer.removeAnimationForKey_(HIDE);
  if (!hiding) {
    hiding = cls("CABasicAnimation").animationWithKeyPath_("hidden");
    hiding.setFromValue_(1);
    hiding.setToValue_(1);
    hiding.setFillMode_("forwards");
    hiding.setRemovedOnCompletion_(false);
  }
  layer.addAnimation_forKey_(hiding, HIDE);
}
function pills(owner, keys) {
  for (const key of keys) {
    const view = owner.valueForKey_(key);
    if (!view) { log("no", key); continue; }
    view.layer().setValue_forKeyPath_(on ? FAR : 0, SHIFT);
    setHidden(view, on);
  }
}
// It works from anywhere on the display. SpringBoard has such a layer too, for when it turns the island off, and has it
// in the corner, which the round edge of the display hides. Screenshots show the corner, so the mask leaves the pixel
// out of them (2) and out of mirrored displays (16 + 1024), as iOS does with the island. Opacity has no effect on it.
function place(pixel) {
  pixel.setPosition_(SPOT);
  if (has(pixel, "setDisableUpdateMask:")) pixel.setDisableUpdateMask_(1042);
  pixel.setOpacity_(1);
}
function ownPill(host) {
  const old = host.valueForKey_(KEY), want = on && opt.look;
  if (want && old) place(old);
  if (want === !!old) return;
  if (old) { old.removeFromSuperlayer(); host.setValue_forKey_(null, KEY); return; }
  const pill = Layer.layer();
  pill.setRenderMode_(MODE);
  pill.setBounds_([0, 0, PIXEL, PIXEL]);
  place(pill);
  host.addSublayer_(pill);
  host.setValue_forKey_(pill, KEY);
}

// The island has a window of its own, and one more for the time while Siri is open.
function parts() {
  const found = { islands: [], curtains: [], bars: [] }, take = (list, item) => { if (!list.some(other => other.isEqual_(item))) list.push(item); };
  const kind = name => cls(name), window = kind("SBSystemApertureWindow"), island = kind("SBSystemApertureViewController");
  const curtain = kind("SBSystemApertureCurtainViewController"), bars = ["SBRecordingIndicatorWindow", "SBStatusBarWindow"].map(kind).filter(Boolean);
  const look = (controller, depth) => {
    if (!controller || depth > 6) return;
    if (controller.isKindOfClass_(island)) return take(found.islands, controller);
    if (curtain && controller.isKindOfClass_(curtain)) return take(found.curtains, controller);
    for (const child of controller.childViewControllers() || []) look(child, depth + 1);
  };
  const windows = list => {
    for (const win of list || []) {
      if (window && win.isKindOfClass_(window)) look(win.rootViewController(), 0);
      else if (bars.some(bar => win.isKindOfClass_(bar))) take(found.bars, win);
    }
  };
  windows(cls("UIWindow").call("allWindowsIncludingInternalWindows:onlyVisibleWindows:", true, false));
  if (!found.islands.length || !found.curtains.length)
    for (const scene of cls("UIApplication").sharedApplication().connectedScenes().allObjects() || []) if (has(scene, "windows")) windows(scene.windows());
  return found;
}
function shape(found) {
  for (const island of found.islands) attempt("the island", () => {
    const view = island.viewIfLoaded(), settings = island.valueForKey_("settings"), back = island.valueForKey_("containerBackgroundParent");
    if (!view) return log("the island is not loaded yet");
    view.layer().setValue_forKeyPath_(!on ? 0 : opt.away ? FAR : opt.below ? BELOW : 0, SHIFT);
    if (back) back.setAlpha_(on ? 0 : 1);
    pills(island, ["magiciansCurtainView", "highLevelMagiciansCurtainView", "containerSubBackgroundParent"]);
    if (has(settings, "setContentBorderEnabled:")) settings.setContentBorderEnabled_(!on);
  });
  for (const curtain of found.curtains) attempt("the curtain", () => {
    const view = curtain.viewIfLoaded(), back = curtain.valueForKey_("highLevelBackgroundParent");
    if (back) { back.setAlpha_(on ? 0 : 1); setHidden(back, on); }
    pills(curtain, ["curtainView", "highLevelSubBackgroundParent"]);
    if (view) ownPill(view.layer());
  });
  // While Siri is open iOS takes the island's windows away, so these two get a pixel as well.
  for (const win of found.bars) attempt("a window", () => ownPill(win.layer()));
}

// ---- black to clear ----
// When an activity leaves, iOS fades in a black picture over it. On glass that is a black spot, and iOS fades the
// activity itself as well, so the picture never gets its opacity.
const ELEMENT = "SAUILayoutSpecifyingElementViewController", SHADOW = "setSensorObscuringShadowProgress:";
const clean = has(cls(ELEMENT), "instancesRespondToSelector:") && !!cls(ELEMENT).call("instancesRespondToSelector:", SHADOW);
if (clean) always(ELEMENT, SHADOW, 0);
else log("no", SHADOW, "so everything in the island gets the colour filter");

// Most activities have no background. The bars of the music player and the big flashlight have a black one, so these get a colour filter that turns darkness into transparency: alpha = red + green + blue. Core Animation gives it the colour without its
// opacity, so a soft edge of white text, or an empty pixel of a video, would count as white. The second part,
// 3.5 * alpha - 3.5, takes that away again. On other activities it would only make the text worse.
const BLACK = /MediaRemote|NowPlaying|apple\.Music|Flashlight/i, LOCK = /SBLock/;
const clearers = {};
function filter(light = 1) {
  if (clearers[light] !== undefined) return clearers[light];
  clearers[light] = null;
  const value = cls("NSValue"), kind = cls("CAFilter");
  if (has(value, "valueWithCAColorMatrix:") && kind) {
    const made = kind.filterWithType_("colorMatrix");
    made.setValue_forKey_(value.valueWithCAColorMatrix_([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, light, light, light, 3.5 * light, -3.5 * light]), "inputColorMatrix");
    clearers[light] = made;
  } else log("no colour filter");
  return clearers[light];
}
const filters = (use, light = 1) => use && filter(light) ? [filter(light)] : null;
// Unlocking shows the face and then a soft glowing orb. Both are one Core Animation package, and a filter over it breaks
// the orb up. The black square of the face is a layer in the package with a black background, so that one is taken away.
// If a package has no such layer, the filter is used after all, and only in the two states with the face.
const TRAILING = "SBLockElementTrailingContentView", DONE = "ishapedFace", WITH_FACE = [0, 1], SET_STATE = "setState:animated:completion:";
const kindOf = thing => (/^<?([\w.]+)/.exec(String(thing)) || ["", "?"])[1];
// "UIExtendedGrayColorSpace 0 1", or "<CGColor 0x1> [<CGColorSpace 0x2> (kCGColorSpaceICCBased; ...)] ( 0 0 0 1 )"
function isBlack(color) {
  const text = String(color).trim(), inner = /\(([-\d.e\s]+)\)\s*$/.exec(text);
  const parts = (inner ? inner[1].trim() : text.replace(/^\S+\s+/, "")).split(/\s+/).map(Number), alpha = parts.pop();
  return alpha > 0.5 && parts.length > 0 && parts.every(part => part >= 0 && part < 0.03);
}
function trailing(root) {
  const queue = [root];
  for (let seen = 0; queue.length && seen < 60; seen++) {
    const view = queue.shift();
    if (kindOf(view) === TRAILING) return view;
    queue.push(...(view.subviews() || []));
  }
  return null;
}
let taken = [], timed = null, trees = 0;
function face(root) {
  const view = trailing(root), packages = view ? view.subviews() || [] : [];
  if (!packages.length) return false;
  for (const one of packages) {
    const top = one.layer();
    if (top.valueForKey_(DONE)) continue;
    const queue = [[top, 0]], tree = []; let found = 0;
    while (queue.length && tree.length < 150) {
      const [layer, depth] = queue.shift(), back = layer.backgroundColor(), color = back ? Color.colorWithCGColor_(back) : null, box = layer.bounds();
      const black = !!color && isBlack(color);
      if (black) { taken.push([layer, color, top]); layer.setBackgroundColor_(null); found++; }
      if (trees < 2) tree.push(depth + " " + kindOf(layer) + " " + String(layer.name() || "-") + " " + Math.round(box[2]) + "x" + Math.round(box[3]) + (color ? " [" + String(color) + "]" : "") + (/contents = /.test(String(layer.debugDescription())) ? " picture" : "") + (black ? " TAKEN" : ""));
      else tree.push("");
      for (const sub of layer.sublayers() || []) queue.push([sub, depth + 1]);
    }
    top.setValue_forKey_(found ? "clear" : "filter", DONE);
    if (trees++ < 2) log("Face ID:", found, "black layer(s) in", tree.join(", "));
  }
  // nothing black in the package that is there now
  const needs = packages.some(one => one.layer().valueForKey_(DONE) === "filter");
  timed = needs && stateHook ? root : null;
  if (timed) timed.layer().setFilters_(filters(on, 2));
  return true;
}
function giveBack() {
  for (const [layer, color, top] of taken) attempt("the face", () => { layer.setBackgroundColor_(color.CGColor()); top.setValue_forKey_(null, DONE); });
  taken = [];
  if (timed) timed.layer().setFilters_(null);
  timed = null;
}
const states = [];
const stateHook = !!cls(TRAILING) && hook(TRAILING, SET_STATE, (self, orig, state) => {
  orig();
  if (states.length < 12) { states.push(state); log("Face ID state", state, timed ? "(filter)" : ""); }
  if (timed) attempt("the face", () => timed.layer().setFilters_(filters(on && WITH_FACE.includes(state), 2)));
});
// The package can be made a moment after the lock shows.
function watchFace(root) {
  let done = attempt("the face", () => face(root));
  for (const time of [0.05, 0.15, 0.4, 1, 2.5]) after(time, () => { if (on && !done) done = attempt("the face", () => face(root)); });
}
const known = [];
function activity(controller) {
  if (!controller || !clean) return;
  const provider = has(controller, "elementViewProvider") ? controller.elementViewProvider() : null;
  const names = [];
  if (provider) names.push(kindOf(provider));
  for (const thing of [provider, has(provider, "element") ? provider.element() : null])
    for (const key of ["clientIdentifier", "elementIdentifier"]) if (has(thing, key)) names.push(String(thing.call(key)));
  const name = [...new Set(names)].join(" ") || "something without a name", dark = BLACK.test(name);
  if (known.length < 30 && !known.includes(name)) { known.push(name); log("shows", name, dark ? "(black to clear)" : ""); }
  if (LOCK.test(name)) {
    controller.view().layer().setFilters_(null);
    if (on) watchFace(controller.view());
  } else if (dark) controller.view().layer().setFilters_(filters(on));
}
function content(container) {
  const view = container.valueForKey_("rotatingContentView");
  if (view) view.layer().setFilters_(filters(on && !clean));
  for (const key of ["blobEnablingBlackFillView", "contentBorderView"]) {
    const black = container.valueForKey_(key);
    if (black) setHidden(black, on);
  }
}

// ---- what is behind the island: glass, or a plain tint with an outline ----
// It is in the island's own view, so it grows and shrinks with it, and it is a little bigger on every side: the cameras
// are as high as the island, so they would cover an edge of the same size. iOS makes one such view for every bubble.
const GLASS = 7118, PLAIN = 7119, FROST = 7120, RADIUS = 20, EDGE = [1.67, 0.35];
const tag = () => opt.glass ? GLASS : PLAIN;
function effect() {
  const glass = Glass.effectWithStyle_(1);                // 1: clear
  if (opt.clear < 1) glass.setTintColor_(Color.colorWithWhite_alpha_(0, 1 - opt.clear));
  return glass;
}
// The island is a pill until it is as high as the roundest corner that iOS gives it.
function fit(container, back) {
  const box = container.bounds(), more = opt.more;
  back.setFrame_([box[0] - more, box[1] - more, box[2] + 2 * more, box[3] + 2 * more]);
  const config = cls("UICornerConfiguration"), kind = cls(CONTAINER), sel = "_defaultCornerRadiusForBounds:inWindow:";
  if (!has(config, "capsuleConfigurationWithMaximumRadius:") || !has(back, "setCornerConfiguration:")) return;
  const most = has(kind, sel) ? Number(kind.call(sel, [0, 0, 1000, 1000], container.window())) : 0;
  back.setCornerConfiguration_(config.capsuleConfigurationWithMaximumRadius_((most > 10 && most < 200 ? most : 44) + more));
}
function paint(back) {
  back.setBackgroundColor_(Color.colorWithWhite_alpha_(0, 1 - opt.clear));
  const layer = back.layer(), line = Color.colorWithWhite_alpha_(1, EDGE[1]);
  layer.setBorderColor_(line.CGColor());
  layer.setBorderWidth_(opt.outline ? EDGE[0] : 0);
}
function make(container) {
  const back = opt.glass ? cls("UIVisualEffectView").alloc().initWithEffect_(null) : View.alloc().initWithFrame_([0, 0, 0, 0]);
  back.setTag_(tag());
  back.setUserInteractionEnabled_(false);
  back.setAutoresizingMask_(18);                         // width and height follow, also while iOS animates them
  if (opt.glass) back.setOverrideUserInterfaceStyle_(2); // dark: the island's text and symbols are light
  else { back.setAlpha_(0); paint(back); }
  fit(container, back);
  whenGone(back, "removeFromSuperview", 0);
  container.insertSubview_atIndex_(back, 0);
  return back;
}
// From glass to translucent: a blur of any strength under it. Without it, nothing is added.
const blur = () => cls("UIBlurEffect").effectWithBlurRadius_(RADIUS * opt.frost);
function frost(container, back) {
  let under = container.viewWithTag_(FROST);
  const want = opt.frost > 0 && has(cls("UIBlurEffect"), "effectWithBlurRadius:");
  if (!want) { if (under) under.removeFromSuperview(); return; }
  if (!under) {
    under = cls("UIVisualEffectView").alloc().initWithEffect_(null);
    under.setTag_(FROST);
    under.setUserInteractionEnabled_(false);
    under.setAutoresizingMask_(18);
    under.setClipsToBounds_(true);                       // glass cuts itself to the corners, a blur does not
    whenGone(under, "removeFromSuperview", 0);
  }
  container.insertSubview_belowSubview_(under, back);     // also when what is above it was made again
  fit(container, under);
}
const shown = back => opt.glass ? !!back.effect() : back.alpha() > 0;
function show(container, back, full) {
  const under = opt.frost > 0 ? container.viewWithTag_(FROST) : null;
  if (under) under.setEffect_(full ? blur() : null);
  if (opt.glass) back.setEffect_(full ? effect() : null); else back.setAlpha_(full ? 1 : 0);
}
function remove(container, which) { const old = container.viewWithTag_(which); if (old) old.removeFromSuperview(); }

// iOS repeats itself a lot, so an island that is right already costs five messages.
let notes = 0, open = null;
const bubbles = [];                                      // the islands that have glass
// While Search or Siri is open, their own black is behind the island.
function searchOpen() {
  if (open && attempt("Search", () => open.isResidentInactive() || open.invalidated()) !== false) open = null;
  return !!open;
}
function dress(container, animated, again) {
  const full = on && !!container.elementViewController() && !searchOpen();
  let back = container.viewWithTag_(tag());
  if (!back) {
    if (!full) return;
    content(container);
    back = make(container);
    if (!bubbles.some(other => other.isEqual_(container))) bubbles.push(container);
    frost(container, back);
  } else if (again) { fit(container, back); if (!opt.glass) paint(back); frost(container, back); }
  else if (shown(back) === full) return;
  // Only inside a hook does SpringBoard wait, so only there nothing else can slip into the animation.
  if (animated && has(View, "beginAnimations:context:")) {
    View.beginAnimations_context_(null, null);
    View.setAnimationDuration_(full ? 0.35 : 0.25);
    attempt("the animation", () => show(container, back, full));
    View.commitAnimations();
  } else show(container, back, full);
  if (notes < 12) { notes++; log(full ? "island in use" : "island empty"); }
}

// ---- Search and Siri ----
// Closed, they shrink into a black pill. iOS leaves that on the screen for 0.7 s more, because its own black pill is
// meant to be there, and only then hides the window. Here the window fades as soon as that wait begins, by the same
// method. Opening it again makes the window visible, as always.
const STAGE = "SBAssistantIslandStageController", CLOSED = "_updateResidentInactive", WINDOW = "_setHostWindowAlpha:";
function stageClosed(stage) {
  if (!opt.look || !opt.search || !has(stage, WINDOW)) return;
  View.beginAnimations_context_(null, null);
  View.setAnimationDuration_(0.15);
  attempt("Search", () => stage.call(WINDOW, 0));
  View.commitAnimations();
}

// Every change of Search comes by here, also when it opens.
function stageChanged(stage) {
  const closed = !!stage.isResidentInactive(), before = !!open;
  if (!closed) open = stage;
  else if (open && open.isEqual_(stage)) open = null;
  if (before !== !!open) for (const container of bubbles) attempt("a bubble", () => dress(container, true, false));
  if (closed) stageClosed(stage);
}

// ---- everything ----
function apply() {
  read();
  const found = parts(), containers = views(CONTAINER);
  shape(found);
  if (!on) giveBack();
  for (const container of containers) attempt("a bubble", () => {
    content(container);
    activity(container.elementViewController());
    if (!on || opt.glass) remove(container, PLAIN);
    if (!on || !opt.glass) remove(container, GLASS);
    if (!on) remove(container, FROST);
    if (on) dress(container, false, true);
  });
  return found;
}

if (!cls(CONTAINER) || !Layer) log("there is no Dynamic Island on this iPhone");
else {
  const hooked = hook(CONTAINER, "setElementViewController:", (self, orig, next) => {
    const before = on && next ? self.elementViewController() : null;
    orig();
    if (!on) return;
    if (next && !(before && before.isEqual_(next))) attempt("an activity", () => activity(next));
    attempt("a bubble", () => dress(self, true, false));
  });
  const searching = !!cls(STAGE) && ["isResidentInactive", "invalidated"].every(sel => !!cls(STAGE).call("instancesRespondToSelector:", sel)) && hook(STAGE, CLOSED, (self, orig) => { orig(); if (on) attempt("Search", () => stageChanged(self)); });
  const found = apply();
  log("i-shaped", VERSION, "on", device.model, device.system + ":", found.islands.length, "island,", found.curtains.length, "curtain,", found.bars.length, "windows,", hooked ? "following," : "NOT following,", searching ? "Search too" : "Search not found");
  if (!Glass) log("there is no Liquid Glass on this iOS, so the tint is used");
  let last = 0;
  onPrefs(() => { const mine = ++last; after(0.15, () => { if (mine === last && on) apply(); }); });
  onSwitch(value => { on = !!value; apply(); });
}
