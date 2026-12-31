# 校园地图与移动端设计

**首屏帮助租客回答三个问题。** 每月准备多少钱、入住当天总共要准备多少钱、走到学校大约多久。初始示例将早稻田大学与双预算放在一起。学校、预算和步行时间留在视野里，用户可以逐个放宽条件，随时切换语言。

[![桌面浏览器实测，1440 × 900](images/web.png)](https://millennialdreamer.github.io/iesora-campus/)

<img src="images/phone.png" width="330" alt="390 × 844 的手机浏览器，顶部预算和地图、底部单卡和导航" />

上图是公开站在桌面和手机尺寸浏览器的实际页面。Expo 使用原生组件重做列表、选房卡、筛选和导航，底图复用同一 Leaflet 页面。原生安全边距、系统返回和键盘需单独验收。

## 布局与交互

| 场景       | 行为                                                                                                                                     | 维护位置                                                                                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 桌面       | 顶部导航与条件条，左侧列表、右侧地图。鼠标悬停可反查房源，点击价签和卡片保持同一个选中状态。可切换列表或展开地图                         | [AtlasPage](../apps/web/src/atlas/AtlasPage.tsx)、[AtlasCard](../apps/web/src/atlas/AtlasCard.tsx)                                                 |
| 手机       | 首屏保留学校、双预算、步行与地图，底部单卡可上拉切换列表，价签和选房卡联动。对比入口最多接收三套房                                       | [Web 布局](../apps/web/src/atlas/atlas.css)、[NativeAtlas](../apps/mobile/src/NativeAtlas.tsx)、[移动卡片](../apps/mobile/src/NativeAtlasCard.tsx) |
| 地图       | 区分当前位置与已应用搜索区域。平移缩放后由用户主动选择「搜索此区域」，清除区域保留其他条件。价签重叠时展开选择，步行圈和通学连线只作估算 | [地图交互](../apps/web/src/atlas/AtlasMap.tsx)、[价签](../packages/shared/src/placePins.ts)、[底图](../apps/web/src/atlas/campusBasemap.ts)        |
| 费用       | 月支出含管理费。首次入住总额包含首月。缺项提示向中介确认。超过预算具体展示超出多少，可以按差额调整。查看费用只读，提交申请另开表单并确认 | [计算规则](../packages/shared/src/rentalMath.ts)、[分组逻辑](../packages/shared/src/atlasBudget.ts)、[详情](../apps/web/src/Detail.tsx)            |
| 语言和分享 | 中、日、英，避免长文案挤掉数字。分享可发链接或文字。公开版仅传筛选、房源和比较信息，设备记录留在对应站点和浏览器里                       | [词典](../packages/shared/src/strings.ts)、[地图短文案](../apps/web/src/atlas/copy.ts)、[分享参数](../apps/web/src/experience/local.ts)            |

## 视觉和资产

- **四套外观**　晴间志（安静的杂志）、几点有太阳（默认，午后的房间）、晴窗东京（蓝底插画和拱窗）、通学线（线路图和时刻表）。首页、找房页、详情页的排版各不相同，房源、筛选、收藏和对比共用。右上角调色盘切换，选择记在本机。手机 App 也有这四套，嵌在里面的地图跟着换色。
- **颜色**　四套的颜色见 [looks.css](../apps/web/src/looks/looks.css)，手机 App 用 [palette.ts](../packages/shared/src/palette.ts) 里同样的值。以下是最早一版的配色。`#10685e` 用于核心动作和预算内提示，`#153432` 用于标题正文，`#142f3f` 强调价格，`#516968` 用于次级信息，`#d9e4e0` 分隔。选中价签用暖色，并配合选中形状、位置和文字，超预算直接写差额。
- **数字**　金额以整数日元计算。卡片使用千位分隔、等宽数字和「含管理费」「含首月」说明。短筛选项使用万日元，明细、差额和确认界面保留整数。
- **插画**　[房间和户型](../packages/shared/src/art/room.ts)、[校园标记](../packages/shared/src/art/atlasArt.ts)、[城市轮廓](../packages/shared/src/art/skyline.ts) 采用原创参数化图形。室内、外观和户型均为虚构示意。图标在 [Web 资源](../apps/web/public/) 和 [Expo 资源](../apps/mobile/assets/) 中。
- **地图署名**　保留地图角落的 OpenFreeMap、© OpenMapTiles、© OpenStreetMap 署名。参见[地图重建说明](../scripts/maps/data/README.md)和[第三方声明](../THIRD_PARTY_NOTICES.md)。
- **跨端边界**　[AtlasBridge](../apps/mobile/src/AtlasBridge.tsx) 负责 WebView 与 iframe 消息，[atlasFrame](../packages/shared/src/atlasFrame.ts) 规定允许字段。保持消息限制，不把登录状态、用户联系方式或聊天内容传给底图。

## 视觉回归

1. 在 1440 × 900、390 × 844 视口重新打开首页，再用窄屏和英文验证长名称。检查价格、署名、底部按钮、输入键盘和安全区域是否被遮挡。
2. 选择铃风公寓，确认月支出 ¥75,000、入住 ¥257,375。切到朝凪公寓，确认入住 ¥270,300，超出 ¥300。放宽预算后再比较两套。
3. 平移、放大、切换步行圈与价签。选房后查看费用，返回应保留上下文。模拟底图不可用，仍能看房和选房。地图连线按示例坐标估算，不作为导航。
4. 打开公开版的咨询与预约，确认只有本机模拟提示。完整系统再用两个独立用户检查申请、标记成约和租客确认。
