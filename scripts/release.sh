#!/bin/bash
# Called from the project root by npm. No credentials enter the staging branch.
set -euo pipefail
version=$(plutil -extract version raw safari/manifest.json)
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
tag=v$version
remote=git@github.com:crusell/cleanerlinks.git
branch="release-assets/$tag"
gitdir=$(git rev-parse --absolute-git-dir)
if [[ -f "$gitdir/github_hosts" ]]; then
  export GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=yes -o UserKnownHostsFile='$gitdir/github_hosts'"
fi
case "${1:-}" in
  --check) publish=false ;;
  "") publish=true ;;
  *) echo "Use npm run release or npm run release -- --check"; exit 1 ;;
esac
[[ -z $(git status --porcelain) ]] || { echo "Commit changes first"; exit 1; }
[[ $(git rev-parse --is-shallow-repository) == false ]]
head=$(git rev-parse HEAD)
if $publish; then
  refs=$(git ls-remote "$remote" refs/heads/main "refs/heads/$branch" "refs/tags/$tag")
  [[ "$refs" == "$head"$'\t'refs/heads/main ]] || { echo "Expected current main and unused $tag and $branch"; exit 1; }
fi
node --test test/extension.test.js
mkdir -p SafariBuild
out=$(mktemp -d "$PWD/SafariBuild/$tag.XXXXXX")
echo "Building in $out"
python3 scripts/package.py "$out/assets"
for file in CleanerLinks-{Chromium,Safari}.zip SHA256SUMS; do
  cmp "$out/assets/$file" "downloads/$file" || { echo "Run python3 scripts/package.py and commit the archives"; exit 1; }
done
bash mac/build.sh "$out"
bash mac/appcast.sh "$out"
(cd "$out/assets"; shasum -a 256 CleanerLinks-macOS.zip appcast.xml >> SHA256SUMS)
swift mac/signature.swift sign "$gitdir/cleanerlinks.se" "$out/assets/SHA256SUMS"
bash mac/verify.sh "$out/assets"
if ! $publish; then exit 0; fi
[[ -z $(git status --porcelain) && $(git rev-parse HEAD) == "$head" ]]
# Construct an isolated commit. Never stage the working tree or build credentials.
export GIT_INDEX_FILE="$out/index"
git read-tree "$head"
for asset in "$out/assets"/CleanerLinks-{Chromium,Safari,macOS}.zip "$out/assets"/appcast.xml "$out/assets"/SHA256SUMS{,.sig}; do
  git update-index --add --cacheinfo "100644,$(git hash-object -w "$asset"),release-assets/${asset##*/}"
done
commit=$(git -c user.name=CleanerLinks -c user.email=crusell@users.noreply.github.com commit-tree "$(git write-tree)" -p "$head" -m "Stage verified downloads for $tag")
git push "$remote" "$commit:refs/heads/$branch"
echo "Publishing through https://github.com/crusell/cleanerlinks/actions/workflows/release.yml"
for attempt in {1..60}; do
  if curl -fsSL "https://github.com/crusell/cleanerlinks/releases/download/$tag/SHA256SUMS.sig" -o "$out/published.sig" 2>/dev/null; then
    cmp "$out/published.sig" "$out/assets/SHA256SUMS.sig"
    echo "Published https://github.com/crusell/cleanerlinks/releases/tag/$tag"
    exit 0
  fi
  sleep 10
done
echo "Publication unconfirmed. Inspect the Actions run before retrying."
exit 1
