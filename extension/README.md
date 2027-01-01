# CleanerLinks extension

Extract the archive before installation.

**Chrome or Edge** — Open chrome://extensions or edge://extensions, turn on Developer mode, select Load unpacked and choose the folder containing manifest.json.

**Safari** — This is an unsigned source package. On a Mac with full Xcode, run the following command from the parent directory of the extracted folder, substituting the folder name and your signing identifier. Build and sign both targets in Xcode. Enable the extension in Safari settings.

```sh
xcrun safari-web-extension-converter ./CleanerLinks-Safari --app-name CleanerLinks --bundle-identifier org.example.cleanerlinks --copy-resources
```

Open a regular page, click CleanerLinks, enter your trusted HTTPS management origin and select Review link. The extension stores only the dashboard origin locally. The entire current URL, including its query and fragment, is passed to the dashboard. Avoid sensitive pages. Confirm the destination before saving. To switch servers, edit the address in the popup.
