# 住晴 Iesora：接手先读这一页

给在日中国留学生的租房平台。平台不经手租金。这个项目由 Codex 建成，之后由 Claude Code 做了几轮。2027-01-01 负责人要求交接，由 Codex 接着做，项目内的文件都可以读和改。

## 现在到哪里了

- 2027-01-02 统一地图。Web 和 Expo 的整句搜索与目的地列表使用同一套匹配，输入车站后缀可明确选择对应站点。发布前重跑 144 项测试。入口和复现步骤见[地图验收](docs/acceptance.md)。

- 3.0 初次发布（2027-01-01），功能源码 `b19eb55`，GitHub Pages `640725e`，[海外备用站](https://iesora-campus.cris-john.chatgpt.site/) 为 Sites 第 3 版。接手看 [3.0 界面与运行](docs/v3.md) 和 [验收记录](docs/acceptance.md)。源码与 GitHub Pages 分仓发布。
- [3.0 公开体验站](https://millennialdreamer.github.io/iesora-campus/) 免登录。首页为好房推荐，地图是第二个入口。首页和地图共用六组筛选，`/city` 旧书签转到 `/explore`。点「自定义」临时只看一个条件，再点月支出或入住费用恢复。公开站只有虚构样例和访客本地记录。
- 负责人要什么、否定过什么、还剩什么，都在 [docs/direction.md](docs/direction.md)。**改界面之前一定先读。**
- 代码在哪里、业务规则有哪些，在 [HANDOFF.md](HANDOFF.md)。首页的规则在 [docs/design.md](docs/design.md)。

## 开工

```sh
git status -sb && git fetch && git log --oneline -3
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5174   # 200 就是已经开着，直接用，改代码会自动刷新
npm run desk:dev                                              # 没开才跑：网页 5174，接口 4311
```

这台电脑已经初始化好，不用再 `npm ci` 或 `desk:setup`。新电脑照 [HANDOFF.md](HANDOFF.md) 的表格做。

## 每次改完

| 做什么 | 命令 | 说明 |
| --- | --- | --- |
| 查类型 | `npm run typecheck -w @iesora/web` | 几秒 |
| 跑全部测试 | `npm run check:fast` | 一般一分钟内。在临时副本和独立数据库里跑，不碰正在用的网站。记录在 `.local/check-logs/` |
| 看实际画面 | `npm run look -- jobs.json` | 后台截图，不弹窗口，存到 `.local/shots/`。写法在 [look.mjs](scripts/dev/look.mjs) 开头 |
| 整理格式 | `npx prettier --write <文件>` | 没有分号，单引号 |
| 补标题字体 | `python3 scripts/fonts.py` | 加了新文案就要跑，否则新字会变细。原始字体已放在 `.local/font-sources/` |
| 试打包公开站 | `npm run publish:site` | 只列出会变什么，不会上线 |

截图例子，电脑和手机各一张，条件是到新宿 30 分钟直达、步行 5 分、8 万以内：

```sh
npm run look -- '[
  ["pc",1440,900,"b","-","zh",{"dests":[{"name":"新宿","lat":35.6908,"lng":139.7003,"max":30,"changes":0}],"walk":5,"budget":80000},"wait=1500","shot","click=.xp-custom","wait=1000","shot"],
  ["phone",390,844,"b","-","zh",{"dests":[{"name":"新宿","lat":35.6908,"lng":139.7003,"max":30,"changes":0}],"walk":5,"budget":80000},"wait=1500","shot"]
]'
```

旧条件对象会经过兼容入口导入统一地图。直接看当前地图可把条件对象换成 `"/explore/"`。现版页面结构及测试入口见 [3.0 验收](docs/v3.md)。

界面改动要电脑、手机两种宽度都看过，并抽查夜间、日文或英文、其余三套外观（`a`、`c`、`d`）。

## 上线

提交、推送和上线前，每次都先问负责人。同意后：

```sh
git add -A && git commit && git push origin main
npm run publish:site -- --push     # 打包、推送公开站、等 GitHub 更新完
```

之后用 `BASE=https://millennialdreamer.github.io/iesora-campus npm run look -- jobs.json` 看一遍线上。推送用本机 `gh` 已登录的 `millennialdreamer` 账号。不要强制推送。

## 规矩

- 对负责人只说中文大白话：改了什么、看到什么、要他定什么。
- 房源全部用虚拟数据，不抓 SUUMO、HOME'S、at home。真实中介和真实房源先不做。
- 花钱、对外发消息、开新账号、填新密钥，先问。
- 改了 `packages/shared` 要跑 `npm run shared`。本地接口如果因此停了，重开 `npm run desk:dev`。
- 文案三种语言一起写：`pick(lang)(中文, 日文, 英文)`。
- `.local/` 不进 Git，里面有本机数据库，不要清空。早先每一轮的记录在 `.local/research-1231/进度.md`。
- 做完一轮，把结果写进 [docs/direction.md](docs/direction.md) 和本页「现在到哪里了」，下一个接手的人只看这两处就能继续。
