// i-shaped for jinsb, iOS 27, by Trustcache. The "i" look of the iPhone Air, a see-through Dynamic Island, and Apple's
// Liquid Glass behind what the island shows.
//
// Based on the jailbreak tweak "mineland" by 34306 (Huy Nguyen) and Duy Tran Khanh: https://github.com/34306/mineland
// (MIT). The same as i-shaped for Cyanide (mineland.js in this repository, which explains more) and Liquid Island.
//
// What makes the "i" is set once and stays until a respring, also when iOS closes jinsb. What follows the island, the
// glass or the tint, goes away by itself when jinsb does.

const VERSION = "2.15.0", CONTAINER = "SBSystemApertureContainerView";
const Glass = cls("UIGlassEffect"), Color = cls("UIColor"), View = cls("UIView"), Layer = cls("CAGainMapLayer");
const has = (obj, sel) => !!obj && !!obj.call("respondsToSelector:", sel);
const between = (value, lo, hi) => Math.min(hi, Math.max(lo, Number(value) || 0));
let on = true, opt = {};
function read() {
  opt = { look: !!pref("look"), glass: !!pref("glass") && !!Glass, clear: between(pref("glassiness"), 0, 100) / 100, // how dark: 1 - clear, with and without glass
    frost: between(pref("frost"), 0, 100) / 100, outline: !!pref("outline"), more: between(pref("size"), 0, 8), below: !!pref("below"), three: !!pref("three"), shadow: !!pref("shadow"), darken: !!pref("darken"), away: !!pref("away") };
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
let pixels = [];
function place(pixel) {
  pixel.setPosition_(SPOT);
  if (has(pixel, "setDisableUpdateMask:")) pixel.setDisableUpdateMask_(1042);
  pixel.setOpacity_(1);
  pixel.setHidden_(covered);
  if (pixels.some(other => other.isEqual_(pixel))) return;
  pixels.push(pixel);
  whenGone(pixel, "setHidden:", 0);
}
function ownPill(host) {
  const old = host.valueForKey_(KEY), want = on && opt.look;
  if (want && old) place(old);
  if (want === !!old) return;
  if (old) { pixels = pixels.filter(other => !other.isEqual_(old)); old.removeFromSuperlayer(); host.setValue_forKey_(null, KEY); return; }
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
const BLACK = /MediaRemote|NowPlaying|apple\.Music|Flashlight/i, LOCK = /SBLock/, CLOCK = /ClockAngel/i;
// Low Power Mode / charging / battery banners put their glyph on a black backing (like the timer ring) — filter just the icon.
const POWER = /Battery|Charg|LowPower|PowerMode/i;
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
// For dark icons on a light background: the content is scaled down to a fifth, so white turns near-black and stays legible.
// The alpha is kept, so soft edges stay soft. It only goes on when iOS reports a light background (level 2).
let darkener;
function darken() {
  if (darkener !== undefined) return darkener;
  darkener = null;
  const value = cls("NSValue"), kind = cls("CAFilter");
  if (has(value, "valueWithCAColorMatrix:") && kind) {
    const made = kind.filterWithType_("colorMatrix");
    made.setValue_forKey_(value.valueWithCAColorMatrix_([0.15, 0, 0, 0, 0, 0, 0.15, 0, 0, 0, 0, 0, 0.15, 0, 0, 0, 0, 0, 1, 0]), "inputColorMatrix");
    darkener = made;
  }
  return darkener;
}
// Unlocking shows the face and then a soft glowing orb. Both are in one Core Animation package, and the filter breaks the
// orb up. On iOS 27.0.1 the layers are called "face-rounder.png", a picture with a black background, and "circle" with
// the orb in it. So only the layer of the face gets the filter, and a lighter one.
const TRAILING = "SBLockElementTrailingContentView", FACE = /^face/i;
const kindOf = thing => (/^<?([\w.]+)/.exec(String(thing)) || ["", "?"])[1];
function trailing(root) {
  const queue = [root];
  for (let seen = 0; queue.length && seen < 60; seen++) {
    const view = queue.shift();
    if (kindOf(view) === TRAILING) return view;
    queue.push(...(view.subviews() || []));
  }
  return null;
}
let faces = [], trees = 0;
function face(root) {
  const view = trailing(root), found = [], names = [];
  const queue = view ? (view.subviews() || []).map(one => one.layer()) : [];
  while (queue.length && names.length < 80) {
    const layer = queue.shift(), name = String(layer.name() || "-");
    names.push(name);
    if (FACE.test(name)) { layer.setFilters_(filters(on, 2)); found.push(layer); }
    else queue.push(...(layer.sublayers() || []));
  }
  if (names.length && trees++ < 2) log("Face ID:", found.length, "face layer(s) in", names.join(", "));
  if (found.length) faces = found;
  return found.length > 0;
}
// The package can be made a moment after the lock shows.
function watchFace(root) {
  let done = attempt("the face", () => face(root));
  for (const time of [0.05, 0.15, 0.4, 1, 2.5]) after(time, () => { if (on && !done) done = attempt("the face", () => face(root)); });
}
// The ring of a timer is a picture with a black background, the time beside it is not. So only the ring gets the filter,
// beside the cameras and in a bubble of its own. Orange is bright enough for a weaker one, which leaves no dark edge.
function ring(provider, light = 0.6, keys = ["leadingView", "minimalView"]) {
  let found = 0;
  for (const key of keys) {
    const view = has(provider, key) ? provider.call(key) : null;
    if (view) { view.layer().setFilters_(filters(on, light)); found++; }
  }
  return found;
}
const POWER_KEYS = ["leadingView", "minimalView", "trailingView"];   // the battery glyph can sit in the trailing slot too
// iOS can make them a moment later, or make them again.
function watchRing(controller, provider, light = 0.6, keys) {
  let most = attempt("the icon", () => ring(provider, light, keys)) || 0;
  for (const time of [0.1, 0.4, 1, 2.5]) after(time, () => {
    if (on) most = Math.max(most, attempt("the icon", () => ring(provider, light, keys)) || 0);
    if (on && time === 2.5 && !most) { log("clearing the whole element; it has no separate icon view"); attempt("the icon", () => controller.view().layer().setFilters_(filters(true, light))); }
  });
}
const known = [];
function activity(controller) {
  if (!controller || !clean) return;
  const provider = has(controller, "elementViewProvider") ? controller.elementViewProvider() : null;
  const names = [];
  if (provider) names.push(kindOf(provider));
  let client = "";
  for (const thing of [provider, has(provider, "element") ? provider.element() : null])
    for (const key of ["clientIdentifier", "elementIdentifier"]) if (has(thing, key)) { const v = String(thing.call(key)); names.push(v); if (key === "clientIdentifier" && v) client = v; }
  const name = [...new Set(names)].join(" ") || "something without a name";
  // Universal fix: every app's Live Activity is drawn by WidgetKit's Chrono renderer (client com.apple.chrono.WidgetRenderer-
  // Activities, element id "activity:<uuid>"), so we key on that rather than the app's own bundle id (which never reaches us).
  // Clearing the icon regions keeps light glyphs, text and coloured bars while dropping the black backings behind them.
  const app = /chrono\.WidgetRenderer-Activities/i.test(name) || /\bactivity:[0-9A-Fa-f]{8}/.test(name)
    || (/^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/i.test(client) && !/^com\.apple\./i.test(client));
  const dark = BLACK.test(name);
  if (known.length < 30 && !known.includes(name)) { known.push(name); log("shows", name, app ? "(app: black to clear)" : dark ? "(black to clear)" : (CLOCK.test(name) || POWER.test(name)) ? "(icon: black to clear)" : ""); }
  if (LOCK.test(name)) {
    controller.view().layer().setFilters_(null);
    if (on) watchFace(controller.view());
  } else if (CLOCK.test(name)) {
    controller.view().layer().setFilters_(null);
    if (on) watchRing(controller, provider); else ring(provider);
  } else if (POWER.test(name)) {                           // battery / charging / low power: yellow glyph on black, filter the icon (trailing included)
    controller.view().layer().setFilters_(null);
    if (on) watchRing(controller, provider, 1, POWER_KEYS); else ring(provider, 1, POWER_KEYS);
  } else if (app) {                                         // any app's Live Activity: clear the black behind its icon regions (blue/colored bars stay)
    controller.view().layer().setFilters_(null);
    if (on) watchRing(controller, provider, 1, POWER_KEYS); else ring(provider, 1, POWER_KEYS);
  } else if (dark) controller.view().layer().setFilters_(filters(on));
}
function content(container) {
  const view = container.valueForKey_("rotatingContentView");
  if (view) {
    const layer = view.layer();
    if (on && opt.shadow) {                               // a soft shadow, like Apple's buttons on the Lock Screen
      layer.setShadowColor_(Color.colorWithWhite_alpha_(0, 1).CGColor());
      layer.setShadowOpacity_(0.55);
      layer.setShadowRadius_(3.5);
      layer.setShadowOffset_([0, 1]);
      layer.setMasksToBounds_(false);
    } else layer.setShadowOpacity_(0);
    const dark = on && opt.darken && darken();      // always dark when on, whatever the background
    layer.setFilters_(dark ? [dark] : filters(on && !clean));
  }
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
// Glue the glass to the island on every layout pass (frame only, so it stays cheap) instead of leaning on autoresizing.
// During a morph iOS runs layoutSubviews inside its own animation, so the backing rides that animation exactly and
// never lags or jumps behind the content. The capsule corner from fit() stays valid as the height changes.
function track(container) {
  const box = container.bounds(), more = opt.more, frame = [box[0] - more, box[1] - more, box[2] + 2 * more, box[3] + 2 * more];
  for (const t of [tag(), opt.frost > 0 ? FROST : null]) {
    if (t == null) continue;
    const v = container.viewWithTag_(t);
    if (v) v.setFrame_(frame);
  }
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
let notes = 0, open = null, quiet = false, covered = false;
const bubbles = [];                                      // the islands that have or need glass
const remember = container => { if (!bubbles.some(other => other.isEqual_(container))) bubbles.push(container); };
// While Search or Siri is open, and until its black pill has faded away, there is no glass.
function searchOpen() {
  if (open && attempt("Search", () => open.isResidentInactive() || open.invalidated()) !== false) searchCloses();
  return !!open || quiet;
}
function dress(container, animated, again) {
  const full = on && !!container.elementViewController() && !searchOpen();
  let back = container.viewWithTag_(tag());
  if (!back) {
    if (!full) {
      if (on && (open || quiet)) remember(container);
      return;
    }
    content(container);
    back = make(container);
    remember(container);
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
// They grow out of a black pill and shrink back into it. iOS leaves that on the screen for 0.7 s more, because its own
// black pill is meant to be there, and only then hides the window. Here the window fades as soon as that wait begins, by
// the same method. Opening it again makes the window visible, as always.
// iOS says "open" as soon as a finger moves down a little. So the window fades in over the "i", instead of being a black
// pill at once. The pill of Search is as big as the cameras and leaves a thin edge around them when it comes back. The one
// that the display draws covers it, so that one is there (our pixel is hidden) once Search is really open.
const STAGE = "SBAssistantIslandStageController", CLOSED = "_updateResidentInactive", WINDOW = "_setHostWindowAlpha:";
let turn = 0;
function searchOpens(stage) {
  const before = !!open;
  open = stage; quiet = false;
  if (before) return;                                     // iOS repeats it, which must not start the wait again
  settle(stage, ++turn);
  for (const container of bubbles) attempt("a bubble", () => dress(container, false, false));       // at once: no fade over the pill
}
function cover(value) {
  if (covered === value) return;
  covered = value;
  for (const pixel of pixels) attempt("a pixel", () => pixel.setHidden_(value));
}
function settle(stage, mine) {
  after(0.5, () => {
    if (mine !== turn || !open || !on) return;
    if (has(stage, "activeGesture") && stage.activeGesture()) return settle(stage, mine);      // the finger is still down
    cover(true);
  });
}
function searchCloses() {
  if (!open) return;
  open = null; quiet = true;
  const mine = ++turn;
  cover(false);
  after(0.3, () => { if (mine !== turn) return; quiet = false; if (on) for (const container of bubbles) attempt("a bubble", () => reveal(container)); });
}
// For an activity that was there all the time. Most come back by themselves, with the animation of dress(). This runs
// outside of a hook, where a UIKit animation could catch something else, so the layers get one each.
function reveal(container) {
  const back = container.viewWithTag_(tag());
  if (!container.elementViewController()) return;
  if (!back) return dress(container, false, false);
  if (shown(back)) return;
  const fade = cls("CABasicAnimation").animationWithKeyPath_("opacity");
  fade.setFromValue_(0);
  fade.setToValue_(1);
  fade.setDuration_(0.25);
  for (const view of [back, opt.frost > 0 ? container.viewWithTag_(FROST) : null]) if (view) view.layer().addAnimation_forKey_(fade, "ishaped.fade");
  show(container, back, true);
}
function fadeWindow(stage, to) {
  if (!opt.look || !has(stage, WINDOW)) return;
  if (to) stage.call(WINDOW, 0);
  View.beginAnimations_context_(null, null);
  View.setAnimationDuration_(0.15);
  attempt("Search", () => stage.call(WINDOW, to));
  View.commitAnimations();
}
function followSearch() {
  const stage = cls(STAGE);
  if (!stage || !["isResidentInactive", "invalidated", "scene", "invalidate"].every(sel => !!stage.call("instancesRespondToSelector:", sel))) return false;
  const usable = self => { const scene = self.invalidated() ? null : self.scene(); return !!scene && !!scene.isValid(); };
  hook(STAGE, "invalidate", (self, orig) => { orig(); if (on && open) attempt("Search", () => { if (open.isEqual_(self)) searchCloses(); }); });
  return hook(STAGE, CLOSED, (self, orig) => {             // every change comes by here, also when it opens
    let opens = false;
    if (on) attempt("Search", () => { if (usable(self) && !self.isResidentInactive()) { opens = !open; searchOpens(self); } });
    orig();
    if (on) attempt("Search", () => {
      if (opens) return fadeWindow(self, 1);
      if (!usable(self) || !self.isResidentInactive()) return;
      if (open && open.isEqual_(self)) searchCloses();
      fadeWindow(self, 0);
    });
  });
}

// ---- three activities, like on the iPhone 18 Pro Max ----
// iOS asks for the limit every time it arranges the island: 2, or 1 in landscape. The island keeps its width, as the
// cameras of the iPhone Air are wider apart than those of the 18 Pro Max and would cover what is beside them.
const ISLAND = "SBSystemApertureViewController", LIMIT = "_maximumNumberOfSimultaneouslyVisibleElements";
let limited = null, told = false;
function threeUp() {
  if (limited !== null || !on || !opt.three) return;      // only hooked once somebody wants it
  const kind = cls(ISLAND);
  limited = has(kind, "instancesRespondToSelector:") && !!kind.call("instancesRespondToSelector:", LIMIT) && !!hook(ISLAND, LIMIT, (self, orig) => {
    const most = Number(orig());
    if (!told) { told = true; log("iOS allows", most, "activities at once"); }
    return on && opt.three && most === 2 ? 3 : most;
  });
  log(limited ? "up to 3 activities" : "no limit to change, so it stays at 2 activities");
}

// ---- everything ----
function apply() {
  read();
  if (!on) { open = null; quiet = covered = false; turn++; }
  attempt("three activities", threeUp);
  const found = parts(), containers = views(CONTAINER);
  shape(found);
  for (const layer of faces) attempt("the face", () => layer.setFilters_(filters(on && clean, 2)));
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
  hook(CONTAINER, "layoutSubviews", (self, orig) => { orig(); if (on) attempt("tracking the island", () => track(self)); });
  const searching = followSearch();
  const found = apply();
  log("i-shaped", VERSION, "on", device.model, device.system + ":", found.islands.length, "island,", found.curtains.length, "curtain,", found.bars.length, "windows,", hooked ? "following," : "NOT following,", searching ? "Search too" : "Search not found");
  if (!Glass) log("there is no Liquid Glass on this iOS, so the tint is used");
  let last = 0;
  onPrefs(() => { const mine = ++last; after(0.15, () => { if (mine === last && on) apply(); }); });
  onSwitch(value => { on = !!value; apply(); });
}
