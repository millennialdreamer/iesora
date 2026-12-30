# 第三方数据和依赖

住晴原创的应用代码、虚构房源、示意图、文档和绘图脚本按 [MIT](LICENSE) 提供。地图数据、依赖与字体适用各自许可。复制地图或再发布应用时，请保留地图署名、依赖许可与项目版权声明。

## 地图

- 地理数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，遵循 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。仓库的 [区域数据](scripts/maps/data/) 随附下载来源、校验值和处理方式，数据本身沿用其开放数据许可。
- 矢量格式 © [OpenMapTiles](https://openmaptiles.org/schema/)（CC BY）。数据由 [OpenFreeMap](https://openfreemap.org/) 提供。本仓库重绘了颜色、道路、地名和图层取舍。地图和文档截图中的地理信息沿用以上署名。
- 详细在线图层由 [OpenStreetMap 标准瓦片服务](https://operations.osmfoundation.org/policies/tiles/) 提供。使用者需要遵循其服务规范，仓库不存储该服务的 PNG 图块。

## 软件

[浏览器发行声明](apps/web/public/licenses.txt) 包含项目、React、React DOM、Scheduler、Leaflet、Lucide React 和 Zod 的许可原文。它随网站静态文件一起发布。

[应用版本锁](package-lock.json) 和 [制图工具版本锁](scripts/maps/package-lock.json) 记录依赖版本、来源、完整性与许可元数据。安装后可在各依赖包内查看完整声明。Expo 原生客户端、React Native、Prisma、Sharp、矢量解析器及随附资源沿用上游许可。发布安装包或重新打包这些依赖时也应附带实际分发版本的许可与资源声明。
