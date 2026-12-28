// AppKit creates and owns the localized Look Up and Translate commands.
// Never call private selectors or implement translation outside the system UI.
#import <AppKit/AppKit.h>
#include <node_api.h>

@interface SelectionView : NSTextView
@property(nonatomic) napi_threadsafe_function completion;
@property(nonatomic,strong) id observer;
- (void)finish:(NSString *)replacement;
@end

static SelectionView *active;
static char highlight;

@implementation SelectionView
- (NSView *)hitTest:(NSPoint)point { return nil; }
- (BOOL)acceptsFirstResponder { return NO; }
- (void)didChangeText {
    [super didChangeText];
    if (self == active && self.completion) {
        NSString *replacement = self.string.copy;
        dispatch_async(dispatch_get_main_queue(), ^{ [self finish:replacement]; });
    }
}
- (void)finish:(NSString *)replacement {
    if (self != active) return;
    if (self.observer) [NSNotificationCenter.defaultCenter removeObserver:self.observer];
    self.observer = nil;
    if (self.completion) {
        void *data = (__bridge_retained void *)replacement;
        if (napi_call_threadsafe_function(self.completion, data, napi_tsfn_nonblocking) != napi_ok)
            CFBridgingRelease(data);
        napi_release_threadsafe_function(self.completion, napi_tsfn_release);
        self.completion = NULL;
    }
    [self removeFromSuperview];
    active = nil;
}
@end

static void complete(napi_env env, napi_value callback, void *context, void *data) {
    BOOL showing = data == &highlight;
    NSString *text = showing ? nil : CFBridgingRelease(data);
    if (!env || !callback) return;
    napi_value receiver, value;
    napi_get_undefined(env, &receiver);
    if (text) napi_create_string_utf8(env, text.UTF8String, NAPI_AUTO_LENGTH, &value);
    else napi_get_null(env, &value);
    napi_value args[2] = { value };
    napi_get_boolean(env, showing, &args[1]);
    napi_call_function(env, receiver, callback, 2, args, NULL);
}

static void augment(NSMenu *menu, SelectionView *view) {
    NSWindow *window = view.window;
    if (!window || active != view) return;
    NSPoint point = [view convertPoint:NSMakePoint(5, 8) toView:nil];
    NSEvent *event = [NSEvent mouseEventWithType:NSEventTypeRightMouseDown location:point
        modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime
        windowNumber:window.windowNumber context:nil eventNumber:1 clickCount:1 pressure:1];
    [view setSelectedRange:NSMakeRange(0, view.string.length)];
    NSMenu *native = [view menuForEvent:event];
    NSInteger index = 0;
    for (NSMenuItem *item in native.itemArray) {
        if (item.separatorItem) break;
        // Only import the selection-specific group. Leave editing, services and
        // Writing Tools attached to Chromium's real first responder.
        if (!item.target || !item.action || item.submenu || item.keyEquivalent.length) continue;
        [native removeItem:item];
        [menu insertItem:item atIndex:index++];
    }
    if (!index) { [view finish:nil]; return; }
    NSArray *commands = [menu.itemArray subarrayWithRange:NSMakeRange(0, index)];
    [menu insertItem:NSMenuItem.separatorItem atIndex:index];
    __weak SelectionView *weakView = view;
    view.observer = [NSNotificationCenter.defaultCenter addObserverForName:NSMenuWillSendActionNotification
        object:menu queue:nil usingBlock:^(NSNotification *note) {
        SelectionView *current = weakView;
        if (!current || current != active) return;
        if ([commands containsObject:note.userInfo[@"MenuItem"]])
            napi_call_threadsafe_function(current.completion, &highlight, napi_tsfn_nonblocking);
    }];
}

