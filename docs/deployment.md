# 部署、验证与回滚

本仓库可以全部在本机运行。公开分享只需要一组静态文件，不依赖本地主机、数据库或登录服务。

## 构建矩阵

| 目标 | 命令 | 目录与要求 |
| --- | --- | --- |
| 根路径静态站 | `npm run experience:build` | `.local/experience-build/` 内全部文件，部署在站点根路径。对应[备用站](https://iesora-campus.cris-john.chatgpt.site/) |
| GitHub Pages 项目页 | `npm run experience:pages` | `.local/pages-preview/iesora-campus/` 内全部文件。对应[公开站](https://millennialdreamer.github.io/iesora-campus/) |
| 完整 Web + 后端 | `npm run setup` 后 `npm run build` | `apps/web/dist/` 与 `apps/api/dist/`。需要独立 PostgreSQL、已生成 Prisma Client、共享包和 API 运行依赖 |
| Expo | `npm run mobile:export` | `apps/mobile/dist/` 包含 Web 静态文件和原生客户端资源。安装包还需平台签名和设备测试 |

## 公开体验版

```sh
npm ci
npm run experience:test
npm run experience:pages
# 从项目根目录预览和正式 Pages 同样的子路径
python3 -m http.server 5178 --bind 127.0.0.1 --directory .local/pages-preview
```

打开 [项目子路径](http://127.0.0.1:5178/iesora-campus/)。根路径版可以另开终端执行 `npm run experience:preview` 并访问 [5177](http://127.0.0.1:5177/)。预览只供开发检查。两个构建可分别发布，不需要给静态服务器设置数据库 URL。

- [静态构建器](../scripts/experience-static.ts) 为房源详情、费用、学校、对比等生成 615 个可直接刷新和分享的 HTML 入口，并核对本地底图、授权声明、文件白名单与安全策略。公开构建不读取 `.env`，没有登录入口、账户 API 和后台。浏览器用本地存储保存收藏与模拟记录。
- 3.0 的 `/explore/` 使用 OpenStreetMap 数据与 OpenFreeMap 瓦片。静态构建须保留 `/city/` 兼容入口。用旧书签打开后，地址应转向同一站点的 `/explore`。在线细节受访问网络影响。校园地图还提供本地示意底图。使用者打开站点会向托管方请求静态文件，在线地图也可能请求相应图块。模拟咨询和预约不提交服务器。
- 克隆项目到自己的 GitHub Pages 时，若仓库名变化，修改 `package.json` 中 `experience:pages` 的 `--base` 和 `--outDir`、静态构建器的输出路径与断言，同步更换文档入口及二维码。根域名站点直接用根路径构建。
- [GitHub Pages 使用范围](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) 适用于该静态演示。真实业务与交易使用独立的安全服务环境。

## 更新当前两个站点

源码提交不会自动更新演示站。保持两个仓库独立。公开站用一条命令更新：先 `npm run publish:site` 看会变什么，同意后 `npm run publish:site -- --push`。脚本是 [publish.sh](../scripts/dev/publish.sh)，静态库克隆在 `.local/iesora-campus/`。下面是手动步骤，供拥有对应站点写权限的维护者执行。先核对目标分支、来源、变更和许可。

1. 在源码目录执行 `npm run experience:test` 和 `npm run experience:pages`，确认测试和构建白名单通过。
2. 将 [iesora-campus](https://github.com/millennialdreamer/iesora-campus) 克隆到源码仓库之外的空目录。只同步 `.local/pages-preview/iesora-campus/` 里的静态文件到分支 `main` 根目录。保留该目录的 `.git`，逐项核对旧哈希资源和失效路径。不要复制源码根目录、生产 API 包或任何环境文件。
3. 在静态库查看 `git status --short`、`git diff --cached --stat` 和 `git ls-files`。以静态构建器的文件白名单为准，保留字体、图片、地图和第三方许可声明。确认无误后按正常流程提交并推送，Pages 来源为 `main` 的 `/`。等待构建完成，再用无登录窗口验证首页、费用直链、比较页和底图。
4. 备用站使用根路径构建。在对应静态托管项目里将 `.local/experience-build/` 的内容作为发布目录，保留站点原配置与访问范围。使用自己的域名时，也可以将同一目录部署在其他支持目录索引的 HTTPS 静态主机上。
5. 回滚时用源站上一个已验证版本的构建物，或在静态仓库用 `git revert` 撤销指定发布提交后正常推送。保留已有历史，重新核对静态资源与入口。两个站的本机记录按域名隔离，不在站点间同步。

## 完整业务系统

开发站访问与真实运营分开。公开源码给出全部替换接口和示例配置。准备正式环境时，先完成以下工作。

1. 使用独立数据库、正式 JWT 密钥和独立管理员两步验证。运行 `npm run shared`、`npm run db:generate`、`npm run db:migrate`，再 `npm run db:status`。正式数据库跳过开发种子与自动本地初始化。升级数据库前先测试迁移与恢复。
2. 按 [环境变量表](../README.md#5-配置与上线边界) 配置 HTTPS、同源 REST、WebSocket、上传访问和允许来源。设置 `DEMO_AUTH=false`。切换 [外部服务适配器](../apps/api/src/services.ts) 与 [对象存储](../apps/api/src/files.ts)。验证码投递、Google 配置和管理员登录需要在目标环境实际验收，演示验证码不可用于公网。
3. API 启动命令是 `NODE_ENV=production npm run start -w @iesora/api`。Web 网关提供 SPA 路由回退、房源分享头、预留功能 404 和 `/api/v1/ws` 转发。客户端地图页为 `/map/atlas`。配置 `EXPO_PUBLIC_API_URL` 和 `EXPO_PUBLIC_MAP_URL` 时使用设备可访问的 HTTPS 地址。
4. 使用隔离的演示库执行 `npm run check`。上线前另测原生设备、端到端邮件和短信投递、文件授权、推送、运营审核、账单与并发签约。支付、民宿与收费默认关闭。平台不代收租金。若需回退业务版本，要先核对新旧程序和数据库结构的兼容性。
