#!/bin/bash
# Puts the public website online from the committed source.
#   npm run publish:site             build and list what would change, nothing leaves this computer
#   npm run publish:site -- --push   commit, push and wait until the new version is served
# Pushing needs the owner's go-ahead each time and write access to iesora-campus.
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$PWD
site="$root/.local/iesora-campus"
if [ "${1:-}" = --push ]; then
  [ -z "$(git status --porcelain)" ] || { echo 'Commit the source first.'; exit 1; }
  git fetch -q origin
  [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo 'Push the source to main first.'; exit 1; }
fi
npm run typecheck -w @iesora/web
npm run experience:pages
[ -d "$site/.git" ] || git clone -q https://github.com/millennialdreamer/iesora-campus.git "$site"
git -C "$site" fetch -q origin
git -C "$site" merge -q --ff-only origin/main
rsync -a --delete --exclude .git --exclude .DS_Store .local/pages-preview/iesora-campus/ "$site/"
git -C "$site" add -A
if git -C "$site" diff --cached --quiet; then
  echo 'The public site already matches this source.'
  exit 0
fi
git -C "$site" diff --cached --shortstat
if [ "${1:-}" != --push ]; then
  git -C "$site" reset -q
  echo 'Nothing was pushed. Add --push after the owner agrees.'
  exit 0
fi
git -C "$site" commit -q -m "${MESSAGE:-$(git log -1 --format=%s)}"
git -C "$site" push -q origin main
new=$(git -C "$site" rev-parse HEAD)
for _ in $(seq 40); do
  state=$(gh api repos/millennialdreamer/iesora-campus/pages/builds/latest --jq '.status+" "+.commit' || true)
  [ "$state" = "built $new" ] && { echo "Live: https://millennialdreamer.github.io/iesora-campus/ (${new:0:7})"; exit 0; }
  sleep 6
done
echo "Pushed ${new:0:7}, but GitHub has not finished serving it: $state"
exit 1
