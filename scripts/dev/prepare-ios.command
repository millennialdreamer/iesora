#!/bin/zsh
# Prepare an extracted iOS handoff without generating another native project.
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="/opt/homebrew/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
export EXPO_NO_DOTENV=1 EXPO_NO_TELEMETRY=1 COCOAPODS_DISABLE_STATS=true
base="apps/mobile/ios"
[[ -f "$base/Iesora.xcodeproj/project.pbxproj" && -f "$base/Podfile.lock" && -f "$base/.xcode.env" ]] || { echo '请在已解压的 iOS 工程交接包内运行。';exit 1; }
command -v node >/dev/null && command -v npm >/dev/null && command -v pod >/dev/null && command -v xcodebuild >/dev/null || { echo '请先安装 Node、npm、CocoaPods 与 Xcode。';exit 1; }
export EXPO_PUBLIC_EDITION="$(sed -n 's/^export EXPO_PUBLIC_EDITION=//p' "$base/.xcode.env")"
[[ "$EXPO_PUBLIC_EDITION" == experience || "$EXPO_PUBLIC_EDITION" == internal ]] || { echo '工程缺少版本配置，请检查 .xcode.env。';exit 1; }
export EXPO_PUBLIC_PACKAGED_MAP=1
if [[ ! -d node_modules ]];then npm ci --no-audit --no-fund;fi
npm run shared
cmp .local/mobile-assets/iesora-studio.html "$base/Iesora/iesora-studio.html"
cmp .local/mobile-assets/iesora-atlas.html "$base/Iesora/iesora-atlas.html"
if [[ "$EXPO_PUBLIC_EDITION" == internal ]];then
  cmp .local/mobile-lab/iesora-lab.cer "$base/Iesora/iesora-lab.cer"
fi
(cd "$base" && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 pod install --no-repo-update)
xcodebuild -list -workspace "$base/Iesora.xcworkspace"
echo "依赖已准备好。请用 Xcode 打开 $PWD/$base/Iesora.xcworkspace"
echo '未签名，未上传。归档和 TestFlight 操作见 docs/mobile-install.md。'
