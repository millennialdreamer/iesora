// One spelling for matching: simplified, traditional and Japanese forms of the same character fold together.
const variants = new Map(
  '沢泽 澤泽 浜滨 濱滨 広广 廣广 駅站 驛站 區区 稲稻 応应 應应 慶庆 義义 學学 國国 東东 橋桥 橫横 芸艺 藝艺 電电 気气 氣气 農农 専专 專专 駒驹 渋涩 澁涩 澀涩 園园 円圆 圓圆 竜龙 龍龙 滝泷 瀧泷 関关 關关 蔵藏 桜樱 櫻樱 観观 觀观 豊丰 豐丰 島岛 嶋岛 亜亚 亞亚 細细 經经 経经 済济 濟济 楽乐 樂乐 実实 實实 門门 開开 場场 塚冢 線线 鉄铁 鐵铁 習习 術术 創创 価价 價价 師师 範范 鷺鹭 鷹鹰 鶴鹤 鶯莺 鴨鸭 馬马 髙高 﨑崎 辺边 邊边 邉边 斉齐 齋斋 斎斋 檜桧 銀银 楓枫 楡榆 緑绿 綠绿 営营 營营 団团 團团 両两 兩两 壱一 弐二 霊灵 靈灵 荘庄 莊庄 恵惠 氷冰 寶宝 壽寿 県县 縣县 図图 圖图 総总 總总 満满 滿满 戸户 戶户 産产 產产 業业 錦锦 練练 頭头 鳥鸟 鳩鸠 見见 車车 転转 轉转 運运 動动 働动 飯饭 館馆 舘馆 駄驮 騎骑 黒黑 麹曲 麴曲 麥麦 亀龟 龜龟 競竞 進进 達达 遠远 選选 郷乡 鄉乡 鎌镰 陽阳 階阶 雲云 頂顶 風风 飛飞 養养 塩盐 鹽盐 壇坛 岡冈 峯峰 帯带 帶带 庁厅 廳厅 徳德 戀恋 拝拜 拠据 掛挂 揚扬 検检 樓楼 樹树 権权 歓欢 歩步 歲岁 歳岁 毎每 沖冲 浄净 淨净 淺浅 灣湾 潟泻 瀬濑 瀨濑 焼烧 燒烧 獨独 発发 發发 盤盘 礎础 禪禅 穂穗 節节 篠筱 糀曲 紀纪 紅红 緒绪 縄绳 聖圣 聴听 臨临 興兴 舎舍 蘆芦 薬药 藥药 蔦茑 蛍萤 裏里 裡里 視视 計计 記记 説说 調调 論论 諏诹 護护 譲让 讃赞 貝贝 貨货 買买 賀贺 賢贤 軽轻 輪轮 連连 針针 鈴铃 録录 鍋锅 鐘钟 閉闭 間间 陣阵 陸陆 際际 隠隐 雑杂 雙双 離离 難难 韓韩 領领 頼赖 題题 類类 顔颜 願愿 飾饰 駐驻 験验 驗验 魚鱼 鯨鲸 鶏鸡 齢龄 遊游 並并 鵜鹈 嶽岳 鮫鲛 仏佛 読读 売卖 給给 軒轩 蓮莲 伝传 葉叶 増增 綾绫 綱纲 設设 備备 議议 陰阴 巣巢 濃浓 協协 無无 親亲'
    .split(' ')
    .map((p) => [p[0]!, p[1]!] as const),
)
/** Mandarin readings for the characters used in campus and Tokyo station names. */
const readings =
  'a阿 an安岸 ao奥 ba八 bai拝白百 ban半坂板 bang浜 bao保宝 bei倍備北 ben本 bi比 biao表 bing并氷 bo狛 bu不布部 can参喰 cang倉藏 cao草 ceng曽 cha茶 chai柴 chang场場菖長 chao巣朝潮 chen辰 cheng城成橙澄程 chi池赤 chong重 chu出初 chuan川船 chuang创 chui椎 chun春 cun村 da大 dai代袋 dan淡 dang当 dao岛島稲稻道 de徳 deng登等 di地堤帝砥第荻 dian典点电 diao調 ding丁 dong东動東 du渡獨読都 duan段端 duo多 en恩 er二 fa法 fan反幡番飯 fang方 fei飛 fen分 feng丰风 fo仏 fu伏富府敷服福附 gang冈岡港綱 gao高 ge葛阁 gei給 gen根 gong公宫宮工 gou溝 gu古谷 guan官関館馆 guang光広 gui亀鬼 guo国 hai海 hang航 hao号豪 he合和河荷賀鶴鹤 hei黑黒 heng横 hou後 hu户戸湖琥虎護 hua化糀花 hui会回恵 huo活 ji吉急技机蹟際 jia价加家甲 jian菅見见間 jiang江 jiao教鮫 jie街 jin槿津金錦 jing井京境径競経 jiu久九 ju居菊駒驹 kao尻 ke科 kong空 kou口 ku堀 lai瀬 le楽 li力栗理立豊里 lian恋練蓮 liang両 lin林臨 ling綾鈴铃霊領 liu六柳流溜留 lu芦路鷺鹿 lun輪 luo落 lv緑 ma馬马麻 mai売 mao毛茂茅 mei梅美 men門门 mi米糸 miao妙 ming名明茗 mo摩末模磨 mu暮木目 nai乃奈 nan南 nei内 niao鳥 niu牛 nong农濃 nv女 pian片 pin品 ping平 po珀 pu浦蒲 qi七妻岐崎旗栖气蹊 qian前千浅 qiao桥橋 qie切 qin親 qing庆晴清青 qiu丘球秋萩 qu区麹 quan泉 ren人荏 ri日 ru入 rui瑞 ruo若 san三 se涩渋色 sen森 sha砂 shan山扇杉 shang上 she社舍舎 shen神 sheng勝生聖 shi世事十士市師是柿矢石示 shou守寿手 shu塾曙术束 shui水 si司四寺巳 song松 su宿 sui歳 suo所 tai台太 tang唐堂湯 teng藤 ti体笹鵜 tian天田 tiao条 ting庁庭町艇 tong通 tou頭 tu土徒 tuo拓駄 wa窪 wai外 wan万丸 wang王 wei尾梶 wen文 wo我 wu五吾屋武烏無物舞 xi习喜汐洗细西 xia下狭霞 xian仙 xiang乡向相祥箱郷 xiao小校篠 xie協 xin信新 xing幸形星行 xiong熊 xiu修 xuan軒 xue学穴雪 ya亚押鴨 yan塩岩延 yang央洋陽 yao薬要 ye业曳葉野 yi一义役艺議 yin銀陰音 ying営应影桜樱鶯鷹 yong永用 you又有由祐遊 yu寓屿御玉羽育语込 yuan元円原园圆園淵苑院願 yue岳嶽月越 yun伝芸雲 za雑 zai在 zang蔵 zao早 ze沢泽 zeng増 zhan展 zhao昭沼 zhen真 zheng政整正 zhi之凪址志指智枝殖治芝趾鉄 zhong中仲塚鐘 zhou州洲舟 zhu住柱竹筑築 zhuan专 zhuang装 zhui畷 zi子自 zu祖足 zuo佐座'
