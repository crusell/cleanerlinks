#!/bin/bash
set -euo pipefail
out=$1
assets="$out/assets"
sign=("$out/sparkle/bin/sign_update" --account CleanerLinks-Sparkle)
archive="$assets/CleanerLinks-macOS.zip"
feed="$assets/appcast.xml"
info="$out/CleanerLinks.app/Contents/Info.plist"
version=$(plutil -extract CFBundleShortVersionString raw "$info")
build=$(plutil -extract CFBundleVersion raw "$info")
signature=$("${sign[@]}" -p "$archive")
"${sign[@]}" --verify "$archive" "$signature"
cat > "$feed" <<XML
<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle">
  <channel>
    <title>CleanerLinks for Safari</title>
    <sparkle:bundleIdentifier>com.crusell.CleanerLinks</sparkle:bundleIdentifier>
    <item>
      <title>CleanerLinks $version</title>
      <sparkle:version>$build</sparkle:version>
      <sparkle:shortVersionString>$version</sparkle:shortVersionString>
      <sparkle:minimumSystemVersion>14.0</sparkle:minimumSystemVersion>
      <enclosure url="https://github.com/crusell/cleanerlinks/releases/download/v$version/CleanerLinks-macOS.zip"
        length="$(stat -f %z "$archive")" type="application/octet-stream" sparkle:edSignature="$signature"/>
    </item>
  </channel>
</rss>
XML
"${sign[@]}" "$feed"
"${sign[@]}" --verify "$feed"
