# 东京样例区域底图

此目录的 41 个 PBF 文件是 OpenFreeMap 提供的公开区域矢量数据，取自 `https://tiles.openfreemap.org/planet/20261227_080001_pt/{z}/{x}/{y}.pbf`。文件名按 `z-x-y.pbf` 排列，来源版本为 `20261227_080001_pt`。下载时客户端处理了 HTTP 压缩。文件未加入任何租房平台数据。原始字节的 SHA-256 见 [sha256.json](sha256.json)。

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，数据按 [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。© [OpenMapTiles](https://openmaptiles.org/schema/)（CC BY），由 [OpenFreeMap](https://openfreemap.org/) 提供。分发矢量数据和衍生数据库时保留原数据授权与来源。详见[第三方声明](../../../THIRD_PARTY_NOTICES.md)。

## 重建

公开站已有 WebP 底图，正常启动无需安装额外制图依赖。若要修改地图样式，在项目根目录运行以下命令。需要日文字体，如 Hiragino Sans 或 Noto Sans CJK JP。

```sh
npm ci
npm ci --prefix scripts/maps --ignore-scripts
npm run maps:check
# 修改 scripts/draw-tokyo.mjs 后，以下命令覆盖本仓库中的 41 个 WebP
npm run maps:draw
npm run experience:test
```

`maps:check` 先逐一校验输入文件和哈希，再在 `.local/map-check/` 生成独立图片，核对随附图块的文件集合、格式与尺寸。不同操作系统的字形与 WebP 编码结果可能有差异。`maps:draw` 会重绘 `apps/web/experience/maps/`。客户端在 `apps/web/src/atlas/campusBasemap.ts` 按 XYZ 边界定位图片。换区域时要同步更新输入文件、清单、输出、覆盖判断、构建检查和署名。

WebP 里存的是遮罩，不是成品颜色：红是水，绿是公园，蓝是道路和地名，黑是陆地。网页在画布上按当前外观上色，配色在 `apps/web/src/looks/look.tsx` 的 `mapInk`，所以四套外观和夜间共用同一组图片。

这些文件仅用于样例区域。没有抓取或离线缓存标准 OSM 在线 PNG 图块。
