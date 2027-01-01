#!/bin/bash
set -euo pipefail
out=${1:?output directory}
profile=${NOTARY_PROFILE:-CleanerLinks-Notary}
identity=$(security find-identity -v -p codesigning | awk '/Developer ID Application:.*\(W6GD3S4634\)/ {print $2}')
[[ "$identity" =~ ^[0-9A-F]{40}$ ]] || { echo "Expected one valid CleanerLinks Developer ID Application identity"; exit 1; }
sdk="$out/sparkle"
bash mac/sparkle.sh "$sdk"
[[ $("$sdk/bin/generate_keys" --account CleanerLinks-Sparkle -p) == "$(cat mac/sparkle.pub)" ]]
python3 mac/bundle.py "$out" "$(git rev-list --count HEAD)"
app="$out/CleanerLinks.app"
ext="$app/Contents/PlugIns/CleanerLinks Extension.appex"
framework="$app/Contents/Frameworks/Sparkle.framework"
ditto "$sdk/Sparkle.framework" "$framework"
cp "$sdk/LICENSE" "$app/Contents/Resources/Sparkle-LICENSE.txt"
flags=(-mmacosx-version-min=14.0 -arch arm64 -arch x86_64 -fobjc-arc -O2 -Wall -framework SafariServices)
xcrun clang "${flags[@]}" -framework Cocoa -framework ServiceManagement -F"$sdk" -framework Sparkle \
  -Wl,-rpath,@executable_path/../Frameworks mac/main.m -o "$app/Contents/MacOS/CleanerLinks"
xcrun clang "${flags[@]}" -fapplication-extension -framework Foundation -Wl,-e,_NSExtensionMain mac/extension.m -o "$ext/Contents/MacOS/CleanerLinksExtension"
sign=(codesign --timestamp --options runtime --sign "$identity")
for component in XPCServices/Installer.xpc XPCServices/Downloader.xpc Autoupdate Updater.app; do
  "${sign[@]}" --force "$framework/Versions/B/$component"
done
"${sign[@]}" --force "$framework"
"${sign[@]}" --entitlements "$out/extension.entitlements" "$ext"
"${sign[@]}" --entitlements "$out/host.entitlements" "$app"
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent --sequesterRsrc "$app" "$out/submission.zip"
xcrun notarytool submit "$out/submission.zip" --keychain-profile "$profile" --wait --output-format json > "$out/result.json"
cat "$out/result.json"
[[ $(plutil -extract status raw "$out/result.json") == Accepted ]]
xcrun stapler staple "$app"
ditto -c -k --keepParent --sequesterRsrc "$app" "$out/assets/CleanerLinks-macOS.zip"
