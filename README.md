# 住晴 Iesora 3.1

**[下载 Android 3.1.0 独立体验版](https://github.com/millennialdreamer/iesora/releases/download/v3.1.0/Iesora-3.1.0-experience.apk)** · [校验文件](https://github.com/millennialdreamer/iesora/releases/tag/v3.1.0) · [Android 和 iOS 构建交接](docs/mobile-install.md)

免登录，内置 1,000 套样例。消息、预约、申请只在设备上演示。与 Mac 配对的内测版单独构建。iPhone 可用开发团队签名后在授权设备上体验。暂无 TestFlight 邀请。

**[打开住晴 3.1](https://millennialdreamer.github.io/iesora-campus/) · [直接试地图](https://millennialdreamer.github.io/iesora-campus/explore/) · [备用地图](https://iesora-campus.cris-john.chatgpt.site/explore/) · [手机界面、启动命令和双端验收](docs/v3.md)**

**[直接打开 0547 的 3D 房间](https://millennialdreamer.github.io/iesora-campus/listing/?id=1e503000-0000-4000-8000-000000000547&studio=1) · [图纸、阳台、采光与布置指南](docs/room-studio.md)**

全站用日元。打开房源可看分户平面图、按窗户模拟采光，在室内转动视角、试摆家具或看雨夜灯光。尺寸、层高、插座和窗外环境均为估算。样例共用 20 张室内主参考图。试用自己的图片时，在本机解析并只保存布置参数。

<img src="docs/images/v31/whole.png" width="220" alt="全屋视角" /> <img src="docs/images/v31/compare.png" width="220" alt="卧室同图对照" /> <img src="docs/images/v31/night.png" width="220" alt="雨夜灯光" />

<details><summary>3.0 推荐、地图和咨询界面</summary>

<img src="docs/images/v3/feed.png" width="220" alt="手机推荐首页" /> <img src="docs/images/v3/highlight.png" width="220" alt="App 只看免礼金的房源" /> <img src="docs/images/v3/chat.png" width="220" alt="会话与专属报价样例" />

</details>

给在日留学生的租房 MVP。React SPA 与 Expo 客户端共用 Express、Prisma、PostgreSQL 和 `/api/v1`。租金由租客与中介处理。平台只向合作中介记录介绍费，初始不收费。

开发库有 20 套基础样例、252 套校园扩展和 728 套城市样例，另有 3 家示例中介与 12 条咨询。房源、户型和交易均为虚构，房间与外观照片来自 Unsplash，标为「示例照片」。学校、车站坐标和电车线网含 Wikidata 数据，通学时间为估算。没有抓取或调用任何现有找房 App。

## 在线查看和接手

**[打开找房地图](https://millennialdreamer.github.io/iesora-campus/explore/)** · [海外备用站](https://iesora-campus.cris-john.chatgpt.site/) · [扫码分享](docs/share-qr.png) · [接手先读](AGENTS.md) · [开发交接](HANDOFF.md) · [设计说明](docs/design.md) · [部署与回滚](docs/deployment.md)

3.1 公众体验版免登录，支持中、日、英三语。1,000 套虚构示例支持推荐、筛选、地图、费用、收藏、比较和分享。公开站没有登录、后台接口或服务器收件箱，咨询和预约仅在浏览器中模拟。完整的租客、中介、管理员流程按下方步骤本地运行。

[![3.0 推荐首页与房源价格](docs/images/v3/web.png)](https://millennialdreamer.github.io/iesora-campus/)

<details>
<summary>查看手机浏览器界面和分享二维码</summary>

<img src="docs/images/v3/detail.png" width="300" alt="手机房源详情、价格和预约入口" />
<a href="https://millennialdreamer.github.io/iesora-campus/"><img src="docs/share-qr.png" width="196" alt="扫码访问住晴公开体验站" /></a>

</details>

### 只想改公开体验站

需要 Node 22.14+ 和 npm。可先跑纯静态版，无需数据库、账号或云端密钥。

```sh
git clone https://github.com/millennialdreamer/iesora.git
cd iesora
npm ci
npm run experience:test
npm run experience:preview
```

打开 [本机体验站](http://127.0.0.1:5177/)。网址后加 `?look=a`、`b`、`c`、`d` 看四套外观。修改后重新运行 `npm run experience:build`。完整产品的本地环境见下文。两种端口组合的选择见[桌面副本指南](HANDOFF.md)。

项目原创部分使用 [MIT](LICENSE)。地图、第三方图标和软件依赖见[第三方声明](THIRD_PARTY_NOTICES.md)。根清单中的 `private: true` 用于防止 npm 误发布。已发布版本的源文件和测试可从公开仓库获取。

## 先试地图找房

完成启动步骤后先打开 [推荐首页](http://127.0.0.1:5173/) 或 [Expo Web](http://localhost:8082/)。在「地图」搜索学校、车站或地区，切换预算分组，点地图价签或从收藏清单定位。

1. 首页或地图打开「筛选」。在「位置与通勤」选新宿、30 分钟、直达，再加池袋 30 分钟，点「沿线」选山手线。两地通勤上限要同时满足。
2. 在地图左上角点「自定义」，选「免礼金」并确认「只看符合的房源」。地图和列表一起缩小范围。再点当前条件可换成面积、朝向或其他单个条件。
3. 点「月支出」或「入住费用」恢复刚才那批房源。平时的搜索条件和收藏保持原样。更多示例见[手机操作和截图](docs/v3.md)。

### 校园找房

下面五步对应保留的[校园找房](http://127.0.0.1:5173/rent)，手机 App 在「我的 → 校园找房」进入。

1. **比较两笔预算**　直接进入地图会在种子库中选中早稻田大学，月支出不超过 ¥80,000、入住费用不超过 ¥270,000、到校步行约 20 分钟内。月支出含管理费，入住总额含首月。点击「月支出」「入住费用」能切换价签。清空筛选后恢复全部房源。
2. **查看差额**　初始样例中，铃风公寓月支出 ¥75,000，入住 ¥257,375。点朝凪公寓的 ¥80,000 价签，入住 ¥270,300，超过上限 ¥300。点「入住预算加 300 日元」即可纳入。未确认的费用单列，不能当作零元。已有本地数据可能使房源和数字变化。
3. **按范围搜索**　可拖动、缩放或展开地图。移动视野后点「搜索此区域」才应用可见范围。清除区域保留学校和预算。点校园步行圈显示 10 / 20 分钟估算范围。重叠价签可点开选房。Web 桌面悬停卡片高亮对应价格。手机上拉单卡的把手或点列表展开结果，选房后可定位回地图。
4. **对比、费用和咨询**　加入最多三套房，查看月支出、初期费用、步行时间和差额。Web 可复制链接或复制纯文字，Expo 使用系统分享或浏览器剪贴板。回环链接只在运行服务的设备上可用，分享给家人可选纯文字。点击图片或房名进入详情，「周边地图」直达校区与车站，「查看费用」只读。「填写入住申请」打开表单，最后另行确认提交。
5. **核对通学**　到校步行估算与房源到车站的步行时间分别显示。通学线连接示例坐标，模型按直线距离乘 1.3，再按每分钟 80 米折算。实际道路、红绿灯、铁路和校门会改变所需时间，不能把估算用作导航。

### 其他找房功能

- **整句搜索**　首页和地图的搜索框可输入「到新宿 30 分钟直达，8 万以内，步行 5 分，免礼金」。支持中文、日文和英文常用表达。识别出的条件可在筛选中调整。
- **旧链接**　`/city` 及带旧条件的书签会进入统一地图。原来的通勤、换乘、景观、周边、安静程度等条件都收进了筛选。旧 3D 房型链接仍可单独打开。
- **不知道住哪**　在广场或校园搜索框里点「帮我选一带」，按学校、预算、通学时间和最看重的事推荐三个不同的区。
- **地图图层**　画圈、通学时间上色、生活配套、水灾、收藏。数据出处见[第三方声明](THIRD_PARTY_NOTICES.md)。
- **决定之前**　一套一套挑、对比不同之处、住满一年总价、首月按天算、能砍的费用和日文说法、看房笔记、和家人共享的清单。
- **房间怎么摆**　按户型和面积画出参考平面，家具按实际尺寸拖放，放不下会提示。示例房源带「摆上家具」的 AI 图，可切回原图。
- **提醒**　保存条件可选马上、每天、每周。收藏的房降价、被申请或下架会通知。站内消息直接可用，邮件和 LINE 填好密钥后自动开启，见[交接说明](HANDOFF.md#接通邮件和-line-提醒)。

### 地图的运行方式

- Web 在 `apps/web/src/atlas/` 中使用 Leaflet。Expo 的 `NativeAtlas` 用原生控件绘制筛选、卡片和列表，`AtlasBridge` 在 iOS / Android 通过 WebView，在 Expo Web 通过 iframe 载入同一 `/map/atlas` 页面。该内部页面需要父端发送结果，仅访问其网址不会显示房源。
- 两端都向 `/api/v1` 获取房源。月支出和位置条件由 API 筛选，`packages/shared/src/atlasBudget.ts` 按到校时间、可见范围和入住费分组。`placePins.ts` 排列和合并价签，`atlasFrame.ts` 限制地图消息字段。地图只接收公开坐标、名称、标识、价格与时间等展示数据。登录凭证、聊天和联系方式不传进地图。
- 保持 5173、4310 和 8082 三个端口可用。Expo 真机要能访问前两个服务。地图页失联时可重试或切到列表。仅街道底图失联时显示网格和房源位置，仍能选房和切换预算。使用公开瓦片服务时请保留署名并遵守 [OpenStreetMap 瓦片使用说明](https://operations.osmfoundation.org/policies/tiles/)。未做离线瓦片批量下载。
- Web 搜索参数含 `schoolId`、`stationId`、`rentMax`、`initialMax`、`campusMax`、`price`、`view`、`pick` 和 `box`。该区域字符串依次为南、西、北、东四个坐标。可见价格、学校或站点、对比链接和筛选状态来自当前数据库。手动输入不存在的 ID 不会创建新房源。

## 1. 运行

在含 `package-lock.json` 的项目根目录运行命令。需要 Node.js 22.14+、npm 和 PostgreSQL 命令行工具。建议用 `.nvmrc` 中的 Node 24，本地已用 Node 24、npm 11、PostgreSQL 16 验证。使用普通用户运行 `initdb`。以下命令适用于 macOS 和 Linux。

```sh
node -v
npm -v
command -v initdb pg_ctl psql
npm ci
npm run setup
npm run dev
```

使用 Homebrew 的 PostgreSQL 16 且工具不在 PATH 时，先执行 `export PATH="$(brew --prefix postgresql@16)/bin:$PATH"`。

| 本地入口                                                  | 用途                                           |
| --------------------------------------------------------- | ---------------------------------------------- |
| [Web](http://127.0.0.1:5173/)                             | 推荐、地图、消息和我的                   |
| [API 健康检查](http://127.0.0.1:4310/api/v1/health)       | 验证 PostgreSQL 可用                           |
| [在线 OpenAPI](http://127.0.0.1:4310/api/v1/openapi.json) | 接口、请求、返回、权限、错误码、文件和聊天协议 |
| [Expo 开发预览](http://127.0.0.1:8082/)                   | 需在另一终端运行下面的 Expo 命令               |

```sh
# 另一终端，项目根目录
npm run mobile
# 也可以单独用 npm run mobile:web 启动 Web 预览，两个命令使用同一端口
```

**手机安装包**　原生预生成、签名与真机检查见[手机安装包](docs/mobile-install.md)。发布配置包含内置地图和样例照片。

Expo 开发终端可按 `i` 或 `a` 启动已安装的模拟器。iOS 模拟器使用 `127.0.0.1`，Android 模拟器默认用 `10.0.2.2`。普通 Expo 调试的 WebView 通过 Web 服务载入 Leaflet 页面。原生安装包已内置这张地图。Expo Web 可直接在浏览器查看。默认后端只监听回环地址。Android 真机 USB 调试可通过 `adb reverse tcp:4310 tcp:4310` 和 `adb reverse tcp:5173 tcp:5173`，再把 `apps/mobile/.env.example` 复制成同目录的 `.env`，使用其中的回环地址。调试 Metro 时同样转发 8082 端口。不要把带开发取码功能的 API 公开到局域网或互联网。

3.1 沿用 3.0 迁移，不需要重置数据库。旧样例按原编号支持直达。现有桌面副本启动数据库后用 `npm run shared && npm run db:generate && npm run db:migrate && npm run db:catalog && npm run db:status`。两次 SQL 变更说明见 [3.0 迁移](docs/v3.md#实现与迁移)。开发种子只补缺，不会重写已存在的房源。

`npm run setup` 创建隔离的 `.local/pgdata`、随机密码和 `apps/api/.env`，编译共享包、生成 Prisma Client、部署 SQL 迁移并写入样例。默认数据库只监听 `127.0.0.1:55439`。重复执行不会重灌样例。已有旧版自动管理数据库会改用单独的 `iesora_v1` schema，原 `public` 中的数据保留，不自动搬迁历史记录。

- **停机**　在 Web 与 Expo 各自的终端按 Ctrl+C，再执行 `npm run db:down`。数据库文件会保留。
- **再次启动**　运行 `npm run db:up` 和 `npm run dev`。源码升级后可重新运行 `npm run setup`。
- **数据库端口冲突**　首次可用 `IESORA_PG_PORT=55440 npm run setup`。以后对这个目录执行 `db:up` 或 `setup` 都要传相同端口。
- **已有 PostgreSQL**　使用独立空库或空 schema。复制 `apps/api/.env.example` 为 `apps/api/.env`，替换连接串和不少于 32 个字符的随机 JWT 密钥。开发环境直接执行 `npm run prepare:db`，无需 `db:up`。脚本会保留手工配置的环境文件。
- **仅部署数据库结构**　依次执行 `npm run shared`、`npm run db:generate`、`npm run db:migrate`、`npm run db:status`。默认计费和功能开关由迁移写入，无需导入示例账号。

## 2. 目录与分步验收

```text
iesora/
├── apps/
│   ├── api/
│   │   ├── prisma/           schema.prisma、migrations/、seed.ts、rooms.ts
│   │   ├── src/              REST、WebSocket、账单、计划任务及适配器
│   │   ├── dev/              开发专用取码、TOTP、OpenAPI 导出
│   │   └── test/             独立 PostgreSQL schema 的接口和流程测试
│   ├── web/                  React + TypeScript + Vite，页面与联调测试
│   └── mobile/               React Native + Expo，租客端和角色工作台
├── packages/shared/src/      客户端、Zod、三语词典、金额与通勤、价签布局、地图协议和原创 SVG
├── scripts/                  本地数据库、联合启动、生产包扫描
├── docs/                     原始规格、OpenAPI、设计、部署与验收说明
└── output/                   运行 csv:sample 后生成本地 CSV 样例
```

| 阶段   | 在 setup 后执行                 | 检查范围                                              |
| ------ | ------------------------------- | ----------------------------------------------------- |
| 1      | `npm run test:step1`            | 迁移、种子、约束、枚举、费用与校验                    |
| 2      | `npm run test:step2`            | 注册登录、刷新、双因素、学校、房源、文件              |
| 3      | `npm run test:step3`            | 咨询复用、消息、预约、回访                            |
| 4      | `npm run test:step4`            | 权限、审核、申诉、预警、租客确认、信誉、账单与冲销    |
| 5      | `npm run test:step5`            | 并发选定、合同版本、评价、导入与翻译                    |
| 全流程 | `npm test` 和 `npm run test:ui` | 以上接口、签约到对账、真实 React 和 Expo Web 组件联调 |

`npm run check` 顺序执行类型检查、OpenAPI 一致性、全部接口与界面测试、API 与 Web 构建、Expo iOS/Android/Web 导出、生产文件扫描与两种静态站构建。测试要求本地回环数据库、开发模式和建 schema 权限。每组使用独立的随机 schema 与临时文件目录，退出时仅清理该组数据。测试不会重置正在浏览的演示数据。

- [Prisma 模型](apps/api/prisma/schema.prisma) 与 [SQL 迁移](apps/api/prisma/migrations/202612300002_v1/migration.sql) 包含部分唯一索引、复合外键和金额约束。
- [OpenAPI 3.0.3](docs/openapi.json) 可导入支持该格式的客户端。执行 `npm run openapi` 重新生成，`npm run openapi:check` 检查是否与实际路由一致。
- [验收说明](docs/acceptance.md) 列出各项的测试位置和复现方式。`npm run build` 输出 `apps/api/dist` 和 `apps/web/dist`。`npm run mobile:export` 输出到 `apps/mobile/dist`，其中包含 Hermes 字节码和 Expo Web 文件，不是签名安装包。
- 执行 `npm run mobile:preview` 可在 [8081](http://127.0.0.1:8081) 查看 Expo 生产导出。生产包不含开发登录入口。需要试用示例账号时使用开发预览。

## 3. 用三个身份走一遍

本地开发服务用一次性随机码模拟收信，不向外发邮件或短信。登录页可点角色按钮，也可填任意新的测试邮箱或手机号。验证码只在开发构建自动填入，仍需点登录。**同一目标 60 秒一次，东京时间每天最多 10 次**，有效期 5 分钟，连续错 5 次作废。建议不同角色使用隔离的浏览器上下文，避免共享刷新 Cookie。

| 角色   | 本地邮箱                                                            | 入口                                                                                       |
| ------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 租客   | `student@example.test` 或新邮箱                                     | [推荐首页](http://127.0.0.1:5173/) · [我的咨询](http://127.0.0.1:5173/me/inquiries)            |
| 中介   | `agent1@example.test`、`agent2@example.test`、`agent3@example.test` | [中介工作台](http://127.0.0.1:5173/partner)                                                |
| 管理员 | `admin@example.test`                                                | [管理后台](http://127.0.0.1:5173/admin)，第二步动态口令由本机终端 `npm run admin:otp` 获取 |

1. **找房**　新邮箱登录后填写昵称和语言。国籍不预选，生日可空，填写后按东京日期校验 13–120 岁。在租房列表分别搜「高田馬場」「高田马场」「たかだのばば」。筛选条件保存在地址栏，预算按月租加管理费判断。
2. **咨询和预约**　示例「朝凪公寓」属于中介 1。先看费用明细，首租、管理费、押金等合计 ¥270,300。费用页无提交按钮。回到详情发送咨询，可选填联系方式。预约选择明天起 14 天内的 1–3 个时段，支持电话、邮箱、微信或 LINE。同一套房重复咨询会回到原会话。
3. **中介跟进**　用中介 1 打开咨询台账，查看消息，进入看房预约确认一个时段或另提时间。租客可在「我的」查看结果。租客主动填写前不会向中介提供账号邮箱或电话。
4. **确认成交**　已有线下合同的中介可在「咨询台账」点「标记成约」，填写签约时间和月租。此时显示「待租客确认」，不记成交、不加分、不生成服务费。租客在「我的咨询」核对房源、中介、金额和时间后点「确认已成交」，再点「我已签约，确认成交」。也可在「填写回访」选择「已签约」并确认。尚未签约或信息有误时选「还在看」或「未成交」，中介可核对后重新发起。
5. **平台内签约**　在详情进入独立的入住申请页，确认后提交。无已确认预约时选择海外或其他跳过原因。允许多名租客申请。中介受理后进入审核，必要时退回补件。中介只能选一份进入待签约，其余申请显示本轮结果。中介核对合同、附上文件并确认。租客查看最新版本并确认后，在一个事务里完成申请、标记房源已租、咨询成约、记录唯一服务费。修改已确认的草稿会增加版本，旧版签约请求返回 409。
6. **对账**　管理员选择东京月份生成并发送账单。中介在「月度对账」查看咨询、成约、冲销明细，确认或提异议。计费默认关闭，金额显示 0，账单止于确认。打开计费也只生成记录，不会扣款。
7. **风控**　租客在「我的咨询」填写回访或举报。租客自报成交而中介未标记、被引导私下交易、标为已租却没有对应成约都会进入预警队列。预警不自动扣分。管理员核实举报、审核虚假咨询申诉，并可撤销成约，原服务费保留，另记冲销明细。

### 手工成约和合同如何合并

- 中介发起 `POST /partner/inquiries/{id}/mark-signed` 后，`markedSignedAt`、`markedRent` 保存填报值，`awaitingTenant=true`。原咨询的 `status` 保持不变。重复提交相同内容只通知一次，等待确认时更改金额或日期会返回 409。
- 租客在「我的咨询」或回访中提交 `POST /me/inquiries/{id}/outcome`。中介尚未登记时，自报已签约只产生核实预警。后续中介补登记仍须租客再次确认。未确认的交易不会自动计入。Web 和 Expo 都将打开页面时看到的 `updatedAt` 原值放入请求头 `X-Inquiry-Version`，旧页面收到 409 时自动刷新记录，请重新核对。
- 以首次租客确认的服务端时间为 `signedAt`，按东京月份入账。中介填报的日期不改变账期。平台合同由租客确认时也会完成成交。两条路径共用同一笔服务费，重复点击、并发确认、补签合同都不会重复计数或加分。

## 4. 录入、运营和接口

- **录入**　在 `/partner/properties/import` 贴文字或上传图纸，检查识别结果、缺失项和重复提示，再保存草稿。文字可试用「物件名：海风馆 月租 7.6万 管理費 4000 1K 23.6㎡ 早稲田 徒歩5分」。解析服务为桩，文字会退回规则识别，AI 填单对图片返回演示值。房源详情另有站内图纸和照片分析，用于估算房间布置。没有人工审核不会发布。改已发布的标题、租金、管理费、面积、户型、车站或照片会回到审核队列。
- **中介房源表**　把[日文房源表](docs/partner/iesora-listing-sheet.xlsx)发给中介填写，存成 CSV 后在后台导入。填站名即可，不用编号；Excel 默认的日文编码也能读。「外国籍可」不是「可」的行不收。
- **CSV**　在数据库启动后执行 `npm run csv:sample`，终端会输出一个含真实本地车站 UUID 的示例文件路径。文件为 UTF-8，最多 200 条、2 MB，`tags` 用竖线连接，`line` 是路线名称。也可将 `stations`、`photos`、`costItems` 作为转义后的 JSON 列传入。成功行单独保存为草稿，失败行返回行号和错误。
- **文件**　先请求 `POST /files/presign`，按返回 URL 用匹配的 Content-Type 直传原始字节，再请求 `POST /files/{fileKey}/complete`。图片不超过 8 MB，PDF 不超过 10 MB。400/1200 像素 WebP 由服务端生成，不带原图 EXIF。合同、证据、执照与聊天附件需要权限，`GET /files/{fileKey}/url` 生成 5 分钟临时链接。
- **鉴权**　业务请求使用 `Authorization: Bearer <accessToken>`。15 分钟后通过 `POST /auth/refresh` 轮换 30 天 HttpOnly Cookie。Web 使用同源代理，跨源请求需要携带凭证。生产须启用 HTTPS，同站部署前后端。新用户只能自动注册为租客。中介提交营业执照并审核通过后才能访问工作台。管理员必须验证动态口令。
- **接口约定**　JSON 字段使用 camelCase，数据库使用 snake_case。分页用 `cursor`、`limit`，默认 20，最多 50。数组查询可用 `tags=studentOk,noKeyMoney`。咨询、看房和申请支持 `Idempotency-Key`。同用户同键换参数返回 409。聊天连接 `/api/v1/ws` 的第一帧发送 `{"accessToken":"…"}`，收到消息事件后取增量消息，断线每 5 秒轮询。
- **时间和费用**　存储 UTC，日期和账期按 Asia/Tokyo。通勤估算取直线距离的 1.3 倍，每分钟 80 米。首期费用以明细为准，按月数填写的项目四舍五入到日元。缺失项显示「向中介确认」，不冒充免费。费率单位为基点，例如 3000 表示 30%。记录服务费时保存租金、费率和金额，按咨询唯一，月底只汇总。已确认的账单不覆盖，必要时将冲销记入下个可调整月份。
- **定时任务**　API 启动时执行一次，再每整点运行。`npm run followups` 可立即检查到期回访、14 天未确认可租的房源、上月账单和待公开评价。回访默认第 7 天送达站内信，选「还在看」延后 7 天，最多发 3 次。上月账单按东京时间跨月后首次扫描生成。中介信誉从 60 分开始，成约 +2、五星评价 +1、24 小时回复率高于 90% 加 5、举报查实 −15、跳单查实 −30，限制在 0–100。
- **多语**　共享词典位于 `packages/shared/src/strings.ts` 和 `labels.ts`。地图相关短文案见 `apps/web/src/atlas/copy.ts`、`apps/mobile/src/NativeAtlasTexts.tsx` 及地图组件。`GET /i18n/{locale}` 支持 ETag 和英文回退。增加语言时同步扩展 `languages`、`locale` 校验、词典和指南翻译。房源文本另走 `POST /translations`，缓存按来源、字段、目标语言与原文摘要区分。

## 5. 配置与上线边界

| 变量                                         | 位置与默认行为                                                                                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`、`JWT_SECRET`                 | `apps/api/.env`。本地自动生成，不放进源码包                                                                                                                                                           |
| `DEMO_AUTH`                                  | 自动初始化的本地环境为 true。取码和本地 Google 身份仅由 `apps/api/dev` 注入，且仅允许回环地址                                                                                                         |
| `HOST`、`PORT`                               | API 默认 `127.0.0.1`、`4310`                                                                                                                                                                          |
| `ALLOWED_ORIGINS`                            | 浏览器来源白名单，逗号分隔。开发默认允许 localhost 和 127.0.0.1 的 5173、8081、8082                                                                                                                   |
| `PUBLIC_API_URL`                             | 生成上传和临时下载地址的 API 根地址。生产必填，如 `https://housing.example.org/api/v1`                                                                                                                |
| `GOOGLE_CLIENT_ID`、`VITE_GOOGLE_CLIENT_ID`  | 可选的服务端校验受众与 Web Google 登录配置。默认不连接真实 Google                                                                                                                                     |
| `STORAGE_DRIVER`、`UPLOAD_DIR`               | `local`，相对 API 工作目录的 `./uploads`。选择 `s3` 前要注册对象存储实现                                                                                                                              |
| `WEB_PORT`、`API_ORIGIN`、`SITE_ORIGIN`      | Web 开发服务端口、Vite 代理目标、生成分享地址的站点来源。默认 5173、`http://127.0.0.1:4310`、当前请求来源                                                                                             |
| `VITE_API_URL`                               | Web API 基址，默认 `/api/v1`                                                                                                                                                                          |
| `EXPO_PUBLIC_API_URL`、`EXPO_PUBLIC_MAP_URL`、`EXPO_PUBLIC_SHARE_URL` | 可选的分享站点需与完整服务使用同一批房源，默认沿用地图根地址。Expo 使用的 API 和地图页面地址。参考 `apps/mobile/.env.example`。地图值填写 Web 站点根地址，勿加 `/map/atlas`。真机使用设备能访问的地址，正式发布需 HTTPS，并允许地图嵌入和所需来源，勿将开发后端公开 |
| `VITE_OSM_TILE_URL`                          | Web 可选的 Leaflet XYZ 瓦片模板，默认 `https://tile.openstreetmap.org/{z}/{x}/{y}.png`。替换时同步核对提供方的许可及署名。Web 与 Expo 地图共用这个设置                                                |
| `IESORA_PG_PORT`                             | 脚本管理的 PostgreSQL 端口，默认 55439                                                                                                                                                                |

`apps/api/src/services.ts` 定义验证码、Google 身份校验、翻译、消息推送、AI 和支付适配器。短信、邮件、翻译、设备推送、AI 和支付没有接通真实收费服务。开发验证码由测试适配器提供，正式环境未配置投递时返回 503。Google 可选真实服务端校验，Expo 当前提供开发桩。站内信保存在数据库，推送开关独立。对象存储替换点为 `apps/api/src/files.ts` 中的 `ObjectStorage` 和 `useStorage`。

社区、二手、互助、活动、群组、民宿、支付、返现只预留数据或开关。默认隐藏，相关入口返回 404。开启开关不会接通真实预订或支付。地图仅使用 Leaflet 与 OpenStreetMap，加载在线瓦片需要网络。

正式 API 入口为 `NODE_ENV=production npm run start -w @iesora/api`。只使用独立数据库、正式密钥和单独配置的管理员两步验证，不导入样例。Web 需将 `/api/v1` 和 WebSocket 转发给 API，并为 SPA 配置 history 回退。Vite 开发和预览中间件会生成详情页分享标签及 P2 的 404 状态。自行部署静态站时也需在网关保留这两项行为。
