# 第三方数据和依赖

住晴原创的应用代码、虚构房源、示意图、文档和绘图脚本按 [MIT](LICENSE) 提供。地图数据、依赖与字体适用各自许可。复制地图或再发布应用时，请保留地图署名、依赖许可与项目版权声明。

## 地图

- 地理数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，遵循 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。仓库的 [区域数据](scripts/maps/data/) 随附下载来源、校验值和处理方式，数据本身沿用其开放数据许可。
- 矢量格式 © [OpenMapTiles](https://openmaptiles.org/schema/)（CC BY）。数据由 [OpenFreeMap](https://openfreemap.org/) 提供。本仓库重绘了颜色、道路、地名和图层取舍。地图和文档截图中的地理信息沿用以上署名。
- 首页和房源详情页在线载入 [OpenFreeMap](https://openfreemap.org/) 的矢量图块和字形，用 [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js)（BSD-3-Clause）绘制。
- 详细在线图层由 [OpenStreetMap 标准瓦片服务](https://operations.osmfoundation.org/policies/tiles/) 提供。使用者需要遵循其服务规范，仓库不存储该服务的 PNG 图块。

## 数据

| 用在哪里                                                                                                                                                                                | 来源与许可                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 学校、车站坐标，电车线网（[railData.ts](packages/shared/src/railData.ts)，由 [build.mjs](scripts/rail/build.mjs) 生成）                                                                 | [Wikidata](https://www.wikidata.org/)，[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。通学分钟数是按线网和距离算出的估计，不是时刻表                                                                                                                 |
| 超市、便利店、医院、派出所等周边（[around.json](apps/api/data/around.json)）                                                                                                            | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。这份整理后的数据沿用 ODbL                                                                                                       |
| 首页的电车轨道和详情页的周边店铺设施（[tracks.data.ts](apps/web/src/city/tracks.data.ts)、[around.data.ts](apps/web/src/city/around.data.ts)，由 [osm.mts](scripts/city/osm.mts) 生成） | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)，经 [Overpass API](https://overpass-api.de/) 取得。两份整理后的数据沿用 ODbL                                                     |
| 水灾图层和「可能淹到几楼」                                                                                                                                                              | [ハザードマップポータルサイト](https://disaportal.gsi.go.jp/)（国土交通省・国土地理院）洪水浸水想定区域（想定最大規模），按[该站使用条款](https://disaportal.gsi.go.jp/hazardmapportal/hazardmap/copyright/copyright.html)注明出处。文字说明由本项目根据图层颜色加工 |
| 「帮我选街区」的大概房租（[areas.ts](packages/shared/src/areas.ts)）                                                                                                                    | [総務省統計局「令和5年住宅・土地統計調査」](https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040210057&fileKind=0)第121-2表，民营借家每叠月租，不含 0 日元。按 8 叠、小户型系数 1.18 估算，加工由本项目完成                                           |
| 人民币对照                                                                                                                                                                              | [Frankfurter](https://frankfurter.dev/)，欧洲央行参考汇率，界面标注汇率日期                                                                                                                                                                                          |

`apps/web/public/rooms/` 的空房和摆家具示例图由 AI 生成，不对应任何真实房间，界面标注为 AI 图。

地图上的店铺和电车标志由本项目按各家配色用文字和简单图形画成，不是官方图稿。名称和商标归各自公司所有。

## 字体

网页和手机 App 的标题用 [Noto Sans SC](https://github.com/notofonts/noto-cjk) 和 [Noto Serif SC](https://github.com/notofonts/noto-cjk) 的裁剪版，[SIL Open Font License 1.1](https://openfontlicense.org/)。许可原文在 [apps/web/public/fonts](apps/web/public/fonts/) 和 [apps/mobile/assets/fonts](apps/mobile/assets/fonts/)。

## 软件

[浏览器发行声明](apps/web/public/licenses.txt) 包含项目、React、React DOM、Scheduler、Leaflet、MapLibre GL JS、Lucide React、Zod 和两种字体的许可原文。它随网站静态文件一起发布。

[应用版本锁](package-lock.json) 和 [制图工具版本锁](scripts/maps/package-lock.json) 记录依赖版本、来源、完整性与许可元数据。安装后可在各依赖包内查看完整声明。Expo 原生客户端、React Native、Prisma、Sharp、矢量解析器及随附资源沿用上游许可。发布安装包或重新打包这些依赖时也应附带实际分发版本的许可与资源声明。

## Photographs of the sample homes

`apps/web/public/photos` holds photographs from Unsplash, cropped and resized. The [Unsplash License](https://unsplash.com/license) allows free commercial use without permission; it does not allow selling the photos unaltered or building a competing photo service from them. The homes are fictional, so the pictures are labelled as sample photos and never appear on a listing entered by an agent.

| File        | Photographer                                                        | Source                                  |
| ----------- | ------------------------------------------------------------------- | --------------------------------------- |
| bath-01     | [@alextyson195](https://unsplash.com/@alextyson195)                 | https://unsplash.com/photos/JxfqdB-YCpk |
| bath-02     | [@wolfie_website](https://unsplash.com/@wolfie_website)             | https://unsplash.com/photos/KLhq6RUhb1w |
| bath-03     | [@thehk1](https://unsplash.com/@thehk1)                             | https://unsplash.com/photos/nI4C9UA1omQ |
| bath-04     | [@chastityco](https://unsplash.com/@chastityco)                     | https://unsplash.com/photos/80c0YaiSFk4 |
| bath-05     | [@alextyson195](https://unsplash.com/@alextyson195)                 | https://unsplash.com/photos/V-lDT7pTtz4 |
| bath-06     | [@alextyson195](https://unsplash.com/@alextyson195)                 | https://unsplash.com/photos/huao2cP_sSk |
| bath-07     | [@3dottawa](https://unsplash.com/@3dottawa)                         | https://unsplash.com/photos/0qWd-IGUqv4 |
| bath-08     | [@3dottawa](https://unsplash.com/@3dottawa)                         | https://unsplash.com/photos/rodWEAfiJaY |
| bath-09     | [@alextyson195](https://unsplash.com/@alextyson195)                 | https://unsplash.com/photos/9uIWprAZG3I |
| building-01 | [@taro_ohtani](https://unsplash.com/@taro_ohtani)                   | https://unsplash.com/photos/Hpjtr8IvhoI |
| building-02 | [@daryan](https://unsplash.com/@daryan)                             | https://unsplash.com/photos/0y3lZd0iOII |
| building-03 | [@taro_ohtani](https://unsplash.com/@taro_ohtani)                   | https://unsplash.com/photos/-rSH6LjkGCc |
| building-04 | [@the314](https://unsplash.com/@the314)                             | https://unsplash.com/photos/mPus0l8Kt5g |
| building-05 | [@taro_ohtani](https://unsplash.com/@taro_ohtani)                   | https://unsplash.com/photos/esB1zIrDIsg |
| building-06 | [@taro_ohtani](https://unsplash.com/@taro_ohtani)                   | https://unsplash.com/photos/Bbhfuc0jxwI |
| building-07 | [@neathhorn](https://unsplash.com/@neathhorn)                       | https://unsplash.com/photos/emxe0yB2v2s |
| building-08 | [@risto_kokkonen](https://unsplash.com/@risto_kokkonen)             | https://unsplash.com/photos/qzz8u_Q7A80 |
| building-09 | [@yokonoito0512](https://unsplash.com/@yokonoito0512)               | https://unsplash.com/photos/a2Vof5QMRhs |
| building-10 | [@tsuyoshikozu](https://unsplash.com/@tsuyoshikozu)                 | https://unsplash.com/photos/Q6sCJFHCubc |
| building-11 | [@mashauu](https://unsplash.com/@mashauu)                           | https://unsplash.com/photos/Pw5AuwvIbZc |
| building-12 | [@avivarma](https://unsplash.com/@avivarma)                         | https://unsplash.com/photos/EynMpUU3eXM |
| building-13 | [@mirrors_are_more_fun](https://unsplash.com/@mirrors_are_more_fun) | https://unsplash.com/photos/Nn7SjyRVRx8 |
| kitchen-01  | [@meklaymeklay](https://unsplash.com/@meklaymeklay)                 | https://unsplash.com/photos/kyfvku_y1T0 |
| kitchen-02  | [@aquilionproperty](https://unsplash.com/@aquilionproperty)         | https://unsplash.com/photos/KUG5LLnuTbo |
| kitchen-03  | [@alextyson195](https://unsplash.com/@alextyson195)                 | https://unsplash.com/photos/WDD6FYRf8FU |
| kitchen-04  | [@alextyson195](https://unsplash.com/@alextyson195)                 | https://unsplash.com/photos/1iTJJr5-Nek |
| kitchen-05  | [@evy_prentice](https://unsplash.com/@evy_prentice)                 | https://unsplash.com/photos/rJe9rkOvBWY |
| kitchen-06  | [@alextyson195](https://unsplash.com/@alextyson195)                 | https://unsplash.com/photos/I2v0DV-jqi8 |
| kitchen-07  | [@lisaanna195](https://unsplash.com/@lisaanna195)                   | https://unsplash.com/photos/SJKW56vPqhU |
| kitchen-08  | [@flaken](https://unsplash.com/@flaken)                             | https://unsplash.com/photos/zLSOhQZ4oi8 |
| kitchen-09  | [@fromitaly](https://unsplash.com/@fromitaly)                       | https://unsplash.com/photos/21xbUDIN8ao |
| room-01     | [@zacgudakov](https://unsplash.com/@zacgudakov)                     | https://unsplash.com/photos/qnYbBALP4dA |
| room-02     | [@lisaanna195](https://unsplash.com/@lisaanna195)                   | https://unsplash.com/photos/xMX8EOYLOG0 |
| room-03     | [@lotusdnp](https://unsplash.com/@lotusdnp)                         | https://unsplash.com/photos/rCCYHLEx7dE |
| room-04     | [@stadinstudio](https://unsplash.com/@stadinstudio)                 | https://unsplash.com/photos/6Rc6qfJraLI |
| room-05     | [@alextyson195](https://unsplash.com/@alextyson195)                 | https://unsplash.com/photos/Eyl_1Gyh47c |
| room-06     | [@alextyson195](https://unsplash.com/@alextyson195)                 | https://unsplash.com/photos/VF2RHb-8GgQ |
| room-07     | [@andrewtneel](https://unsplash.com/@andrewtneel)                   | https://unsplash.com/photos/B4rEJ09-Puo |
| room-08     | [@lassiveh](https://unsplash.com/@lassiveh)                         | https://unsplash.com/photos/5_0I9vtGTAw |
| room-09     | [@claybanks](https://unsplash.com/@claybanks)                       | https://unsplash.com/photos/bhoMFZB_6Bg |
| room-10     | [@thanospal](https://unsplash.com/@thanospal)                       | https://unsplash.com/photos/I3S-Oha_5k4 |
| room-11     | [@b](https://unsplash.com/@b)                                       | https://unsplash.com/photos/cNYaoDwok6Q |
| room-12     | [@aquilionproperty](https://unsplash.com/@aquilionproperty)         | https://unsplash.com/photos/hrY-pZqFGyI |
| room-13     | [@lianamikah](https://unsplash.com/@lianamikah)                     | https://unsplash.com/photos/GUroRwA99SU |
| room-14     | [@iistyle](https://unsplash.com/@iistyle)                           | https://unsplash.com/photos/cOVnUQRCgpE |
| room-15     | [@3dottawa](https://unsplash.com/@3dottawa)                         | https://unsplash.com/photos/SF9Nf6L9Hh0 |
| room-16     | [@sabinajeinku](https://unsplash.com/@sabinajeinku)                 | https://unsplash.com/photos/yigi6Y7v2x8 |
| room-17     | [@claybanks](https://unsplash.com/@claybanks)                       | https://unsplash.com/photos/b6Bs19onFtY |
| room-18     | [@christianlue](https://unsplash.com/@christianlue)                 | https://unsplash.com/photos/4YhNRgL59Fc |
| room-19     | [@hutomoabrianto](https://unsplash.com/@hutomoabrianto)             | https://unsplash.com/photos/9ZvuWg8deho |
| room-20     | [@3dottawa](https://unsplash.com/@3dottawa)                         | https://unsplash.com/photos/w3qPYsm7L6I |
| town-01     | [@leopold287](https://unsplash.com/@leopold287)                     | https://unsplash.com/photos/Y6xo4RAi340 |
| town-02     | [@sanarara](https://unsplash.com/@sanarara)                         | https://unsplash.com/photos/vx5gvkks9PM |
| town-03     | [@profyan99](https://unsplash.com/@profyan99)                       | https://unsplash.com/photos/Ype1fUUkvc0 |
| town-04     | [@robmaxwell](https://unsplash.com/@robmaxwell)                     | https://unsplash.com/photos/iDNvparRZ2Q |
| town-05     | [@jdavydko](https://unsplash.com/@jdavydko)                         | https://unsplash.com/photos/WM3z0QMFtYo |
| town-06     | [@risto_kokkonen](https://unsplash.com/@risto_kokkonen)             | https://unsplash.com/photos/SB7euC5AAGI |
| town-07     | [@mykytavv](https://unsplash.com/@mykytavv)                         | https://unsplash.com/photos/_-P-C9l3r0Q |

## Street map

The live map draws OpenFreeMap vector tiles (OpenMapTiles schema, © OpenStreetMap contributors) with MapLibre GL JS (BSD-3-Clause) and maplibre-gl-leaflet (ISC). No key is needed. `VITE_MAP_STYLE_URL` switches to another host.
