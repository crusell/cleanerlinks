# Publishing browser extensions

This repository publishes browser releases from a trusted signing Mac. The release version comes from `safari/manifest.json`. Pushing ordinary commits or tags does not invoke Apple signing. The Worker has its own deployment process.

## Release a version

1. Review the release source, including the scripts and workflow. Bump the Safari manifest to a new three-part version. Bump the Chromium manifest version whenever its extension files change so running browsers reload the new bundle. Run `python3 scripts/package.py`, run the project tests and push the reviewed changes to main.
2. On the signing Mac, use a clean, full checkout of the current main commit. Run `npm run release`. Allow Keychain access if prompted. For an Apple notarization rehearsal without any GitHub upload, use `npm run release -- --check`.
3. Check the [Actions run](https://github.com/crusell/cleanerlinks/actions/workflows/release.yml) and [release](https://github.com/crusell/cleanerlinks/releases/latest). Test toolbar pairing, shortening and clipboard access in Safari before announcing a release.

The command tests the extension, rebuilds both source ZIPs and compares them with the committed downloads. It builds universal macOS 14+ binaries, signs the sandboxed extension and host with Hardened Runtime and timestamps, submits to Apple, staples the accepted ticket, signs SHA256SUMS with ML-DSA-65 and verifies the unpacked download. The bundle build number uses Git history length. Preserve main history.

A temporary `release-assets/vX.Y.Z` branch adds three ZIPs, a signed appcast, checksums and a detached signature. GitHub Actions verifies the parent against main, checks both source ZIPs, the ML-DSA signature, hashes, versions, Apple team and notarization. It creates a release tagged at the source commit, then removes the staging branch. The command waits for the public signature. No self-hosted runner or Apple credentials are needed on GitHub.

## Signing Mac

Use macOS 26+ with Secure Enclave support, current Apple Command Line Tools (including notarytool and stapler), Python 3, Node 22.24+ and SSH push access to the repository. The public workflow needs GitHub Actions with contents write permission. Keep the Developer ID Application identity for the team in `mac/build.sh` in the login Keychain. Store the notary credentials interactively with `xcrun notarytool store-credentials CleanerLinks-Notary`. Set NOTARY_PROFILE for a different profile.

The Secure Enclave key reference lives at `.git/cleanerlinks.se` on this Mac. Keep an access-controlled backup of the wrapped reference before replacing the checkout. It is device-bound. Never add it to Git. If moving to a new Mac, enroll a new release key and publish its fingerprint through a trusted channel. For initial enrollment in a fork, move aside the old public key first, then run `(umask 077 && swift mac/signature.swift init .git/cleanerlinks.se)`. Commit only the new public key, update the documented fingerprint, team checks, bundle IDs, repository URLs and workflow guard. Never run unreviewed code on the signing machine.

## Recovery

Rehearsals and submissions stay in the ignored SafariBuild directory. For a rejection, inspect result.json and run `xcrun notarytool log SUBMISSION_ID --keychain-profile CleanerLinks-Notary`. For an upload timeout, inspect Actions, drafts, tags and the staging branch before retrying. Re-run a failed job if main has not changed and there is no conflicting tag or draft. If a release already exists, verify it and remove the leftover staging branch. Never overwrite published ZIPs. Use a new version for corrections.

## Sparkle updates

The build downloads the pinned [Sparkle](https://sparkle-project.org/) SDK and checks its SHA-256 digest before extraction. It embeds the framework, signs the nested helpers, then signs and notarizes the app. The release script uses the dedicated CleanerLinks-Sparkle account in the login Keychain to sign the stapled ZIP and the appcast. Keep access to this key across releases. The build compares its public key with `mac/sparkle.pub`. A fork should generate its own key with Sparkle’s `generate_keys --account CleanerLinks-Sparkle`, update the public key and change the feed URL, bundle identifiers and archive URLs before distributing its first build.

The feed points at the exact versioned ZIP. Publish appcast.xml with every stable release and keep build numbers increasing. The signed XML must remain byte-for-byte unchanged. Check **Check for Updates…** from an earlier updater-enabled build on a test Mac after publishing. Loss of the update key requires distributing a manual upgrade with a new trust anchor.


## Chromium update test

From 0.5.0 the signed app contains the Chromium runtime files from the same ZIP uploaded to GitHub. Both the local and GitHub release checks compare them byte for byte. Run `npx playwright install chromium` and `node scripts/chromium-update-smoke.js`. For installed Edge, run `node scripts/chromium-update-smoke.js msedge`. The test uses an isolated profile, replaces a simulated app directory, confirms that an open options page delays reload, triggers the local alarm and checks that the saved dashboard survives the upgrade.
