// Lists every view of the island and what each state shows.
#import <UIKit/UIKit.h>
#import <objc/runtime.h>
#import <objc/message.h>
static FILE *o;
#define P(...) do { fprintf(o, "LOOK %s\n", [NSString stringWithFormat:__VA_ARGS__].UTF8String); fflush(o); } while (0)
static NSString *col(UIColor *c) { if (!c) return @"-"; CGFloat r=0,g=0,b=0,a=0,w=0; if ([c getRed:&r green:&g blue:&b alpha:&a]) return [NSString stringWithFormat:@"rgba(%.2f %.2f %.2f %.2f)",r,g,b,a]; if ([c getWhite:&w alpha:&a]) return [NSString stringWithFormat:@"white(%.2f %.2f)",w,a]; return c.description; }
static NSString *facts(UIView *v) { CALayer *l = v.layer; return [NSString stringWithFormat:@"%@ %p [%@] f=%@ hid=%d a=%.2f bg=%@ filters=%@ comp=%@ mask=%@", v.class, v, l.class, NSStringFromCGRect(v.frame), v.hidden, v.alpha, col(v.backgroundColor), [[l.filters valueForKey:@"description"] componentsJoinedByString:@","], l.compositingFilter, l.mask.class]; }
static void tree(UIView *v, int d) { if (d > 24) return; P(@"%@%@", [@"" stringByPaddingToLength:d*2 withString:@" " startingAtIndex:0], facts(v)); for (UIView *s in v.subviews) tree(s, d + 1); }
static void members(NSString *n, NSString *re) { Class c = NSClassFromString(n); unsigned k; Ivar *iv = class_copyIvarList(c, &k); P(@"## %@ size %zu", n, class_getInstanceSize(c));
  for (unsigned i = 0; i < k; i++) P(@"  ivar %s +0x%tx %s", ivar_getName(iv[i]), ivar_getOffset(iv[i]), ivar_getTypeEncoding(iv[i]));
  Method *m = class_copyMethodList(c, &k); for (unsigned i = 0; i < k; i++) { NSString *s = NSStringFromSelector(method_getName(m[i])); if ([s rangeOfString:re options:NSRegularExpressionSearch|NSCaseInsensitiveSearch].length) P(@"  -%@ %s", s, method_getTypeEncoding(m[i])); } }
static NSArray *KEYS;
static void state(UIView *c, NSString *title) { P(@"STATE %@", title); for (NSString *k in KEYS) { UIView *v = nil; @try { v = [c valueForKey:k]; } @catch (id e) { P(@"   %@ ?", k); continue; } if (![v isKindOfClass:UIView.class]) { P(@"   %@ = %@", k, v); continue; }
    NSMutableArray *up = [NSMutableArray array]; for (UIView *s = v.superview; s && up.count < 7; s = s.superview) [up addObject:[NSString stringWithFormat:@"%@ %p", s.class, s]]; P(@"   %@ = %@ IN %@", k, facts(v), [up componentsJoinedByString:@" < "]); } }
static NSArray *wins(void) { NSMutableArray *a = [NSMutableArray array]; for (UIScene *s in UIApplication.sharedApplication.connectedScenes) if ([s isKindOfClass:UIWindowScene.class]) for (UIWindow *w in ((UIWindowScene *)s).windows) if ([NSStringFromClass(w.class) containsString:@"Aperture"] || [NSStringFromClass(s.class) containsString:@"Aperture"]) if (![a containsObject:w]) [a addObject:w]; return a; }
static UIViewController *find(UIViewController *v, NSString *n) { if ([v isKindOfClass:NSClassFromString(n)]) return v; for (UIViewController *c in v.childViewControllers) { id f = find(c, n); if (f) return f; } return nil; }
static void look(NSString *title) {
  P(@"==== %@", title); for (UIWindow *w in wins()) { P(@"WINDOW %@ scene=%@", w.class, w.windowScene.class); tree(w, 1); }
  for (UIWindow *w in wins()) { UIViewController *a = find(w.rootViewController, @"SBSystemApertureViewController"), *c = find(w.rootViewController, @"SBSystemApertureCurtainViewController");
    if (a) for (NSString *k in @[@"containerBackgroundParent", @"containerSubBackgroundParent", @"containerParent", @"magiciansCurtainView", @"highLevelMagiciansCurtainView"]) { @try { P(@"VC %@ = %@", k, [a valueForKey:k]); } @catch (id e) {} }
    if (c) for (NSString *k in @[@"curtainView", @"highLevelBackgroundParent", @"highLevelSubBackgroundParent", @"systemApertureViewControllerPortalView"]) { @try { P(@"CURTAIN %@ = %@", k, [c valueForKey:k]); } @catch (id e) {} }
    if (a) { NSArray *list = [a valueForKey:@"orderedContainerViews"]; P(@"containers %lu", (unsigned long)list.count); int i = 0; for (UIView *v in list) state(v, [NSString stringWithFormat:@"%@ container %d", title, i++]); } } }
__attribute__((constructor)) static void go(void) {
  const char *f = getenv("LOOK_OUT"); if (!f || ![NSProcessInfo.processInfo.processName isEqual:@"SpringBoard"]) return; NSString *path = @(f);
  KEYS = @[@"backgroundGroupingView", @"subBackgroundGroupingView", @"elevatedSubBackgroundGroupingView", @"blobEnablingBlackFillView", @"gainMapView", @"elevatedGainMapView", @"shadowView", @"contentBorderView", @"contentClippingView", @"backgroundLumaSamplingBackdrop", @"darkBkgKeyLineView", @"lightBkgKeyLineView", @"rotatingContentView", @"scalingContentView"];
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 25 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{ o = fopen(path.UTF8String, "w");
    members(@"SBSystemApertureContainerView", @"render|elevat|blob|gain|shadow|initWith|background"); members(@"_SBSystemApertureGainMapView", @"."); members(@"SBSystemApertureViewController", @"backgroundParent|elevat|render|curtain|createContainer|newContainer|inert"); members(@"SBSystemApertureCurtainViewController", @"."); members(@"SBSystemApertureSettings", @"blob|gain|black|fill|elevat|numberOf|limitedSize");
    look(@"idle");
    for (UIWindow *w in wins()) { UIViewController *a = find(w.rootViewController, @"SBSystemApertureViewController"); if (!a) continue;
      for (UIView *c in [a valueForKey:@"orderedContainerViews"]) { for (long e = 1; e < 4; e++) { ((void (*)(id, SEL, long))objc_msgSend)(c, NSSelectorFromString(@"setElevationStyle:"), e); state(c, [NSString stringWithFormat:@"elevation %ld", e]); } ((void (*)(id, SEL, long))objc_msgSend)(c, NSSelectorFromString(@"setElevationStyle:"), 0); break; }
      look(@"after elevation"); }
    P(@"END"); fclose(o); });
}
