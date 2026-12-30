// Loaded into the iOS Simulator's own SpringBoard. Runs mineland.js with the
// same bridge functions Cyanide gives a script, then checks the result in
// Apple's real Dynamic Island objects. Test code only; never ships to a phone.
#import <UIKit/UIKit.h>
#import <JavaScriptCore/JavaScriptCore.h>
#import <objc/message.h>
#import <objc/runtime.h>

static NSString *gDir;
static FILE *gOut;
static int gFailed;

static void out(NSString *text) {
    fprintf(gOut, "%s\n", text.UTF8String);
    fflush(gOut);
}
#define OUT(...) out([NSString stringWithFormat:__VA_ARGS__])

static void check(BOOL ok, NSString *what) {
    if (!ok) gFailed++;
    OUT(@"%@ %@", ok ? @"ok   " : @"FAIL ", what);
}

static void onMain(dispatch_block_t block) {
    if (NSThread.isMainThread) block();
    else dispatch_sync(dispatch_get_main_queue(), block);
}

#pragma mark - Cyanide's bridge (same conversions as QuickLoader.m)

static NSMutableArray *gKeep;

static uint64_t u64(JSValue *v) {
    return v.isString ? strtoull(v.toString.UTF8String, NULL, 16) : (uint64_t)v.toDouble;
}
static NSString *hex(uint64_t v) { return [NSString stringWithFormat:@"0x%llx", v]; }

static uint64_t sendWorker(uint64_t obj, NSString *name, uint64_t *a) {
    if (!obj) return 0;
    if (getenv("MINELAND_TRACE")) OUT(@"trace worker %@", name);
    return ((uint64_t (*)(uint64_t, SEL, uint64_t, uint64_t, uint64_t, uint64_t))objc_msgSend)(
        obj, NSSelectorFromString(name), a[0], a[1], a[2], a[3]);
}

static uint64_t sendMain(uint64_t obj, NSString *name, const uint64_t *a) {
    if (!obj) return 0;
    uint64_t a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3];
    __block uint64_t ret = 0;
    onMain(^{
        uint64_t args[4] = {a0, a1, a2, a3};
        id target = (__bridge id)(void *)obj;
        SEL sel = NSSelectorFromString(name);
        NSMethodSignature *sig = [target methodSignatureForSelector:sel];
        if (!sig) {
            check(NO, [NSString stringWithFormat:@"%@ has no method %@", [target class], name]);
            return;
        }
        NSInvocation *inv = [NSInvocation invocationWithMethodSignature:sig];
        inv.target = target;
        inv.selector = sel;
        for (NSUInteger i = 2; i < sig.numberOfArguments && i < 6; i++) [inv setArgument:&args[i - 2] atIndex:i];
        [inv retainArguments];
        [inv invoke];
        uint64_t result = 0;
        if (sig.methodReturnLength && sig.methodReturnLength <= 8) [inv getReturnValue:&result];
        ret = result;
        [gKeep addObject:inv];
    });
    return ret;
}

static NSString *compile(NSString *raw, NSDictionary<NSString *, NSString *> *values) {
    NSMutableString *s = [NSMutableString string];
    NSCharacterSet *ws = NSCharacterSet.whitespaceCharacterSet;
    for (NSString *line in [raw componentsSeparatedByString:@"\n"]) {
        if (![line containsString:@"@param:"]) continue;
        NSArray<NSString *> *p = [line componentsSeparatedByString:@"|"];
        if (p.count < 4) continue;
        NSString *type = [[p[0] componentsSeparatedByString:@"@param:"][1] stringByTrimmingCharactersInSet:ws];
        NSString *name = [p[1] stringByTrimmingCharactersInSet:ws];
        NSString *value = values[name] ?: [p[3] stringByTrimmingCharactersInSet:ws];
        if ([type isEqual:@"switch"]) [s appendFormat:@"var %@ = %@;\n", name, value.boolValue ? @"true" : @"false"];
        else if ([type isEqual:@"slider"]) [s appendFormat:@"var %@ = %.12g;\n", name, value.doubleValue];
        else [s appendFormat:@"var %@ = \"%@\";\n", name, value];
    }
    [s appendString:raw];
    return s;
}

