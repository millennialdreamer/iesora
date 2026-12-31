# 住晴 Iesora 交接入口

**一份源码，三种运行方式。** 想改界面先跑公开体验站，想改登录、签约或对账就跑完整系统。对外发链接用[公开体验站](https://millennialdreamer.github.io/iesora-campus/)，要继续开发请克隆[本仓库](https://github.com/millennialdreamer/iesora)。公开源码与线上模拟记录互相独立。

## 拿到工程先做什么

在根目录执行 `git status -sb` 和 `git remote -v`，确认工作分支与改动。标准源站是 `https://github.com/millennialdreamer/iesora.git`，默认分支 `main`。任何人都能克隆或 fork，本地开发不依赖原作者的 GitHub、Sites、聊天记录、机器路径或登录状态。直接推送和更新现有站点仍需对应平台的写权限。自行部署可改用自己的仓库与域名。

| 运行目标                                   | 首次准备                                                                | 启动和入口                                                                                                                                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 公开体验站                                 | `npm ci`、`npm run experience:build`                                    | `npm run experience:preview` → [5177](http://127.0.0.1:5177/)                                                                                                                                   |
| 干净克隆的完整系统                         | `npm ci`、`npm run setup`                                               | `npm run dev` → [Web 5173](http://127.0.0.1:5173/rent) · [API 4310](http://127.0.0.1:4310/api/v1/health)。另一终端 `npm run mobile:web` → [Expo 8082](http://127.0.0.1:8082/)                   |
| 已初始化的桌面副本，或与另一份工程并行运行 | 新副本首次用 `npm ci`、`npm run desk:setup`。已初始化的桌面副本直接启动 | `npm run desk:dev` → [Web 5174](http://127.0.0.1:5174/rent) · [API 4311](http://127.0.0.1:4311/api/v1/health)。另一终端 `npm run desk:mobile` → [Expo 8083](http://127.0.0.1:8083/?tab=rentals) |

### 桌面副本启动命令

在包含本文件的文件夹打开终端。建议使用 Node 24、npm 11、PostgreSQL 16。需要 `initdb`、`pg_ctl` 和 `psql` 在 PATH 中。Homebrew 用户可在每个新终端先运行 `export PATH="$(brew --prefix postgresql@16)/bin:$PATH"`。

```sh
# 终端一，自带数据库启动检查
npm run desk:dev

# 终端二，Expo Web 使用同一套 API 和地图
npm run desk:mobile
```

- 默认实例用 PostgreSQL 55439，桌面组合用 55440，都只在本机监听。可查看 `npm run db:status` 确认当前库和迁移状态。每个目录沿用首次初始化的端口。更新有迁移的版本时桌面版运行 `npm run desk:setup`，默认版运行 `npm run setup`。
- 默认版再次启动用 `npm run db:up` 和 `npm run dev`。停止时分别在终端按 Ctrl+C，再执行 `npm run db:down`。所有数据库操作都在当前副本的项目目录内进行。
- 更换机器时克隆代码、执行 `npm ci` 和初始化即可。开发密钥由 `scripts/database.mjs` 随机生成。真实 `.env`、用户文件、数据库、服务凭据和工具缓存不纳入 Git。三套环境模板在各应用的 `.env.example`，参考 [README 配置](README.md#5-配置与上线边界)。
- 原生调试可用 `npm run mobile`。桌面组合在 iOS 模拟器中使用 `EXPO_PUBLIC_API_URL=http://127.0.0.1:4311/api/v1 EXPO_PUBLIC_MAP_URL=http://127.0.0.1:5174 npm run desk:web -w @iesora/mobile`，再在 Expo 终端按 i。Android 模拟器对应的主机地址改用 `10.0.2.2`。实体设备需要可用的测试网络和独立测试配置，避免把演示取码接口开放到公网。

## 先验收一条业务链

使用不同的浏览器会话隔离角色。首次打开 Web 为广场。示例登录可自动填入本地取码结果，仍需点登录。公开体验站没有此入口。

1. 新邮箱注册租客，按学校选择早稻田。结合月支出 80,000、入住预算 270,000 和步行 20 分钟比较铃风与朝凪。先打开费用页核对，确认没有提交动作。
2. 选择朝凪公寓，发起咨询，预约任一可用时段。用邮箱、微信、LINE 或电话。正式业务记录在本地 PostgreSQL。重复咨询复用同一会话。
3. `agent1@example.test` 在中介工作台打开咨询台账，核对时间和房源，确认预约，再填月租和时间标记成约。此时等租客确认，账上还没有这笔成交。
4. 租客在「我的咨询」核对并二次确认，或在回访里明确选择已签约。另一种路径是在最新合同上完成租客确认。两种路径共享同一笔服务费，在并发或补签时也只记一次。
5. `admin@example.test` 通过 `npm run admin:otp` 在本地取第二步动态口令，选择东京月份生成并发送账单。中介查看明细、确认或提异议。默认计费关闭，账单金额为零，程序不经手租金。

## 到哪里改

| 主题                                     | 首先阅读                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 改动后验证                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 搜索、费用、地图、地图通信               | [共享计算](packages/shared/src/atlasBudget.ts)、[通勤与费用](packages/shared/src/rentalMath.ts)、[价签](packages/shared/src/placePins.ts)、[地图消息](packages/shared/src/atlasFrame.ts)、[设计说明](docs/design.md)                                                                                                                                                                                                                                                                                                                                                                                | `npm test`、`npm run test:ui`                                                             |
| 找房条件、一句话找房、放宽建议、电车时间 | [唯一一份筛选](packages/shared/src/find.ts)、[搜索状态](packages/shared/src/search.ts)、[线网](packages/shared/src/rail.ts)、[条件文字](packages/shared/src/finderText.ts)。接口、网页、手机、体验站都用同一份，别各写一套                                                                                                                                                                                                                                                                                                                                                                          | `npm test`、`npm run test:ui`                                                             |
| 选街区、平面图和家具                     | [选街区](packages/shared/src/areas.ts)、[平面图](packages/shared/src/floor.ts)，界面在 Web 与 Expo 的 `Areas.tsx`、`FloorPlan.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | [rooms.test.ts](apps/web/test/rooms.test.ts)                                              |
| 提醒、共享清单、找室友、可疑房源         | [plans.ts](apps/api/src/plans.ts)、[trust.ts](apps/api/src/trust.ts)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `npm test`                                                                                |
| 首页「城市点亮」                         | 匹配和放宽建议在 [want.ts](apps/web/src/city/want.ts)，换乘分层最短路在 [reach.ts](apps/web/src/city/reach.ts)，画布和手势在 [Stage.ts](apps/web/src/city/Stage.ts)，界面在 [City.tsx](apps/web/src/city/City.tsx) 和 [Panels.tsx](apps/web/src/city/Panels.tsx)，名称、搜索和句子解析在 [words.ts](apps/web/src/city/words.ts)，样式在 [city.css](apps/web/src/looks/city.css)。房源和地形由 [build.mjs](scripts/city/build.mjs) 生成，两个 `.data.ts` 不手改。旧首页在 `/home`，按学校找房在 `/rent`                                                                                              | `apps/web/test/city.test.ts`、`npm run experience:test`，再看 390 与 1440 宽              |
| 四套外观和夜间模式                       | 颜色、字体、圆角只在 [looks.css](apps/web/src/looks/looks.css) 开头的变量表里定，四套各有日夜。其余样式里写死的颜色由 [tones.ts](apps/web/tones.ts) 在打包时换成变量。首屏在 [Fronts.tsx](apps/web/src/looks/Fronts.tsx)，切换和地图配色在 [look.tsx](apps/web/src/looks/look.tsx)。网址加 `?look=a`、`b`、`c`、`d` 直接打开某一套。手机 App 同样四套，颜色在 [palette.ts](packages/shared/src/palette.ts)，要和 looks.css 一起改，测试会核对。上色在 [native.tsx](apps/mobile/src/native.tsx)，首屏和外观面板在 [looks](apps/mobile/src/looks/)。加了新标题文字后重跑 [fonts.py](scripts/fonts.py) | 四套、日夜、390 与 1440 宽都看画面，`npm run experience:test`                             |
| 标题字体                                 | 两种字体裁剪到项目用到的字。加了新文案后跑 [fonts.py](scripts/fonts.py)，否则新字会变细                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 看首页大标题                                                                              |
| 费用说明、信誉分说明                     | [费用解释与拆分](packages/shared/src/costGuide.ts)，Web、Expo、体验站共用。改动规则类文案前先核对官方资料                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `npm test`、`npm run test:ui`                                                             |
| Web 与 Expo                              | [Web 入口](apps/web/src/App.tsx)、[Web 地图](apps/web/src/atlas/)、[Expo 入口](apps/mobile/App.tsx)、[移动组件](apps/mobile/src/)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `npm run typecheck`、`npm run mobile:export`，真机另测                                    |
| 匿名体验                                 | [入口与目录](apps/web/src/experience/)、[静态页面生成](scripts/experience-static.ts)、[底图](scripts/maps/data/README.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `npm run experience:test`、`npm run experience:pages`                                     |
| 鉴权、上传、外部服务                     | [鉴权](apps/api/src/auth.ts)、[适配器](apps/api/src/services.ts)、[存储](apps/api/src/files.ts)、[开发入口](apps/api/dev/)                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `npm run test:step2`，生产包另跑 `npm run verify:build`                                   |
| 成交、回访、举报与月结                   | [咨询](apps/api/src/inquiries.ts)、[合同](apps/api/src/leases.ts)、[记账](apps/api/src/ledger.ts)、[账单](apps/api/src/statements.ts)、[定时任务](apps/api/src/jobs.ts)                                                                                                                                                                                                                                                                                                                                                                                                                             | `npm run test:step3`、`npm run test:step4`、`npm run test:step5`                          |
| 表与接口变更                             | [Prisma](apps/api/prisma/schema.prisma)、[SQL](apps/api/prisma/migrations/)、[种子](apps/api/prisma/seed.ts)、[共享校验](packages/shared/src/validation.ts)、[API 目录](apps/api/src/)、[OpenAPI](docs/openapi.json)                                                                                                                                                                                                                                                                                                                                                                                | 新增迁移、`npm run db:generate`、`npm run db:migrate`、`npm run openapi`、`npm run check` |

## 接通邮件和 LINE 提醒

代码在 [outbound.ts](apps/api/src/outbound.ts)，绑定流程在 [plans.ts](apps/api/src/plans.ts)。没填密钥时界面显示「还没接通」，填齐后重启接口即开启。

| 渠道 | 在 `apps/api/.env` 填                                                                | 另外要做                                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 邮件 | `RESEND_API_KEY`、`MAIL_FROM`（如 `住晴 <hello@你的域名>`）、`WEB_URL`               | 在 [Resend](https://resend.com/) 验证发信域名。登录验证码也会走同一渠道                                                                    |
| LINE | `LINE_CHANNEL_TOKEN`、`LINE_CHANNEL_SECRET`、`LINE_ADD_URL`（加好友链接）、`WEB_URL` | 在 [LINE Developers](https://developers.line.biz/) 建 Messaging API 频道，回调地址填 `https://接口域名/api/v1/webhooks/line`，关掉自动回复 |

租客在「新房提醒」里选 LINE，加好友后把 8 位码发过去即绑定。取消关注会自动改回站内消息。聊天和合同只提示「有新消息」，内容不外发。测试见 [14-outbound](apps/api/test/14-outbound.test.ts)，发送请求在测试中全部拦在本机。

## 容易误改的业务条件

- [初始接口需求](docs/api-spec-v1.md) 记录设计起点。最终手工成约以租客确认规则为准。中介只填报。只有租客自述、没有中介登记或平台合同的情况进入核实队列。版本过期返回 409 并要求重新核对，禁止对更新后的价格自动确认。
- 记账按首次有效租客确认的服务器时间，以东京时区切分。默认七天自动回访。举报核实后影响信誉分，预警本身不扣分。撤销保留原记录并产生冲销。查看费用和提交申请在不同页面。
- 资料生日可选，按 v1 规格校验 13–120 岁。样例资料不提供实名或法定年龄认证。机翻、短信、邮件、推送、图片识别、支付等均有演示实现。民宿、社区和支付等预留入口默认关。实际服务能力和配置见 [README](README.md)。
- 公开体验版使用虚构白名单、独立演示 ID 和浏览器本地记录。站内链接只分享允许的房源或筛选字段。关闭存储的浏览器只能在当前页面内临时使用。任何静态生成物都不应含后端、密钥或运行时用户记录。

## 提交和发布

先在完整开发环境跑 `npm run check`。它会跑类型、OpenAPI、接口、界面、生产构建、三端 Expo 导出、开发入口扫描和两种静态构建。详细场景见 [验收清单](docs/acceptance.md)。三端导出验证生成资源，iOS 与 Android 系统弹窗、权限、书签分享、文件和真机 WebView 要用目标设备复测。

维护现有公网版本请按 [部署说明](docs/deployment.md) 分开处理源码和静态站。仓库没有绑定自动上线。克隆源码即可继续开发，直接发布到原网址需要该托管平台授予写权限。项目授权见 [MIT](LICENSE)，依赖和地图见 [第三方声明](THIRD_PARTY_NOTICES.md)。
