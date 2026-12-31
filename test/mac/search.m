// Runs applySearch() of mineland.js with Apple's real classes on a Mac, against a
// stand-in for SpringBoard's search window.
//   clang -fobjc-arc -framework Foundation -framework QuartzCore -framework JavaScriptCore test/mac/search.m -o /tmp/search && /tmp/search mineland.js
#import <Foundation/Foundation.h>
#import <JavaScriptCore/JavaScriptCore.h>
#import <QuartzCore/QuartzCore.h>
#import <objc/message.h>
#define CHECK(x) do { if (!(x)) { printf("FAILED line %d: %s\n", __LINE__, #x); exit(1); } } while (0)

@interface SBAssistantIslandStageController : NSObject { @public BOOL closed, gone; double alpha; int sets; } @end
@implementation SBAssistantIslandStageController
- (BOOL)isResidentInactive { return closed && !gone; }
- (void)_setHostWindowAlpha:(double)a { if (gone) return; alpha = a; sets++; }
@end
static int freed;
@interface Stage2 : SBAssistantIslandStageController @end
@implementation Stage2 - (void)dealloc { freed++; } @end

static uint64_t num(JSValue *v) { return v.isString ? strtoull(v.toString.UTF8String, NULL, 16) : (uint64_t)v.toDouble; }
static NSMutableArray *alive;
int main(int argc, char **argv) {
    NSString *js = [NSString stringWithContentsOfFile:@(argv[1]) encoding:NSUTF8StringEncoding error:nil];
    NSRange cut = [js rangeOfString:@"    say(\"v\" + VERSION + \" starting\");"]; CHECK(cut.length);
    js = [[js substringToIndex:cut.location] stringByAppendingString:@"applySearch(STORE); releaseStrings(); })();"];
    CALayer *store = [CALayer layer];
    NSMutableString *out = [NSMutableString string];
    void (^run)(BOOL) = ^(BOOL enabled) { @autoreleasepool {
        alive = [NSMutableArray array]; [out setString:@""];
        JSContext *c = [JSContext new];
        c.exceptionHandler = ^(JSContext *x, JSValue *e) { printf("JS: %s\n", e.toString.UTF8String); exit(1); };
        NSString *(^hex)(uint64_t) = ^(uint64_t v) { return [NSString stringWithFormat:@"0x%llx", v]; };
        c[@"log"] = ^(NSString *s) { [out appendFormat:@"%@\n", s]; };
        c[@"isEnabled"] = @(enabled); c[@"STORE"] = hex((uint64_t)store);
        c[@"r_class"] = ^(NSString *n) { return hex((uint64_t)NSClassFromString(n)); };
        c[@"r_sel"] = ^(NSString *n) { return hex((uint64_t)NSSelectorFromString(n)); };
        c[@"r_nsstr"] = ^(NSString *n) { return hex((uint64_t)CFBridgingRetain([n mutableCopy])); };
        id msg = ^(void) { NSArray<JSValue *> *a = JSContext.currentArguments; uint64_t v[4] = {0};
            for (NSUInteger i = 2; i < a.count && i < 6; i++) v[i - 2] = num(a[i]);
            SEL sel = NSSelectorFromString(a[1].toString);
            __unsafe_unretained id target = (__bridge id)(void *)num(a[0]);
            uint64_t r = ((uint64_t (*)(id, SEL, uint64_t, uint64_t, uint64_t, uint64_t))objc_msgSend)(target, sel, v[0], v[1], v[2], v[3]);
            const char *type = [target methodSignatureForSelector:sel].methodReturnType;
            if (type[0] == 'v') r = 0;
            if (type[0] == '@' && r && ![a[1].toString isEqual:@"alloc"]) [alive addObject:(__bridge id)(void *)r];
            return hex(r); };
        c[@"r_msg2"] = msg; c[@"r_msg2_main"] = msg; c[@"r_responds"] = ^{ return @1; };
        [c evaluateScript:js];
        alive = nil;
    } };
    void (^post)(id) = ^(id stage) { @autoreleasepool { [NSNotificationCenter.defaultCenter postNotificationName:@"SBAssistantIslandLayoutDidChangeNotification" object:stage userInfo:@{}]; } };

    SBAssistantIslandStageController *a = [SBAssistantIslandStageController new]; a->alpha = 1;
    run(YES); printf("%s", out.UTF8String); CHECK([out containsString:@"search leaves at once"]);
    // Everything of the run is gone now; only the layer keeps the chain.
    a->closed = YES; post(a); CHECK(a->alpha == 0 && a->sets == 1);
    a->closed = NO; post(a); CHECK(a->alpha == 1 && a->sets == 2);
    for (int i = 0; i < 20000; i++) { a->closed = i & 1; post(a); CHECK(a->alpha == !(i & 1)); }
    // Lock and unlock: iOS throws the window away and makes a new one.
    @autoreleasepool { Stage2 *b = [Stage2 new]; b->alpha = 1; b->closed = YES; post(b); CHECK(b->alpha == 0); b->closed = NO; post(b); CHECK(b->alpha == 1); b->gone = YES; post(b); }
    a->closed = YES; post(a); CHECK(a->alpha == 0); CHECK(freed == 1);
    // Applying again adds nothing.
    int before = a->sets; run(YES); CHECK([out containsString:@"before"]); post(a); CHECK(a->sets == before + 1);
    // Off removes it.
    run(NO); a->alpha = 1; before = a->sets; post(a); CHECK(a->sets == before && a->alpha == 1); CHECK(![store valueForKey:@"minelandSearch"]);
    run(YES); post(a); CHECK(a->alpha == 0);
    printf("search: all passed\n"); return 0;
}