static NSString *runScript(NSDictionary *prefs) {
    NSString *path = [gDir stringByAppendingPathComponent:@"mineland.js"];
    NSString *raw = [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:nil];
    NSMutableString *log = [NSMutableString string];
    JSContext *c = [JSContext new];
    c.exceptionHandler = ^(JSContext *x, JSValue *e) { [log appendFormat:@"JS EXCEPTION %@\n", e]; };
    c[@"log"] = ^(NSString *m) { [log appendFormat:@"%@\n", m]; out(m); };
    c[@"r_pref_str"] = ^NSString *(NSString *key) { return prefs[key] ?: @""; };
    c[@"setInterval"] = ^NSNumber *(JSValue *f, JSValue *ms) { return @1; };
    c[@"clearInterval"] = ^(JSValue *timer) {};
    c[@"r_class"] = ^NSString *(NSString *n) {
        return hex((uint64_t)(__bridge void *)objc_getClass(n.UTF8String));
    };
    c[@"r_nsstr"] = ^NSString *(NSString *s) {
        return hex((uint64_t)CFBridgingRetain([[NSString alloc] initWithUTF8String:s.UTF8String]));
    };
    c[@"r_responds"] = ^NSNumber * {
        NSArray *a = JSContext.currentArguments;
        id obj = (__bridge id)(void *)u64(a[0]);
        return @((BOOL)[obj respondsToSelector:NSSelectorFromString([a[1] toString])]);
    };
    c[@"r_msg2"] = ^NSString * {
        NSArray *a = JSContext.currentArguments;
        uint64_t x[4] = {0};
        for (NSUInteger i = 2; i < a.count && i < 6; i++) x[i - 2] = u64(a[i]);
        return hex(sendWorker(u64(a[0]), [a[1] toString], x));
    };
    c[@"r_msg2_main"] = ^NSString * {
        NSArray *a = JSContext.currentArguments;
        uint64_t x[4] = {0};
        for (NSUInteger i = 2; i < a.count && i < 6; i++) x[i - 2] = u64(a[i]);
        return hex(sendMain(u64(a[0]), [a[1] toString], x));
    };
    [c evaluateScript:compile(raw, prefs)];
    return log;
}

#pragma mark - Independent look at SpringBoard (none of the script's own code)

static UIViewController *gIsland;
static UIView *gBackground;
static NSMutableArray<UIView *> *gPills;

static void walk(UIView *v, void (^visit)(UIView *)) {
    visit(v);
    for (UIView *s in v.subviews) walk(s, visit);
}

static void findController(UIViewController *vc, int depth) {
    OUT(@"info  %@%@", [@"" stringByPaddingToLength:depth * 2 withString:@" " startingAtIndex:0], vc.class);
    if ([vc isKindOfClass:objc_getClass("SBSystemApertureViewController")]) gIsland = vc;
    for (UIViewController *child in vc.childViewControllers) findController(child, depth + 1);
}

static NSUInteger hiddenPills(void) {
    NSUInteger n = 0;
    for (UIView *p in gPills) n += p.hidden;
    return n;
}

static void survey(void) {
    gPills = [NSMutableArray array];
    Class pill = objc_getClass("_SBGainMapView");
    for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
        if (![NSStringFromClass(scene.class) containsString:@"Aperture"]) continue;
        for (UIWindow *w in ((UIWindowScene *)scene).windows) {
            OUT(@"info  %@ > %@ %@", scene.class, w.class, NSStringFromCGRect(w.frame));
            if (w.rootViewController) findController(w.rootViewController, 1);
            walk(w, ^(UIView *v) { if ([v isKindOfClass:pill]) [gPills addObject:v]; });
        }
    }
    Ivar iv = class_getInstanceVariable(objc_getClass("SBSystemApertureViewController"), "_containerBackgroundParent");
    OUT(@"info  _containerBackgroundParent type: %s", iv ? ivar_getTypeEncoding(iv) : "missing");
    if (gIsland && iv) gBackground = object_getIvar(gIsland, iv);
    OUT(@"info  island view %@, pill views %lu, hidden by iOS %lu", NSStringFromCGRect(gIsland.viewIfLoaded.frame),
        (unsigned long)gPills.count, (unsigned long)hiddenPills());
}

// How far UIKit itself says the island's content moved inside its window.
static CGPoint contentShift(void) {
    UIView *root = gIsland.view, *inner = root.subviews.firstObject;
    if (!inner) return CGPointZero;
    CGPoint moved = [inner convertPoint:CGPointZero toView:root.window];
    CATransform3D keep = root.layer.sublayerTransform;
    root.layer.sublayerTransform = CATransform3DIdentity;
    CGPoint plain = [inner convertPoint:CGPointZero toView:root.window];
    root.layer.sublayerTransform = keep;
    return CGPointMake(moved.x - plain.x, moved.y - plain.y);
}

