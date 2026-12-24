#!/bin/zsh
# Brings this fork to the version of the installed T3 Code app, tests it and rebuilds the frontend.
# Safe to re-run: the live build in apps/web/dist changes only after the tests pass.
#   fork/update.sh           update when the app moved to a new version
#   fork/update.sh --build   test and rebuild the current version too
set -euo pipefail
cd "${0:A:h}/.."

app="/Applications/T3 Code (Beta).app"
[[ -d $app ]] || app="/Applications/T3 Code.app"
installed=$(defaults read "$app/Contents/Info.plist" CFBundleShortVersionString)
tag="v$installed"

if [[ -n $(git status --porcelain) ]]; then
  echo "STOP: uncommitted changes, or a merge that is not finished. Commit them, then run again."
  exit 1
fi

git fetch --quiet origin main
git merge --quiet --ff-only origin/main 2>/dev/null || true
git fetch --quiet upstream "refs/tags/${tag}:refs/tags/${tag}" || {
  echo "STOP: upstream has no release tag $tag. The installed app may be a preview build."
  exit 1
}

live=$(cat apps/web/dist/.fork-version 2>/dev/null || echo none)
if git merge-base --is-ancestor "$tag" HEAD && [[ $live == "$installed" && ${1:-} != --build ]]; then
  echo "NOTHING TO DO: the fork already matches the installed app ($installed)."
  exit 0
fi

if ! git merge-base --is-ancestor "$tag" HEAD; then
  git merge --no-edit "$tag" || {
    echo "STOP: merge conflicts with $tag. Resolve them as FORK.md says, commit, then run again."
    exit 2
  }
fi

export NVM_DIR="$HOME/.nvm"
source "$NVM_DIR/nvm.sh"
nvm install "$(node -p 'require("./package.json").engines.node')" >/dev/null
export PATH="$PWD/node_modules/.bin:$PATH"
npx -y "$(node -p 'require("./package.json").packageManager')" install --frozen-lockfile

cd apps/web
npx playwright install chromium-headless-shell
vp test run src/components/Sidebar
(cd ../.. && effect-tsgo vp check apps/web/src/components/Sidebar.tsx \
  apps/web/src/components/Sidebar.folding.browser.test.tsx apps/web/src/components/sidebar)

# The release build stamps its version; without it the app reports a version mismatch.
next=.t3/fork-next
rm -rf "$next"
APP_VERSION="$installed" vp build --outDir "$next" --emptyOutDir
[[ -s $next/index.html ]] || { echo "STOP: the build has no index.html."; exit 1; }
echo "$installed" > "$next/.fork-version"
# index.html goes last, because the app reloads its window when that file changes.
mkdir -p dist
rsync -a --exclude /index.html "$next/" dist/
rsync -a "$next/index.html" dist/index.html
rsync -a --delete "$next/" dist/
rm -rf "$next"
cd ../..

git push --quiet origin main
echo "DONE: the fork matches T3 Code $installed. Live build: $PWD/apps/web/dist"
