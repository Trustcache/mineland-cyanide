#import <UIKit/UIKit.h>
#import <objc/runtime.h>
#import <objc/message.h>
#import <dlfcn.h>
static FILE *o;
#define P(...) do { fprintf(o, "LOOK %s\n", [NSString stringWithFormat:__VA_ARGS__].UTF8String); fflush(o); } while (0)
static void members(NSString *n) {
    Class c = NSClassFromString(n); P(@"## %@ : %@", n, class_getSuperclass(c)); if (!c) return;
    unsigned k = 0; objc_property_t *p = class_copyPropertyList(c, &k);
    for (unsigned i = 0; i < k; i++) P(@"  prop %s %s", property_getName(p[i]), property_getAttributes(p[i]));
    for (int m = 0; m < 2; m++) { Class d = m ? object_getClass(c) : c; Method *l = class_copyMethodList(d, &k);
        for (unsigned i = 0; i < k; i++) { NSString *s = NSStringFromSelector(method_getName(l[i]));
            if ([n hasPrefix:@"SBRec"] || [n isEqual:@"SBSystemApertureController"] || [n isEqual:@"SBSystemApertureViewController"]) {
                if ([s rangeOfString:@"gain|curtain|defeat|render" options:NSRegularExpressionSearch|NSCaseInsensitiveSearch].length == 0) continue; }
            P(@"  %c[%@] %s", m ? '+' : '-', s, method_getTypeEncoding(l[i])); } }
}
static void layerFacts(CALayer *l, NSString *title) {
    P(@"-- %@ %@ frame=%@ hidden=%d opacity=%.2f", title, l.class, NSStringFromCGRect(l.frame), l.hidden, l.opacity);
    unsigned k = 0; objc_property_t *p = class_copyPropertyList(NSClassFromString(@"CAGainMapLayer"), &k);
    for (unsigned i = 0; i < k; i++) { NSString *n = @(property_getName(p[i])); id v = nil; @try { v = [l valueForKey:n]; } @catch (id e) { v = @"?"; } P(@"     %@ = %@", n, v); }
}
static void walk(UIView *v, void (^f)(UIView *)) { f(v); for (UIView *s in v.subviews) walk(s, f); }
__attribute__((constructor)) static void go(void) {
    const char *f = getenv("LOOK_OUT"); if (!f || ![NSProcessInfo.processInfo.processName isEqual:@"SpringBoard"]) return;
    NSString *path = @(f);
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 20 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
        o = fopen(path.UTF8String, "w");
        for (NSString *n in @[@"None", @"GainFill", @"GainBorder", @"GainBorderRenderFill"]) {
            NSString *const *s = (NSString *const *)dlsym(RTLD_DEFAULT, [@"kCAGainMapLayerRenderMode" stringByAppendingString:n].UTF8String);
            P(@"const %@ = \"%@\"", n, s ? *s : @"(missing)"); }
        for (NSString *n in @[@"CAGainMapLayer", @"_SBGainMapView", @"SBGainMapSubstituteView", @"_SBSystemApertureGainMapView", @"_SBSystemApertureMagiciansCurtainView",
                              @"SBSystemApertureCurtainViewController", @"SBSystemApertureController", @"SBSystemApertureViewController", @"SBRecordingIndicatorViewController", @"_SBRecordingIndicatorGainMapView"]) members(n);
        layerFacts([NSClassFromString(@"CAGainMapLayer") layer], @"fresh layer");
        NSMutableSet *seen = [NSMutableSet set];
        for (UIScene *sc in UIApplication.sharedApplication.connectedScenes) { if (![sc isKindOfClass:UIWindowScene.class]) continue;
            for (UIWindow *w in ((UIWindowScene *)sc).windows) { if ([seen containsObject:w]) continue; [seen addObject:w];
                P(@"window %@ %@ level=%.0f hidden=%d scene=%@", w.class, NSStringFromCGRect(w.frame), w.windowLevel, w.hidden, sc.class);
                walk(w, ^(UIView *v) {
                    if ([v.layer isKindOfClass:NSClassFromString(@"CAGainMapLayer")] || [NSStringFromClass(v.class) containsString:@"GainMap"] || [NSStringFromClass(v.class) containsString:@"Curtain"])
                        layerFacts(v.layer, [NSString stringWithFormat:@"%@ < %@ < %@ bg=%@", v.class, v.superview.class, v.superview.superview.class, v.backgroundColor]);
                    for (CALayer *s in v.layer.sublayers) if ([s isKindOfClass:NSClassFromString(@"CAGainMapLayer")] && ![s.delegate isKindOfClass:UIView.class]) layerFacts(s, [NSString stringWithFormat:@"bare sublayer in %@", v.class]);
                }); } }
        P(@"END"); fclose(o);
    });
}