static void waitForScreenshot(NSString *name) {
    NSString *base = [gDir stringByAppendingFormat:@"/out/%@", name];
    [@"" writeToFile:[base stringByAppendingString:@".ready"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
    NSString *go = [base stringByAppendingString:@".go"];
    for (int i = 0; i < 300 && ![NSFileManager.defaultManager fileExistsAtPath:go]; i++) usleep(100000);
}

static void scenario(NSString *name, NSDictionary *values, CGFloat x, CGFloat y, CGFloat alpha, BOOL hidden) {
    OUT(@"\n== %@", name);
    CFAbsoluteTime start = CFAbsoluteTimeGetCurrent();
    NSString *log = runScript(values);
    OUT(@"info  took %.0f ms", (CFAbsoluteTimeGetCurrent() - start) * 1000);
    check([log containsString:@"done in"] && ![log containsString:@"ERROR"] && ![log containsString:@"EXCEPTION"],
          @"script reports success");
    usleep(700000);
    onMain(^{
        [gIsland.view setNeedsLayout];
        [gIsland.view layoutIfNeeded];
        CGPoint s = contentShift();
        check(fabs(s.x - x) < 0.6 && fabs(s.y - y) < 0.6,
              [NSString stringWithFormat:@"content moved by %@, expected {%.1f, %.1f}", NSStringFromCGPoint(s), x, y]);
        check(fabs(gBackground.alpha - alpha) < 0.01,
              [NSString stringWithFormat:@"background alpha %.2f, expected %.2f", gBackground.alpha, alpha]);
        NSString *pills = [NSString stringWithFormat:@"%lu of %lu pill views hidden",
                           (unsigned long)hiddenPills(), (unsigned long)gPills.count];
        if (hidden) check(gPills.count && hiddenPills() == gPills.count, pills);
        else OUT(@"info  %@", pills);
    });
    waitForScreenshot(name);
}

static void runAll(void) {
    __block CGFloat w = 0;
    __block NSUInteger hiddenBefore = 0;
    onMain(^{
        OUT(@"info  iOS %@", UIDevice.currentDevice.systemVersion);
        w = UIScreen.mainScreen.bounds.size.width;
        survey();
        hiddenBefore = hiddenPills();
        OUT(@"info  SpringBoard has systemApertureControllerForMainDisplay: %d",
            [UIApplication.sharedApplication
                respondsToSelector:NSSelectorFromString(@"systemApertureControllerForMainDisplay")]);
    });
    check(gIsland != nil, @"Dynamic Island controller exists");
    check(gBackground != nil, @"background view exists");
    if (!gIsland || !gBackground) return;

    CGFloat d = w * 0.065;
    waitForScreenshot(@"0-before");
    scenario(@"1-default", @{}, 0, d, 1, NO);
    scenario(@"2-default-again", @{}, 0, d, 1, NO);
    scenario(@"3-custom-position",
             @{@"isUseDefault": @"false", @"isCustomPosition": @"true", @"valueX": @"-20", @"valueY": @"150"},
             -20, 150, 1, NO);
    scenario(@"4-transparent-hidden", @{@"isTransparent": @"true", @"isHide": @"true"}, 0, d, 0, YES);
    scenario(@"5-scale-and-alpha",
             @{@"isUseDefault": @"false", @"isScalePosition": @"true", @"percent": @"0.2",
               @"isCustomAlpha": @"true", @"valueAlpha": @"0.30"},
             0, w * 0.2, 0.3, NO);
    scenario(@"6-i-look", @{@"isILook": @"true"}, 0, 44, 1, YES);
    scenario(@"7-all-off", @{@"isUseDefault": @"false"}, 0, 0, 1, NO);
    onMain(^{ check(hiddenPills() == hiddenBefore, @"pill views are back to how iOS had them"); });
}

__attribute__((constructor)) static void start(void) {
    @autoreleasepool {
        const char *dir = getenv("MINELAND_DIR");
        if (!dir || ![NSProcessInfo.processInfo.processName isEqual:@"SpringBoard"]) return;
        gDir = @(dir);
        NSString *result = [gDir stringByAppendingPathComponent:@"out/result.txt"];
        if ([NSFileManager.defaultManager fileExistsAtPath:result]) {  // SpringBoard restarted: it crashed
            [@"" writeToFile:[gDir stringByAppendingPathComponent:@"out/crashed"]
                  atomically:YES encoding:NSUTF8StringEncoding error:nil];
            return;
        }
        gKeep = [NSMutableArray array];
        gOut = fopen(result.UTF8String, "a");
        if (!gOut) return;
        out(@"info  loaded into SpringBoard");
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 25 * NSEC_PER_SEC),
                       dispatch_queue_create("mineland.test", DISPATCH_QUEUE_SERIAL), ^{
            runAll();
            out(gFailed ? [NSString stringWithFormat:@"\n%d FAILED", gFailed] : @"\nALL PASSED");
            [@"" writeToFile:[gDir stringByAppendingPathComponent:@"out/finished"]
                  atomically:YES encoding:NSUTF8StringEncoding error:nil];
        });
    }
}
