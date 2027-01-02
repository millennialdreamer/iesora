#!/bin/bash
# Every test group side by side, in a throwaway copy with its own database.
# The running site, its database and your files are not touched. Usually under a minute.
#   npm run check:fast
set -u
cd "$(dirname "$0")/../.." || exit 1
root=$PWD
command -v pg_ctl >/dev/null || export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
unset LC_ALL LANG DATABASE_URL
port=${IESORA_CHECK_PORT:-55442}
logs="$root/.local/check-logs"
copy=$(mktemp -d "${TMPDIR:-/tmp}/iesora-check.XXXXXX") || exit 1
mkdir -p "$logs"
finish() {
  (cd "$copy" && node scripts/database.mjs down >/dev/null 2>&1)
  case "$copy" in */iesora-check.*) rm -rf "$copy" ;; esac
}
trap finish EXIT
for item in "$root"/* "$root"/.nvmrc "$root"/.prettierrc; do
  cp -cR "$item" "$copy/" 2>/dev/null || cp -R "$item" "$copy/" || exit 1
done
cd "$copy" || exit 1
rm -rf ./apps/api/.env ./apps/api/uploads
if ! IESORA_PG_PORT=$port IESORA_PG_CONNECTIONS=150 npm run setup >"$logs/setup.log" 2>&1; then
  tail -20 "$logs/setup.log"
  echo "Setup failed. If port $port is taken, set IESORA_CHECK_PORT to a free one."
  exit 1
fi
lane() {
  local name=$1 start=$SECONDS code
  bash -c "$2" >"$logs/$name.log" 2>&1
  code=$?
  echo "$name exit=$code $((SECONDS - start))s"
  [ $code = 0 ] || echo "$name" >>failed
}
web='cd apps/web && npx vitest run --maxWorkers 2 --minWorkers 1'
ui='cd apps/api && npx tsx test/runWeb.ts'
{
  lane types 'npm run typecheck --workspaces --if-present && npm run openapi -w @iesora/api -- --check'
  # A single worker avoids contention on Prisma's global migration lock on slower volumes.
  lane api 'cd apps/api && npx tsx --test --test-concurrency="${IESORA_API_WORKERS:-2}" test/*.test.ts'
} &
{
  lane ui-journey "$ui journey client pages photos rooms"
  lane ui-web "$ui web-atlas"
} &
{
  lane ui-native "$ui native-atlas"
  lane map "$web city unit palette experience"
} &
wait
if [ -e failed ]; then
  echo "Failed: $(tr '\n' ' ' <failed). Logs are in .local/check-logs"
  exit 1
fi
echo 'All groups passed.'
