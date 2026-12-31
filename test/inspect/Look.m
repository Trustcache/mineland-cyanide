// Research only. Part "bar": tries iOS's own status bar layouts. Part "gap": logs how an activity leaves the island.
#import <UIKit/UIKit.h>
#import <objc/runtime.h>
#import <objc/message.h>
static NSString *DIR; static FILE *o;
#define P(...) do { fprintf(o, "LOOK %s\n", [NSString stringWithFormat:__VA_ARGS__].UTF8String); fflush(o); } while (0)
static void after(double s, dispatch_block_t b) { dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(s * NSEC_PER_SEC)), dispatch_get_main_queue(), b); }
static void methods(Class c, NSString *re) { if (!c) return; P(@"## %@ : %@", c, class_getSuperclass(c)); for (int m = 0; m < 2; m++) { unsigned k; Method *l = class_copyMethodList(m ? object_getClass(c) : c, &k); for (unsigned i = 0; i < k; i++) { NSString *s = NSStringFromSelector(method_getName(l[i])); if ([s rangeOfString:re options:NSRegularExpressionSearch | NSCaseInsensitiveSearch].length) P(@"  %c%@ %s", m ? '+' : '-', s, method_getTypeEncoding(l[i])); } } }
static id get(id x, NSString *k) { @try { return [x valueForKey:k]; } @catch (id e) { return nil; } }
static NSArray *windows(void) { NSMutableArray *a = [NSMutableArray array]; for (UIScene *s in UIApplication.sharedApplication.connectedScenes) if ([s isKindOfClass:UIWindowScene.class]) for (UIWindow *w in ((UIWindowScene *)s).windows) if (![a containsObject:w]) [a addObject:w]; return a; }
static void collect(UIView *v, Class c, NSMutableArray *r) { if ([v isKindOfClass:c]) [r addObject:v]; for (UIView *s in v.subviews) collect(s, c, r); }
static NSArray *bars(void) { NSMutableArray *r = [NSMutableArray array]; for (UIWindow *w in windows()) collect(w, NSClassFromString(@"STUIStatusBar"), r); return r; }
static void tree(UIView *v, int d, int max) { if (d > max) return; P(@"%@%@ %@ hid=%d a=%.2f", [@"" stringByPaddingToLength:d * 2 withString:@" " startingAtIndex:0], v.class, NSStringFromCGRect(v.frame), v.hidden, v.alpha); for (UIView *s in v.subviews) tree(s, d + 1, max); }
static void listBars(NSString *t) { P(@"BARS %@", t); for (UIView *b in bars()) { id p = get(b, @"visualProvider"); P(@"  bar %p %@ window=%@ provider=%@ class=%@ name=%@", b, NSStringFromCGRect([b convertRect:b.bounds toView:nil]), b.window.class, [p class], get(b, @"visualProviderClass"), get(b, @"visualProviderClassName")); } }
static void shot(NSString *n, dispatch_block_t next) { [@"" writeToFile:[DIR stringByAppendingFormat:@"/%@.ready", n] atomically:YES encoding:4 error:nil]; __block int i = 0; __block __weak void (^w)(void); void (^t)(void); w = t = ^{ void (^me)(void) = w; if (i++ > 60 || [NSFileManager.defaultManager fileExistsAtPath:[DIR stringByAppendingFormat:@"/%@.go", n]]) next(); else after(.5, me ?: next); }; objc_setAssociatedObject((id)UIApplication.sharedApplication, "t", t, OBJC_ASSOCIATION_COPY); t(); }
static id barSettings(void) { Class d = NSClassFromString(@"STUIStatusBarSettingsDomain"); return [d respondsToSelector:NSSelectorFromString(@"rootSettings")] ? ((id (*)(id, SEL))objc_msgSend)(d, NSSelectorFromString(@"rootSettings")) : nil; }
static NSArray *TRY;
static void runTry(void) {
  NSString *f = [DIR stringByAppendingString:@"/index"]; int i = [[NSString stringWithContentsOfFile:f encoding:4 error:nil] intValue];
  if (i >= (int)TRY.count) { P(@"END"); [@"" writeToFile:[DIR stringByAppendingString:@"/finished"] atomically:YES encoding:4 error:nil]; return; }
  [[NSString stringWithFormat:@"%d", i + 1] writeToFile:f atomically:YES encoding:4 error:nil];
  NSString *name = TRY[i], *tag = [name componentsSeparatedByString:@"_"].lastObject; id root = barSettings(), vs = get(root, @"visualProviderSettings");
  P(@"==== TRY %@ settings %@", name, vs);
  @try { [vs setValue:name forKey:@"visualProviderClassName"]; } @catch (id e) { P(@"setting failed %@", e); }
  after(2, ^{ listBars(@"after the setting");
    for (UIView *b in bars()) if ([b respondsToSelector:NSSelectorFromString(@"setVisualProviderClassName:")] && ![NSStringFromClass([get(b, @"visualProvider") class]) isEqual:name]) { P(@"setting it on %p", b); ((void (*)(id, SEL, id))objc_msgSend)(b, NSSelectorFromString(@"setVisualProviderClassName:"), name); }
    after(2, ^{ listBars(@"after both"); for (UIView *b in bars()) if (b.window) { tree(b, 1, 8); break; }
      shot([NSString stringWithFormat:@"%d-%@-home", i, tag], ^{ after(4, ^{ listBars(@"in app"); shot([NSString stringWithFormat:@"%d-%@-app", i, tag], ^{ after(3, ^{ runTry(); }); }); }); }); }); });
}
static void bar(void) {
  for (NSString *n in @[@"STUIStatusBar", @"STUIStatusBarSettingsDomain", @"STUIStatusBarSettings", @"STUIVisualProviderSettings", @"STUILayoutSettings"]) methods(NSClassFromString(n), @"visualProvider|rootSettings|settings|provider|forceUpdate|reload|prepare|setCombined|V68|ring|arc");
  for (NSString *n in @[@"STUIStatusBarVisualProvider_iOS", @"STUIStatusBarVisualProvider_AxisAlignableSplit", @"STUIStatusBarVisualProvider_AxisAlignableSplitV68Cover", @"STUIStatusBarVisualProvider_AxisAlignableSplit2007", @"STUIStatusBarVisualProvider_AxisAlignableSplit1878", @"STUIStatusBarVisualProvider_DynamicSplit", @"STUIStatusBarVisualProvider_DynamicSplitMedium", @"STUIStatusBarCombinedItem", @"STUIStatusBarCombinedView"]) methods(NSClassFromString(n), @".");
  listBars(@"start"); TRY = @[@"STUIStatusBarVisualProvider_AxisAlignableSplitV68Cover", @"STUIStatusBarVisualProvider_AxisAlignableSplit2007", @"STUIStatusBarVisualProvider_AxisAlignableSplit1878", @"STUIStatusBarVisualProvider_AxisAlignableSplit2670", @"STUIStatusBarVisualProvider_AxisAlignableSplit"];
  shot(@"start-home", ^{ runTry(); });
}
static NSMapTable *NAMES; static double T0; static NSArray *KEYS; static BOOL LOGGING;
static void (*oHid)(id, SEL, BOOL); static void (*oAlpha)(id, SEL, double);
static NSString *who(UIView *v) { NSString *n = [NAMES objectForKey:v]; return n ?: NSStringFromClass(v.class); }
static BOOL mine(UIView *v) { return LOGGING && NSThread.isMainThread && ([NAMES objectForKey:v] || [NSStringFromClass(v.window.class) containsString:@"Aperture"]); }
static void nHid(UIView *s, SEL c, BOOL h) { if (mine(s) && s.hidden != h) P(@"%.3f hidden %d %@ by %@", CACurrentMediaTime() - T0, h, who(s), [[NSThread.callStackSymbols subarrayWithRange:NSMakeRange(1, 3)] componentsJoinedByString:@" < "]); oHid(s, c, h); }
static void nAlpha(UIView *s, SEL c, double a) { if (mine(s) && fabs(s.alpha - a) > .001) P(@"%.3f alpha %.2f>%.2f %@", CACurrentMediaTime() - T0, s.alpha, a, who(s)); oAlpha(s, c, a); }
static void *hook(Class c, SEL s, void *n) { Method m = class_getInstanceMethod(c, s); void *old = method_getImplementation(m); method_setImplementation(m, n); return old; }
@interface LookTick : NSObject @end
@implementation LookTick { NSMutableDictionary *last; }
- (void)tick:(CADisplayLink *)l { if (!LOGGING) return; if (!last) last = [NSMutableDictionary dictionary]; for (UIView *v in NAMES) { CALayer *p = v.layer.presentationLayer ?: v.layer; NSString *s = [NSString stringWithFormat:@"%.0fx%.0f o=%.2f h=%d win=%d", p.bounds.size.width, p.bounds.size.height, p.opacity, p.hidden, v.window != nil], *n = who(v); if (![last[n] isEqual:s]) { last[n] = s; P(@"%.3f   %@ %@", CACurrentMediaTime() - T0, n, s); } } }
@end
static UIViewController *find(UIViewController *v, NSString *n) { if ([v isKindOfClass:NSClassFromString(n)]) return v; for (UIViewController *c in v.childViewControllers) { id f = find(c, n); if (f) return f; } return nil; }
static void name(id x, NSString *n) { if ([x isKindOfClass:UIView.class]) [NAMES setObject:n forKey:x]; }
static void gap(void) {
  NAMES = [NSMapTable strongToStrongObjectsMapTable]; T0 = CACurrentMediaTime(); id ring = nil;
  for (NSString *k in @[@"ringerControl", @"_ringerControl"]) ring = ring ?: get(UIApplication.sharedApplication, k); methods(NSClassFromString(@"SBRingerControl"), @"."); methods(NSClassFromString(@"SAUIElementView"), @"."); methods(NSClassFromString(@"SBSystemApertureContainerView"), @"alpha|hidden|render|blob|fade|inert"); P(@"ringer %@", ring);
  for (UIWindow *w in windows()) { UIViewController *a = find(w.rootViewController, @"SBSystemApertureViewController"), *c = find(w.rootViewController, @"SBSystemApertureCurtainViewController");
    if (a) { for (NSString *k in @[@"containerBackgroundParent", @"containerSubBackgroundParent", @"containerParent", @"magiciansCurtainView"]) name(get(a, k), k); int i = 0; for (UIView *v in get(a, @"orderedContainerViews")) { NSString *q = [NSString stringWithFormat:@"C%d", i++]; name(v, q); for (NSString *k in @[@"backgroundGroupingView", @"subBackgroundGroupingView", @"blobEnablingBlackFillView", @"gainMapView", @"shadowView", @"contentBorderView", @"contentClippingView", @"scalingContentView", @"rotatingContentView"]) name(get(v, k), [q stringByAppendingFormat:@".%@", k]); } }
    if (c) for (NSString *k in @[@"curtainView", @"highLevelBackgroundParent"]) name(get(c, k), k); }
  oHid = hook(UIView.class, @selector(setHidden:), nHid); oAlpha = hook(UIView.class, @selector(setAlpha:), nAlpha);
  static LookTick *t; t = [LookTick new]; [[CADisplayLink displayLinkWithTarget:t selector:@selector(tick:)] addToRunLoop:NSRunLoop.mainRunLoop forMode:NSRunLoopCommonModes]; LOGGING = YES;
  for (int i = 0; i < 2; i++) after(2 + 8 * i, ^{ P(@"%.3f ==== ringer %d", CACurrentMediaTime() - T0, i); BOOL done = NO; for (NSString *s in @[@"setRingerMuted:", @"_setRingerMuted:"]) if (!done && [ring respondsToSelector:NSSelectorFromString(s)]) { ((void (*)(id, SEL, BOOL))objc_msgSend)(ring, NSSelectorFromString(s), !i); done = YES; } for (NSString *s in @[@"activateRingerHUDFromMuteSwitch:", @"activateRingerHUD:"]) if ([ring respondsToSelector:NSSelectorFromString(s)]) { ((void (*)(id, SEL, int))objc_msgSend)(ring, NSSelectorFromString(s), !i); break; }
    after(1, ^{ NSMutableArray *r = [NSMutableArray array]; for (UIWindow *w in windows()) collect(w, NSClassFromString(@"SAUIElementView"), r); for (UIView *v in r) { P(@"ELEMENT %@ in %@ %@", v, v.superview.class, NSStringFromCGRect(v.superview.bounds)); tree(v, 1, 4); name(v, @"element");  for (UIResponder *q = v; q; q = q.nextResponder) if ([q isKindOfClass:UIViewController.class]) { UIView *h = get(q, @"contentsTransitionShadowView"); P(@"VC %@ : %@ shadow=%@ super=%@ layer=%@ bg=%@ sublayers=%@ filters=%@ contents=%@ progress=%@", q.class, q.superclass, h, h.superview.class, h.layer.class, h.backgroundColor, h.layer.sublayers, h.layer.filters, h.layer.contents, get(q, @"sensorObscuringShadowProgress")); name(h, @"SHADOW"); if ([q isKindOfClass:NSClassFromString(@"SAUILayoutSpecifyingElementViewController")]) methods(q.class, @"shadow|progress"), methods(NSClassFromString(@"SAUILayoutSpecifyingElementViewController"), @"shadow|progress"); } P(@"FULL"); for (UIWindow *w in windows()) if ([NSStringFromClass(w.class) containsString:@"Aperture"]) tree(w, 1, 24); } }); });
  after(19, ^{ LOGGING = NO; P(@"END"); [@"" writeToFile:[DIR stringByAppendingString:@"/finished"] atomically:YES encoding:4 error:nil]; });
}
__attribute__((constructor)) static void go(void) {
  const char *d = getenv("LOOK_DIR"); if (!d || ![NSProcessInfo.processInfo.processName isEqual:@"SpringBoard"]) return; DIR = @(d);
  after(20, ^{ if ([NSFileManager.defaultManager fileExistsAtPath:[DIR stringByAppendingString:@"/finished"]]) return; o = fopen([DIR stringByAppendingString:@"/look.txt"].UTF8String, "a"); if (!strcmp(getenv("LOOK_PART"), "gap")) gap(); else if ([NSFileManager.defaultManager fileExistsAtPath:[DIR stringByAppendingString:@"/index"]]) { P(@"!!!! SpringBoard restarted"); TRY = @[@"STUIStatusBarVisualProvider_AxisAlignableSplitV68Cover", @"STUIStatusBarVisualProvider_AxisAlignableSplit2007", @"STUIStatusBarVisualProvider_AxisAlignableSplit1878", @"STUIStatusBarVisualProvider_AxisAlignableSplit2670", @"STUIStatusBarVisualProvider_AxisAlignableSplit"]; runTry(); } else bar(); });
}
