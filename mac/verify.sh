#!/bin/bash
set -euo pipefail
assets=${1:?archive directory}
swift mac/signature.swift verify "$assets/SHA256SUMS.sig" "$assets/SHA256SUMS"
(
  cd "$assets"
  shasum -a 256 CleanerLinks-{Chromium,Safari,macOS}.zip appcast.xml | cmp SHA256SUMS -
)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ditto -x -k "$assets/CleanerLinks-macOS.zip" "$tmp"
app="$tmp/CleanerLinks.app"
ext="$app/Contents/PlugIns/CleanerLinks Extension.appex"
for bundle in "$app" "$ext"; do
  codesign --verify --strict -R='anchor apple generic and certificate leaf[subject.OU] = "W6GD3S4634"' "$bundle"
  [[ $(plutil -extract CFBundleShortVersionString raw "$bundle/Contents/Info.plist") == "$(plutil -extract version raw safari/manifest.json)" ]]
done
# Ensure Chrome and Edge receive exactly the code in the public source ZIP.
ditto -x -k "$assets/CleanerLinks-Chromium.zip" "$tmp"
diff -qr -x README.md -x LICENSE "$tmp/CleanerLinks-Chromium" "$app/Contents/Resources/Chromium"
xcrun stapler validate "$app"
spctl --assess --type execute --verbose=4 "$app"
