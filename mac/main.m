#import <Cocoa/Cocoa.h>
#import <ServiceManagement/ServiceManagement.h>
#import <Sparkle/Sparkle.h>
#import <SafariServices/SafariServices.h>
static NSString *extensionID = @"com.crusell.CleanerLinks.Extension";

@interface Host : NSObject <NSApplicationDelegate, NSWindowDelegate, SPUUpdaterDelegate>
@property(strong) SPUStandardUpdaterController *updates;
@property(copy) dispatch_block_t pendingInstall;
@property(strong) NSWindow *window;
@property(strong) NSTextField *status;
@end

@implementation Host
- (void)showWindow {
    [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
    [self.window makeKeyAndOrderFront:nil];
    [NSApp activate];
    [self refresh];
}
- (BOOL)applicationShouldHandleReopen:(NSApplication *)app hasVisibleWindows:(BOOL)visible {
    [self showWindow];
    return NO;
}
- (void)windowWillClose:(NSNotification *)note {
    if (self.updates.updater.automaticallyChecksForUpdates) {
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        [self installWhenHidden];
    } else {
        [NSApp terminate:nil];
    }
}
- (void)toggleUpdates:(NSButton *)button {
    BOOL enabled = button.state == NSControlStateValueOn;
    self.updates.updater.automaticallyChecksForUpdates = enabled;
    self.updates.updater.automaticallyDownloadsUpdates = enabled;
}
- (void)toggleLogin:(NSButton *)button {
    SMAppService *service = SMAppService.mainAppService;
    NSError *error = nil;
    if (button.state == NSControlStateValueOn) [service registerAndReturnError:&error];
    else [service unregisterAndReturnError:&error];
    button.state = service.status == SMAppServiceStatusEnabled;
    if (service.status == SMAppServiceStatusRequiresApproval) [SMAppService openSystemSettingsLoginItems];
    else if (error) [[NSAlert alertWithError:error] runModal];
}
- (BOOL)updater:(SPUUpdater *)updater willInstallUpdateOnQuit:(SUAppcastItem *)item
        immediateInstallationBlock:(void (^)(void))install {
    self.pendingInstall = install;
    if (!self.window.visible) [self installWhenHidden];
    return YES;
}
- (void)installWhenHidden {
    if (!self.pendingInstall) return;
    [NSUserDefaults.standardUserDefaults setBool:YES forKey:@"BackgroundRelaunch"];
    dispatch_async(dispatch_get_main_queue(), self.pendingInstall);
    self.pendingInstall = nil;
}
- (void)copyFolder:(NSButton *)sender {
    NSURL *folder = [NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"Chromium"];
    NSPasteboard *board = NSPasteboard.generalPasteboard;
    [board clearContents];
    if ([board setString:folder.path forType:NSPasteboardTypeString]) {
        NSString *title = sender.title;
        sender.enabled = NO;
        sender.title = @"Path copied";
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 2 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
            sender.title = title;
            sender.enabled = YES;
        });
    }
}
- (void)openSettings:(id)sender {
    [SFSafariApplication showPreferencesForExtensionWithIdentifier:extensionID completionHandler:^(NSError *err){
        if (err) dispatch_async(dispatch_get_main_queue(), ^{
            self.status.stringValue = @"Open Safari → Settings → Extensions to enable CleanerLinks.";
        });
    }];
}
- (void)refresh {
    [SFSafariExtensionManager getStateOfSafariExtensionWithIdentifier:extensionID completionHandler:^(SFSafariExtensionState *state,NSError *error){
        dispatch_async(dispatch_get_main_queue(), ^{
            self.status.stringValue = state.enabled ? @"Enabled in Safari" : @"Enable CleanerLinks in Safari → Settings → Extensions.";
        });
    }];
}
- (void)applicationDidBecomeActive:(NSNotification *)note { [self refresh]; }
- (NSTextField *)label:(NSString *)s size:(CGFloat)pt weight:(NSFontWeight)weight color:(NSColor *)color {
    NSTextField *f = [NSTextField wrappingLabelWithString:s];
    f.font=[NSFont systemFontOfSize:pt weight:weight];
    f.textColor=color; f.alignment=NSTextAlignmentCenter;
    f.preferredMaxLayoutWidth=400;
    [f.widthAnchor constraintEqualToConstant:400].active=YES;
    return f;
}
- (void)applicationDidFinishLaunching:(NSNotification *)note {
    NSAppleEventDescriptor *event = NSAppleEventManager.sharedAppleEventManager.currentAppleEvent;
    BOOL hidden = [event paramDescriptorForKeyword:keyAEPropData].enumCodeValue == keyAELaunchedAsLogInItem ||
                  [event paramDescriptorForKeyword:keyAELaunchedAsLogInItem] != nil ||
                  [NSUserDefaults.standardUserDefaults boolForKey:@"BackgroundRelaunch"];
    [NSUserDefaults.standardUserDefaults removeObjectForKey:@"BackgroundRelaunch"];
    self.updates = [[SPUStandardUpdaterController alloc] initWithStartingUpdater:YES updaterDelegate:self userDriverDelegate:nil];
    self.window=[[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,500,610) styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable backing:NSBackingStoreBuffered defer:NO];
    self.window.title=@"CleanerLinks"; self.window.releasedWhenClosed=NO; self.window.delegate=self;
    self.window.titleVisibility=NSWindowTitleHidden;
    self.window.titlebarAppearsTransparent=YES;
    NSImageView *icon=[NSImageView imageViewWithImage:NSApp.applicationIconImage];
    [icon.widthAnchor constraintEqualToConstant:88].active=YES;
    [icon.heightAnchor constraintEqualToConstant:88].active=YES;
    icon.imageScaling=NSImageScaleProportionallyUpOrDown;
    NSTextField *title=[self label:@"CleanerLinks" size:25 weight:NSFontWeightSemibold color:NSColor.labelColor];
    self.status=[self label:@"Checking Safari…" size:14 weight:NSFontWeightMedium color:NSColor.labelColor];
    NSTextField *intro=[self label:@"In your CleanerLinks dashboard, choose API → Pair Safari. Paste the code into the toolbar extension once. Then click the link icon on any page to shorten and copy its address." size:14 weight:NSFontWeightRegular color:NSColor.secondaryLabelColor];
    NSButton *btn=[NSButton buttonWithTitle:@"Open Safari Settings" target:self action:@selector(openSettings:)];
    btn.controlSize=NSControlSizeLarge;btn.keyEquivalent=@"\r";
    btn.bezelColor=[NSColor colorWithSRGBRed:.06 green:.40 blue:.34 alpha:1];
    NSTextField *instructions = [self label:@"For Chrome or Edge, choose Load unpacked in Developer mode. Press ⇧⌘G and paste the folder path." size:13 weight:NSFontWeightRegular color:NSColor.secondaryLabelColor];
    NSButton *copy = [NSButton buttonWithTitle:@"Copy Chrome & Edge Folder Path" target:self action:@selector(copyFolder:)];
    NSButton *automatic = [NSButton checkboxWithTitle:@"Automatically install updates from GitHub" target:self action:@selector(toggleUpdates:)];
    automatic.state = self.updates.updater.automaticallyChecksForUpdates && self.updates.updater.automaticallyDownloadsUpdates;
    NSButton *login = [NSButton checkboxWithTitle:@"Start in the background at login" target:self action:@selector(toggleLogin:)];
    login.state = SMAppService.mainAppService.status == SMAppServiceStatusEnabled;
    NSButton *check = [NSButton buttonWithTitle:@"Check for Updates…" target:self.updates action:@selector(checkForUpdates:)];
    NSStackView *stack=[NSStackView stackViewWithViews:@[icon,title,self.status,intro,btn,instructions,copy,automatic,login,check]];
    stack.orientation=NSUserInterfaceLayoutOrientationVertical;
    stack.alignment=NSLayoutAttributeCenterX; stack.spacing=18;
    stack.translatesAutoresizingMaskIntoConstraints=NO;
    NSView *body=self.window.contentView;
    [body addSubview:stack];
    [stack.centerXAnchor constraintEqualToAnchor:body.centerXAnchor].active=YES;
    [stack.centerYAnchor constraintEqualToAnchor:body.centerYAnchor].active=YES;
    [self.window center];
    if (hidden) [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
    else [self showWindow];
}
@end
int main(int argc, const char *argv[]) {
    @autoreleasepool {
        NSApplication *app=[NSApplication sharedApplication];
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        NSMenu *bar=[NSMenu new]; NSMenuItem *entry=[NSMenuItem new];[bar addItem:entry];
        NSMenu *menu=[NSMenu new];[menu addItemWithTitle:@"About CleanerLinks" action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];
        [menu addItem:[NSMenuItem separatorItem]];
        [menu addItemWithTitle:@"Quit CleanerLinks" action:@selector(terminate:) keyEquivalent:@"q"];
        entry.submenu=menu;app.mainMenu=bar;
        __attribute__((objc_precise_lifetime)) Host *delegate=[Host new];app.delegate=delegate;[app run]; (void)delegate;
    }
    return 0;
}