const pinyin = new Map<string, string>()
for (const group of readings.split(' ')) {
  const [, sound = '', chars = ''] = group.match(/^([a-zü]+)(.+)$/) ?? []
  for (const c of chars) pinyin.set(c, sound)
}
export const foldText = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (x) => String.fromCharCode(x.charCodeAt(0) - 96))
    .replace(/[\s・·'’.\-‐ー—]/g, '')
    .replace(/[āáǎà]/g, 'a')
    .replace(/[ōóǒò]/g, 'o')
    .replace(/[ūúǔùǖǘǚǜ]/g, 'u')
    .replace(/[ゖゕ]|(?<=[\u4e00-\u9fff])[けが](?=[\u4e00-\u9fff])/g, 'が')
    .replace(/./gu, (c) => variants.get(c) ?? c)
const syllables: Record<string, string> = {}
const rows: [string, string][] = [
  ['', 'あいうえお'],
  ['k', 'かきくけこ'],
  ['g', 'がぎぐげご'],
  ['s', 'さしすせそ'],
  ['z', 'ざじずぜぞ'],
  ['t', 'たちつてと'],
  ['d', 'だぢづでど'],
  ['n', 'なにぬねの'],
  ['h', 'はひふへほ'],
  ['b', 'ばびぶべぼ'],
  ['p', 'ぱぴぷぺぽ'],
  ['m', 'まみむめも'],
  ['r', 'らりるれろ'],
]
for (const [c, kana] of rows) [...kana].forEach((k, i) => (syllables[k] = c + 'aiueo'[i]))
Object.assign(syllables, {
  し: 'shi',
  じ: 'ji',
  ち: 'chi',
  つ: 'tsu',
  ぢ: 'ji',
  づ: 'zu',
  ふ: 'fu',
  や: 'ya',
  ゆ: 'yu',
  よ: 'yo',
  わ: 'wa',
  を: 'o',
  ん: 'n',
})
export function romaji(kana: string) {
  const s = foldText(kana)
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!,
      small = 'ゃゅょ'.indexOf(s[i + 1] ?? ' ')
    if (c === 'っ') {
      const next = syllables[s[i + 1] ?? ''] ?? ''
      out += next.startsWith('ch') ? 't' : (next[0] ?? '')
    } else if (small >= 0 && syllables[c]) {
      const stem = syllables[c]!.slice(0, -1)
      out += (/(sh|ch|j)$/.test(stem) ? stem : stem + 'y') + 'auo'[small]
      i++
    } else out += syllables[c] ?? c
  }
  return out
}
/** Long vowels are written many ways (ou, oo, o), so they are dropped before comparing. */
const loose = (s: string) =>
  s
    .replace(/ou|oo|oh(?=[^aiueo]|$)/g, 'o')
    .replace(/uu/g, 'u')
    .replace(/m(?=[bpm])/g, 'n')
export const toPinyin = (s: string) => [...foldText(s)].map((c) => pinyin.get(c) ?? c).join('')
const initials = (s: string) => [...foldText(s)].map((c) => (pinyin.get(c) ?? c)[0]).join('')
/** True when one insertion, deletion, substitution or swap turns a into b. */
export function oneOff(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const x = a.slice(i),
    y = b.slice(i)
  return (
    x.slice(1) === y.slice(1) ||
    x.slice(1) === y ||
    x === y.slice(1) ||
    (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  )
}
type Named = { nameJa: string; nameKana: string; nameZh: string; aliases: string[]; nameEn?: string | null }
/** Lower is better; undefined means no match. 0 exact, 1 starts with, 2 contains, 3 reading, 4 likely typo. */
export function placeScore(p: Named, query: string): number | undefined {
  const q = foldText(query).replace(/(站|车站|station)$/, '')
  if (!q) return 2
  const names = [p.nameZh, p.nameJa, p.nameKana, p.nameEn, ...p.aliases]
    .filter((v): v is string => !!v)
    .map(foldText)
  if (names.includes(q)) return 0
  if (names.some((n) => n.startsWith(q))) return 1
  if (names.some((n) => n.includes(q))) return 2
  if (/^[a-z]+$/.test(q)) {
    const sounds = [
      ...[p.nameZh, ...p.aliases].map(toPinyin),
      loose(romaji(p.nameKana)),
      ...names.map(loose),
    ]
    const plain = loose(q)
    if (sounds.some((s) => s.startsWith(q) || s.startsWith(plain))) return 3
    if (q.length > 1 && initials(p.nameZh).startsWith(q)) return 3
    if (
      q.length > 4 &&
      sounds.some((s) => s.includes(plain) || oneOff(s.slice(0, plain.length), plain) || oneOff(s, plain))
    )
      return 4
    return undefined
  }
  if (
    q.length > 2 &&
    names.some((n) => oneOff(n, q) || (n.length > q.length && oneOff(n.slice(0, q.length), q)))
  )
    return 4
  return undefined
}
export const samePlace = (p: Named, q: string) => (placeScore(p, q) ?? 9) < 4
/** Best matches first. Typo guesses appear only when nothing matches properly. */
export function findPlaces<T extends Named>(list: readonly T[], q: string): T[] {
  const scored = list.flatMap((p) => {
    const score = placeScore(p, q)
    return score === undefined ? [] : [{ p, score }]
  })
  const good = scored.some((x) => x.score < 4)
  return scored
    .filter((x) => !good || x.score < 4)
    .sort((a, b) => a.score - b.score)
    .map((x) => x.p)
}
