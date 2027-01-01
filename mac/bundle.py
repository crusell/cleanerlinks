"""Assemble the host and extension from the exact published source archive."""
import json
import plistlib
import shutil
import sys
from pathlib import Path
from zipfile import ZipFile

out = Path(sys.argv[1])
app = out / "CleanerLinks.app/Contents"
extension = app / "PlugIns/CleanerLinks Extension.appex/Contents"
with ZipFile(out / "assets/CleanerLinks-Safari.zip") as archive:
    resources = extension / "Resources"
    resources.mkdir(parents=True)
    for entry in archive.namelist():
        name = Path(entry).name
        if name not in ("README.md", "LICENSE"):
            (resources / name).write_bytes(archive.read(entry))

version = json.loads((resources / "manifest.json").read_text())["version"]
for root in (app, extension):
    plugin = root == extension
    (root / "MacOS").mkdir(parents=True)
    info = dict(
        CFBundleName="CleanerLinks",
        CFBundleDisplayName="CleanerLinks",
        CFBundleDevelopmentRegion="en",
        CFBundleExecutable="CleanerLinksExtension" if plugin else "CleanerLinks",
        CFBundleIdentifier="com.crusell.CleanerLinks" + (".Extension" if plugin else ""),
        CFBundleInfoDictionaryVersion="6.0",
        CFBundlePackageType="XPC!" if plugin else "APPL",
        CFBundleShortVersionString=version,
        CFBundleVersion=sys.argv[2],
        LSMinimumSystemVersion="14.0",
        CFBundleSupportedPlatforms=["MacOSX"],
    )
    entitlements = {"com.apple.security.app-sandbox": True}
    if plugin:
        entitlements["com.apple.security.network.client"] = True
        info["NSExtension"] = dict(
            NSExtensionPointIdentifier="com.apple.Safari.web-extension",
            NSExtensionPrincipalClass="SafariWebExtensionHandler",
        )
    else:
        entitlements["com.apple.security.temporary-exception.mach-lookup.global-name"] = [
            info["CFBundleIdentifier"] + suffix for suffix in ("-spks", "-spki")
        ]
        info.update(
            SUFeedURL="https://github.com/crusell/cleanerlinks/releases/latest/download/appcast.xml",
            SUPublicEDKey=Path("mac/sparkle.pub").read_text().strip(),
            SUEnableInstallerLauncherService=True,
            SUEnableDownloaderService=True,
            SURequireSignedFeed=True,
            SURequireFeedBundleIdentifier=True,
            SUVerifyUpdateBeforeExtraction=True,
            SUAllowsKeyRotationBeforeExtraction=False,
            SUSignedFeedFailureExpirationInterval=0,
            SUEnableAutomaticChecks=True,
            SUAutomaticallyUpdate=True,
            SUScheduledCheckInterval=86400,
            NSPrincipalClass="NSApplication",
            CFBundleIconFile="AppIcon",
            LSApplicationCategoryType="public.app-category.utilities",
            NSHighResolutionCapable=True,
        )
    (root / "Info.plist").write_bytes(plistlib.dumps(info))
    (out / ("extension.entitlements" if plugin else "host.entitlements")).write_bytes(
        plistlib.dumps(entitlements)
    )

(app / "Resources").mkdir()
shutil.copyfile("LICENSE", app / "Resources/LICENSE.txt")
shutil.copyfile("mac/AppIcon.icns", app / "Resources/AppIcon.icns")
