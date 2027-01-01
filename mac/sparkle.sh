#!/bin/bash
set -euo pipefail
sdk=$1
mkdir -p "$sdk"
cd "$sdk"
curl -fsSL --proto '=https' --retry 3 https://github.com/sparkle-project/Sparkle/releases/download/2.11.2/Sparkle-2.11.2.tar.xz -o sdk.tar.xz
echo '5bf1bedbee125ed4de7fa2499969976ba5bd8e2a5bd0c2e3a6ad8757178ac528  sdk.tar.xz' | shasum -a 256 -c -
tar -xf sdk.tar.xz ./Sparkle.framework ./bin/sign_update ./bin/generate_keys ./LICENSE
