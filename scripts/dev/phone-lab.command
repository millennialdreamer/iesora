#!/bin/zsh
# Double-click this file on the paired Mac to opt in to one private-network session.
# CI can test exactly the same startup path with --loopback.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
export PATH="/opt/homebrew/opt/node@24/bin:/opt/homebrew/opt/postgresql@16/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
[[ -x node_modules/.bin/tsx && -f scripts/phone-lab.mjs ]] || { echo '请先按 HANDOFF.md 安装住晴依赖。';exit 1; }
case "${1:-}" in
  "") mode=--lan ;;
  --loopback) mode=--loopback ;;
  *) echo "参数只接受 --loopback。";exit 2 ;;
esac
if [[ "$mode" == --lan ]];then
  echo '住晴内测会在当前私有网络提供测试连接。请只在可信 Wi-Fi 下使用，按 Ctrl+C 关闭。'
  # Only the project-created demonstration database can be launched with one click.
  export IESORA_PG_PORT="$(node -e '
    const fs = require("node:fs")
    const source=fs.readFileSync("apps/api/.env","utf8")
    const fields=require("node:util").parseEnv(source)
    const u=new URL(fields.DATABASE_URL)
    if (!source.startsWith("# iesora-project-local\n") || fields.DEMO_AUTH!=="true" ||
        u.hostname!=="127.0.0.1" || u.pathname!=="/iesora" || !/^\d{4,5}$/.test(u.port))process.exit(2)
    process.stdout.write(u.port)
  ')"
  [[ -n "$IESORA_PG_PORT" ]] || { echo '请在本机演示工程内启动。';exit 1; }
  [[ -z "${DATABASE_URL:-}" && -z "${DOTENV_CONFIG_PATH:-}" ]] || { echo '请使用没有外部数据库配置的新终端。';exit 1; }
  [[ -e "$HOME/.local/share/iesora/lab/server.pem" ]] || { echo '请先在该 Mac 上生成内测包。';exit 1; }
  export IESORA_API_PORT=4311
  node scripts/database.mjs up
fi
export IESORA_API_PORT="${IESORA_API_PORT:-4311}"
[[ "$IESORA_API_PORT" =~ '^[0-9]{4,5}$' ]] || exit 2
function iesora_phone_api_ready() {
  curl --noproxy '*' -fsS -m 2 "http://127.0.0.1:$IESORA_API_PORT/api/v1/health" 2>/dev/null |grep -q '"ok":true'
}
if ! iesora_phone_api_ready;then
  if [[ "$mode" == --loopback ]];then echo '请先启动本机测试 API。';exit 1;fi
  export NODE_ENV=development HOST=127.0.0.1 PORT="$IESORA_API_PORT"
  (cd apps/api && exec node --import tsx dev/server.ts) &
  child=$!
  # Limit cleanup to the exact child started by this launcher. Existing servers stay up.
  trap 'if kill -0 "$child" 2>/dev/null;then kill -TERM "$child" 2>/dev/null || true;fi' EXIT
  for attempt in {1..40};do
    if iesora_phone_api_ready;then break;fi
    kill -0 "$child" 2>/dev/null || { echo '本机测试 API 未启动。';exit 1; }
    sleep 0.5
  done
  iesora_phone_api_ready || { echo '请检查 4311 和本机测试数据库。';exit 1; }
fi
node scripts/phone-lab.mjs serve "$mode"