static napi_value prepare(napi_env env, napi_callback_info info) {
    [active finish:nil];
    napi_value args[5], no, yes, name;
    napi_get_boolean(env, false, &no);
    napi_get_boolean(env, true, &yes);
    size_t count = 5, length = 0, bytes = 0;
    void *handle = NULL;
    double m[8];
    char family[256];
    if (napi_get_cb_info(env, info, &count, args, NULL, NULL) != napi_ok || count != 5 ||
        napi_get_buffer_info(env, args[0], &handle, &bytes) != napi_ok || bytes != sizeof(void *) ||
        napi_get_value_string_utf16(env, args[1], NULL, 0, &length) != napi_ok || !length || length > 8000 ||
        napi_get_value_string_utf8(env, args[3], family, sizeof(family), NULL) != napi_ok) return no;
    for (int i = 0; i < 8; ++i) {
        napi_value value;
        if (napi_get_element(env, args[2], i, &value) != napi_ok ||
            napi_get_value_double(env, value, &m[i]) != napi_ok || !isfinite(m[i]) || fabs(m[i]) > 1000000) return no;
    }
    double x=m[0], y=m[1], width=m[2], indent=m[3], size=m[4], height=m[5];
    if (width <= 0 || indent < 0 || indent >= width || size <= 0 || size > 512 || height <= 0 || height > 1024) return no;
    NSView *host = (__bridge NSView *)*(void **)handle;
    if (!host.window || host.window != NSApp.keyWindow) return no;
    char16_t text[8001];
    if (napi_get_value_string_utf16(env, args[1], text, length + 1, &length) != napi_ok) return no;
    NSView *parent = host.window.contentView;
    CGFloat top = parent.isFlipped ? y : NSHeight(parent.bounds) - y - height;
    SelectionView *view = [[SelectionView alloc] initWithFrame:NSMakeRect(x, top, ceil(width)+1, height)];
    view.richText = NO;
    view.textContainerInset = NSZeroSize;
    view.textContainer.lineFragmentPadding = 0;
    NSFont *font = [NSFontManager.sharedFontManager fontWithFamily:[NSString stringWithUTF8String:family]
        traits:m[6] ? NSBoldFontMask : 0 weight:m[6] ? 9 : 5 size:size];
    view.font = font ?: [NSFont systemFontOfSize:size weight:m[6] ? NSFontWeightBold : NSFontWeightRegular];
    NSMutableParagraphStyle *paragraph = [NSMutableParagraphStyle new];
    // A single DOM line must never reflow because of fractional glyph advances.
    if (!m[7]) paragraph.lineBreakMode = NSLineBreakByClipping;
    paragraph.firstLineHeadIndent = indent;
    paragraph.minimumLineHeight = paragraph.maximumLineHeight = height;
    view.defaultParagraphStyle = paragraph;
    view.alphaValue = 0;
    view.accessibilityElement = NO;
    view.string = [NSString stringWithCharacters:(const unichar *)text length:length];
    [view.textStorage addAttribute:NSParagraphStyleAttributeName value:paragraph range:NSMakeRange(0, length)];
    [view.layoutManager ensureLayoutForTextContainer:view.textContainer];
    // TextKit places extra line spacing above the glyphs. Chromium splits
    // the leading across both edges of the CSS line box.
    CGFloat leading = height - [view.layoutManager defaultLineHeightForFont:view.font];
    if (leading > 0) {
        [view.textStorage addAttribute:NSBaselineOffsetAttributeName value:@(leading / 2) range:NSMakeRange(0, length)];
        [view.layoutManager ensureLayoutForTextContainer:view.textContainer];
    }
    CGFloat total = ceil(NSHeight([view.layoutManager usedRectForTextContainer:view.textContainer]));
    if (total > height) view.frame = NSMakeRect(x, parent.isFlipped ? y : top + height - total, ceil(width)+1, total);
    napi_create_string_utf8(env, "GrideaSelection", NAPI_AUTO_LENGTH, &name);
    napi_threadsafe_function completion;
    if (napi_create_threadsafe_function(env, args[4], NULL, name, 2, 1, NULL, NULL, NULL, complete, &completion) != napi_ok) return no;
    napi_unref_threadsafe_function(env, completion);
    view.completion = completion;
    active = view;
    [parent addSubview:view];
    __weak SelectionView *weakView = view;
    view.observer = [NSNotificationCenter.defaultCenter addObserverForName:NSMenuDidBeginTrackingNotification
        object:nil queue:nil usingBlock:^(NSNotification *note) {
        SelectionView *current = weakView;
        NSMenu *menu = note.object;
        if (!current || ![menu isKindOfClass:NSMenu.class] || menu.supermenu) return;
        [NSNotificationCenter.defaultCenter removeObserver:current.observer];
        current.observer = nil;
        if (menu == NSApp.mainMenu || [menu indexOfItemWithTarget:nil andAction:@selector(copy:)] < 0) {
            [current finish:nil];
            return;
        }
        augment(menu, current);
    }];
    return yes;
}

static napi_value cancel(napi_env env, napi_callback_info info) {
    [active finish:nil];
    return NULL;
}

NAPI_MODULE_INIT() {
    napi_property_descriptor methods[] = {
        { "prepare", NULL, prepare, NULL, NULL, NULL, napi_default, NULL },
        { "cancel", NULL, cancel, NULL, NULL, NULL, napi_default, NULL },
    };
    napi_define_properties(env, exports, 2, methods);
    return exports;
}
