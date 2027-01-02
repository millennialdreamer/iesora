# 住晴 3.1.0 手机安装与开发交接

[安卓体验版 APK](https://github.com/millennialdreamer/iesora/releases/download/v3.1.0/Iesora-3.1.0-experience.apk) · [GitHub Release 与校验文件](https://github.com/millennialdreamer/iesora/releases/tag/v3.1.0)

| 版本 | 手机里的名称 | 两端应用标识 | 数据与使用范围 |
| --- | --- | --- | --- |
| 独立体验 | 住晴体验 Iesora | `app.iesora.demo` | 免登录。1,000 套虚构房源和 49 所学校随包提供。消息为本机自动回复，预约和申请仅保存到当前设备，不会发给中介，不会留房。 |
| 本机内测 | 住晴内测 Iesora | `app.iesora.internal` | 先配对 Mac，再选测试租客或三个中介之一。业务请求写入本机 PostgreSQL。只在受信任的小范围内使用，不公开分发。 |

两个包可以共存，收藏、会话和账号状态相互隔离。版本号 3.1.0，构建号 30110。表中为标准工程标识，个人团队直装可能使用独立后缀。iPhone 直装须沿用该设备的原团队和原 Bundle ID，禁止先卸载。签名有效期以设备配置为准。暂无 TestFlight 邀请。

## 手机上怎么用

1. 在安卓手机浏览器打开上面的 APK，下载后点文件安装。如果系统要求允许来自该浏览器的安装，只对可信的来源临时开启，用完可关闭。设备需满足 Android 7.0 或更高版本及厂商的安装策略。可在电脑用 `shasum -a 256 -c Iesora-3.1.0-experience.apk.sha256` 对照下载内容。[Android 官方分发说明](https://developer.android.com/distribute/marketing-tools/alternative-distribution)
2. 打开「住晴体验」，点首页的心形收藏一套房，再从「我的」打开收藏地图。地图上的「月支出」「入住费用」和「自定义」共用同一组房源。选「免礼金」暂时只显示匹配结果，切回费用就能恢复。
3. 在房源详情点「咨询房源」，试用常见问题和「预约看房」。体验版预约只保留时段、方式和联系渠道，不保存填写的联系值。聊天文本会留在本机，请勿输入真实资料。「我的」可清除体验记录。
4. 查看费用不会提交。租房申请还要核对资料并在下一页确认。内测服务器支持多人同时申请和审核，只有一份进入待签约。中介手工标记后需租客确认，成交只计一次。

5. 在详情进入「3D 看房与布置」，查看分户日照、参考图、全屋和室内视角。试摆家具、调整窗帘与灯光后保存。详见[房间指南](room-studio.md)。

首页、房源、消息和个人页使用 React Native。地图和房间由系统 WebView 分别加载包内 Leaflet 和 Three.js。系统 WebView 缺少 WebGL 2 时可继续使用平面布置。内含 41 份东京底图瓦片、118 张样例图、字体和地图署名文件。离线可看东京基础底图、房源标记和费用。高倍率街道细节和防灾图层需网络，会向相应地图服务请求瓦片。无需 Expo Go、Metro 或网页开发服务器。地图数据和字体许可见 [第三方声明](../apps/web/public/licenses.txt)。

## 已有内测包时

1. 手机和编译内测包的 Mac 加入同一可信 Wi-Fi。先确认 Mac 仍在构建时的私有 IPv4 地址上，网络没有隔离终端。电脑合盖休眠或关机后服务不可用。
2. 在已经初始化的桌面项目里，双击 [phone-lab.command](../scripts/dev/phone-lab.command)。也可以在根目录运行 `./scripts/dev/phone-lab.command`。该动作会打开局域网测试入口。若只想本机验证，先启动 API，再运行 `npm run mobile:lab`，默认只绑定回环地址。
3. 手机打开「住晴内测」。若 iOS 提示访问本地网络，允许此应用访问。输入 Mac 终端当次显示的 8 位配对码。进入后从右上角登录。账号共用测试记录，不要填真实联系方式、证件或合同。
4. 租客发送咨询并预约。在「我的」退出登录，切到该房源所属的中介，查看工作台的咨询台账、预约和月度对账。测试身份的登录受本机测试服务限流，同一身份每 60 秒一次、每天最多 10 次。
5. 「我的 → 断开内测连接」删除该设备保存的配对信息。Mac 终端按 Ctrl+C 关闭配对服务。重启会使旧连接失效，配对码可使用 30 分钟。启动前已有的数据库和开发服务不会被脚本关掉。

**连接限制**　启动器只接受项目生成的本机演示数据库。局域网模式只绑定检测到的私有地址的 TCP 4319 端口，API 仍在 127.0.0.1。网关只允许配对过的调用方使用四个样例账号，拒绝直接取码、管理员接口、删除账号和外部会话。网关是本地测试设施，不适用于公网。请勿使用端口转发、公开隧道和生产数据库。

**证书范围**　准备脚本在用户私有目录生成实验用证书和密钥。只有内测包带公开信任证书和地址表，验证服务器身份与名称，不需要往手机或 Mac 的系统信任库中安装证书。若因 DHCP、切换 Wi-Fi 或换 Mac 导致地址变化，需要重新运行 `npm run mobile:prepare-lab` 并重新生成、签名、安装内测版本。原电脑、原地址且根证书未变时，180 天的服务证书可用同一命令续期，重启服务即可。不要把配对码、运行环境、签名文件或私有目录提交到 Git。

## 从源码构建

每个版本请用独立的新工作副本。仓库使用 Node 24 和 npm。原生工程为 Expo 预生成输出，预生成会改动当前副本的原生目录和 npm 配置。先在根目录安装依赖和编译共享模块。

```sh
npm ci
npm run shared
# 二选一，每个副本只设置一个版本
export EXPO_PUBLIC_EDITION=experience
# export EXPO_PUBLIC_EDITION=internal

export EXPO_NO_DOTENV=1 EXPO_PUBLIC_PACKAGED_MAP=1
if [ "$EXPO_PUBLIC_EDITION" = internal ]; then
  npm run mobile:prepare-lab
fi
npm run native:verify
(cd apps/mobile && node ../../node_modules/expo/bin/cli prebuild --no-install --platform all --template ../../node_modules/expo/template.tgz)
```

- **编译变量**　两个变量在预生成、原生编译和成品校验期间要一致。Xcode 的 `.xcode.env` 已由插件写入所选版本。Metro 缓存按编译变量隔离。所有 `EXPO_PUBLIC_` 变量都视为公开信息。
- **资源**　`npm run native:map` 输出 `.local/mobile-assets/`。内测配置用 `.local/mobile-lab/`。私密材料在项目之外。准备内测证书需要支持 `req -addext` 的 OpenSSL，建议 OpenSSL 3 以上。多网卡时用 `IESORA_LAN_IP` 指定当前接口上的私有 IPv4 地址，生成与启动使用同一地址。
- **普通开发**　不设置发行版变量时沿用 [README](../README.md) 的 Expo 调试流程。开发时的 `EXPO_PUBLIC_API_URL` 以 `/api/v1` 结尾，`EXPO_PUBLIC_MAP_URL` 指向本机 Web 服务。`EXPO_PUBLIC_SHARE_URL` 为网页分享站点。两个公开静态体验站都不能充当业务 API。

### Android

使用 JDK 17 和与模板匹配的 Android SDK 36、Build Tools 36.0.0、NDK 27.1.12297006。配置 `ANDROID_HOME` 并遵守 [SDK 许可](https://developer.android.com/studio/terms)。预生成会去除模板为 Release 设置的调试签名。为每个版本持有独立的发布签名，密钥和口令保存在项目外。为防止沿用旧版 JS，重建打包任务再编译。

```sh
(cd apps/mobile/android && ./gradlew --max-workers=2 :app:createBundleReleaseJsAndAssets --rerun :app:assembleRelease)
tools="$ANDROID_HOME/build-tools/36.0.0"
src=apps/mobile/android/app/build/outputs/apk/release/app-release-unsigned.apk
out="release/android/Iesora-3.1.0-$EXPO_PUBLIC_EDITION.apk"
mkdir -p release/android
"$tools/zipalign" -P 16 -f 4 "$src" "$out.aligned"
"$tools/apksigner" sign --ks "$IESORA_KEYSTORE" --ks-key-alias "$IESORA_KEY_ALIAS" --out "$out" "$out.aligned"
npm run native:artifact -- "$out"
(cd release/android && shasum -a 256 "$(basename "$out")" > "$(basename "$out").sha256")
```

用系统提示输入口令。校验会检查实际程序入口、包名、构建号、地图、照片、字体、权限和 APK 签名。设置 `IESORA_SIGNER_SHA256` 可额外核对发布证书指纹。更新应用要保留原应用标识和签名身份，并递增构建号。公开 Release 只附体验版 APK 及校验文件。

### iPhone 和 TestFlight

需要 macOS、Xcode 和 CocoaPods。3.1 从当前源码分别预生成两套工程，旧压缩包对应原版本。以下步骤用于不带开发签名的构建检查。

```sh
(cd apps/mobile/ios && pod install)
xcodebuild -workspace apps/mobile/ios/Iesora.xcworkspace -scheme Iesora \
  -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' \
  -derivedDataPath "$PWD/.local/ios-build" -jobs 2 IPHONEOS_DEPLOYMENT_TARGET=15.1 \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
npm run native:artifact -- .local/ios-build/Build/Products/Release-iphoneos/Iesora.app --unsigned-ios
```

未签名的 `.app.zip` 可核验编译和资源，无法直接安装到 iPhone。后续由有权限的团队操作。

1. 用 Xcode 打开 `apps/mobile/ios/Iesora.xcworkspace`，选择正确的付费开发者团队和可用的 Bundle ID，检查签名、版本和构建号。项目标识尚需团队在 Apple 后台核实。如需修改标识，同步更新 Expo 配置，避免下一次预生成覆盖。
2. 体验版和内测版各用自己的 App 记录和签名。确认隐私说明、测试资料、内容授权和出口合规答复后，选真实设备通用目标，执行 Product → Archive。在 Organizer 验证归档并上传到对应 App Store Connect 记录。
3. 对外邀请只给独立体验版。完成 TestFlight 的处理、外部测试组设置和所需审核后再创建链接。内测版依赖指定 Mac，仅给同一可信网络中的指定测试人员。参见 [Apple 开发者账号](https://developer.apple.com/help/account/basics/about-your-developer-account) 和 [外部测试](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/)。

### 个人设备直装

本机在私有构建副本使用个人团队签名。直装、续签和更新前核对两个版本各自的应用标识、目标手机和签名配置，验证离线文件和内测证书范围。开发签名到期需重新签名安装。个人团队标识、设备信息、签名材料和内测配置不进入源码、安装页或公开 Release。

### 复验

- `npm run check:fast` 在临时数据库跑接口、类型、UI 与地图回归。`npm run native:verify` 在临时目录预生成并测试两端资源与本地体验记录。
- 先按 [交接说明](../HANDOFF.md) 初始化本机开发库。启动桌面 API 后，`npm run mobile:check-lab` 只在回环地址验证 HTTPS、配对限制与房源。附加 `-- --test-profiles` 会使用四个样例身份，写入会话记录，只对独立测试库运行。默认上游端口 4311，可用 `IESORA_API_PORT` 指定本机其他测试端口。
- 模拟器上打开内测包的「使用模拟器连接」。Android 通过 `10.0.2.2` 访问 Mac 的回环地址，iOS 模拟器使用 `127.0.0.1`。实体机需单独验收同网连接、后台恢复、权限提示、分页和软键盘。
