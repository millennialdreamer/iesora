import { findPlaces, foldText, lineName, stationName, yen, type Lang } from '@iesora/shared'
import { moreSchools, schools, schoolSites } from '../../../api/prisma/places'
import type { Changes } from './reach'
import type { Calm, Dest, Facet, Near, Order, Want } from './want'
import { world, type Build, type Extra, type Face, type LayoutKind, type View } from './world'

export type Trio = readonly [zh: string, ja: string, en: string]
export const say = (t: Trio, lang: Lang) => t[lang === 'zh' ? 0 : lang === 'ja' ? 1 : 2]
export const facetName: Record<Facet, Trio> = {
  area: ['位置', 'エリア', 'Area'],
  line: ['沿线', '沿線', 'Line'],
  stop: ['车站', '駅', 'Station'],
  trip: ['通勤', '通勤', 'Commute'],
  walk: ['车站步行', '駅徒歩', 'Walk'],
  budget: ['预算', '予算', 'Budget'],
  layout: ['房型', '間取り', 'Layout'],
  sqm: ['面积', '広さ', 'Size'],
  build: ['房子结构', '構造', 'Structure'],
  age: ['楼龄', '築年数', 'Age'],
  floor: ['楼层', '階', 'Floor'],
  face: ['朝向', '向き', 'Facing'],
  view: ['看得见', '眺め', 'View'],
  near: ['周边', '周辺', 'Nearby'],
  calm: ['安静', '静かさ', 'Quiet'],
  extra: ['设备', '設備', 'Features'],
}
export const buildName: Record<Build, Trio> = {
  wood: ['木造', '木造', 'Wood'],
  light: ['轻钢', '軽量鉄骨', 'Light steel'],
  steel: ['重钢', '重量鉄骨', 'Steel'],
  rc: ['钢筋混凝土', '鉄筋コンクリート', 'Concrete'],
  src: ['钢骨混凝土', '鉄骨鉄筋コンクリート', 'Steel + concrete'],
}
export const buildNote: Record<Build, Trio> = {
  wood: ['便宜，隔音弱', '安い・音は響く', 'Cheap, thin walls'],
  light: ['两三层公寓常见', '2〜3階建てに多い', 'Low-rise blocks'],
  steel: ['中层，结实', '中層・丈夫', 'Mid-rise, solid'],
  rc: ['隔音好，抗震', '遮音・耐震', 'Quiet, quake-proof'],
  src: ['高层塔楼', '高層マンション', 'Towers'],
}
export const faceName: Record<Face, Trio> = {
  N: ['北', '北', 'N'],
  NE: ['东北', '北東', 'NE'],
  E: ['东', '東', 'E'],
  SE: ['东南', '南東', 'SE'],
  S: ['南', '南', 'S'],
  SW: ['西南', '南西', 'SW'],
  W: ['西', '西', 'W'],
  NW: ['西北', '北西', 'NW'],
}
export const viewName: Record<View, Trio> = {
  sea: ['海', '海', 'Sea'],
  river: ['河', '川', 'River'],
  park: ['公园绿地', '公園の緑', 'Park'],
  tower: ['东京塔', '東京タワー', 'Tokyo Tower'],
  skytree: ['晴空塔', 'スカイツリー', 'Skytree'],
  fuji: ['富士山', '富士山', 'Mt Fuji'],
}
export const nearName: Record<Near, Trio> = {
  sea: ['海边', '海辺', 'Seaside'],
  river: ['河边', '川沿い', 'Riverside'],
  park: ['公园', '公園', 'Park'],
  campus: ['大学', '大学', 'University'],
  hospital: ['医院', '病院', 'Hospital'],
  store: ['便利店', 'コンビニ', 'Convenience store'],
  market: ['超市', 'スーパー', 'Supermarket'],
}
export const calmName: Record<Calm, Trio> = {
  rail: ['听不到电车', '線路から離れる', 'Away from trains'],
  road: ['不靠大马路', '大通りから離れる', 'Off main roads'],
}
export const extraName: Record<Extra, Trio> = {
  bath: ['独立卫浴', 'バストイレ別', 'Separate bath'],
  balcony: ['阳台', 'バルコニー', 'Balcony'],
  pets: ['可养宠物', 'ペット可', 'Pets OK'],
  lift: ['电梯', 'エレベーター', 'Lift'],
  aircon: ['空调', 'エアコン', 'Air con'],
  autolock: ['自动门锁', 'オートロック', 'Auto-lock'],
  net: ['免费网络', 'ネット無料', 'Free Wi-Fi'],
  nokey: ['免礼金', '礼金なし', 'No key money'],
  furnished: ['带家具', '家具付き', 'Furnished'],
  store: ['便利店', 'コンビニ近く', 'Store nearby'],
  market: ['超市', 'スーパー近く', 'Market nearby'],
  bike: ['自行车停放', '駐輪場', 'Bike parking'],
}
export const changesName: Record<Changes, Trio> = {
  0: ['直达', '直通', 'Direct'],
  1: ['换 1 次', '乗換1回', '1 change'],
  2: ['换 2 次', '乗換2回', '2 changes'],
  3: ['不限', '指定なし', 'Any'],
}
export const orderName: Record<Order, Trio> = {
  best: ['综合', 'おすすめ', 'Best'],
  cheap: ['便宜', '安い順', 'Cheapest'],
  fast: ['路上最短', '近い順', 'Closest'],
  large: ['最大', '広い順', 'Largest'],
  new: ['最新', '新しい順', 'Newest'],
}
const areaEnglish =
  'Tokorozawa Kodaira Nishitokyo Tachikawa Mitaka Niiza Higashimurayama Musashino Kokubunji Koganei Higashikurume Higashiyamato Kiyose Kunitachi Fuchu Chofu Hino Tama Inagi Machida Nerima Suginami Asaka Wako Setagaya Komae Kawaguchi Itabashi Kita Shinjuku Nakano Toshima Shinagawa Meguro Shibuya Ota Kawasaki Adachi Sumida Bunkyo Arakawa Taito Chiyoda Koto Minato Chuo Edogawa Matsudo Katsushika Urayasu Ichikawa'.split(
    ' ',
  )
/** One character at a time, so spaces and marks in a name stay as they are. */
export const hans = (s: string) => s.replace(/[\u4e00-\u9fff]/g, (c) => foldText(c))
export const areaName = (i: number, lang: Lang) => {
  const { name } = world().areas[i]!
  return lang === 'ja' ? name : lang === 'zh' ? hans(name) : areaEnglish[i]!
}
export const stopName = (id: number, lang: Lang) => {
  const { ja } = world().stops[id]!
  return lang === 'zh' ? hans(ja) : stationName(ja, lang).replace(/^Keikyu Corporation /, '')
}
const lineEnglish: Record<string, string> = Object.fromEntries(
  '山手線:Yamanote|中央線快速:Chuo Rapid|中央・総武線各駅停車:Chuo-Sobu|京浜東北線:Keihin-Tohoku|埼京線:Saikyo|りんかい線:Rinkai|ゆりかもめ:Yurikamome|東京メトロ銀座線:Ginza|東京メトロ丸ノ内線:Marunouchi|東京メトロ日比谷線:Hibiya|東京メトロ東西線:Tozai|東京メトロ千代田線:Chiyoda|東京メトロ有楽町線:Yurakucho|東京メトロ半蔵門線:Hanzomon|東京メトロ南北線:Namboku|東京メトロ副都心線:Fukutoshin|都営地下鉄浅草線:Asakusa|都営地下鉄三田線:Mita|都営地下鉄新宿線:Toei Shinjuku|都営地下鉄大江戸線:Oedo|京王線:Keio|京王新線:Keio New|京王井の頭線:Keio Inokashira|京王相模原線:Keio Sagamihara|小田急小田原線:Odakyu Odawara|小田急多摩線:Odakyu Tama|東急東横線:Toyoko|東急田園都市線:Den-en-toshi|東急目黒線:Meguro|東急大井町線:Oimachi|東急池上線:Ikegami|東急多摩川線:Tokyu Tamagawa|東急世田谷線:Setagaya|西武新宿線:Seibu Shinjuku|西武池袋線:Seibu Ikebukuro|東武東上線:Tobu Tojo|東武伊勢崎線:Tobu Skytree|京成本線:Keisei|京成押上線:Keisei Oshiage|京急本線:Keikyu|京急空港線:Keikyu Airport|東京モノレール羽田空港線:Tokyo Monorail|つくばエクスプレス:Tsukuba Express|日暮里・舎人ライナー:Nippori-Toneri|多摩モノレール:Tama Monorail|京葉線:Keiyo|武蔵野線:Musashino|南武線:Nambu|常磐線:Joban|青梅線:Ome|埼玉高速鉄道線:Saitama Railway'
    .split('|')
    .map((p) => p.split(':') as [string, string]),
)
export const lineLabel = (i: number, lang: Lang) => {
  const name = world().lines[i]!
  return lang === 'en'
    ? (lineEnglish[name] ?? lineName(name))
    : lang === 'zh'
      ? hans(lineName(name))
      : lineName(name)
}
export const shortYen = (n: number, lang: Lang) =>
  lang === 'en' ? '¥' + Math.round(n / 1000) + 'k' : (n / 10000).toFixed(1).replace(/\.0$/, '') + '万'
export { yen }

export type Spot = { name: Trio; lat: number; lng: number; words: string; kind: 'mark' | 'school' }
const mark = (zh: string, ja: string, en: string, lat: number, lng: number, words = ''): Spot => ({
  name: [zh, ja, en],
  lat,
  lng,
  words,
  kind: 'mark',
})
export const spots: Spot[] = [
  mark('大手町·丸之内', '大手町・丸の内', 'Otemachi / Marunouchi', 35.6848, 139.7645, '东京站 金融街 办公'),
  mark('西新宿办公区', '西新宿オフィス街', 'West Shinjuku offices', 35.6905, 139.6925, '都厅'),
  mark('涩谷十字路口', '渋谷スクランブル', 'Shibuya Crossing', 35.6595, 139.7005, ''),
  mark('六本木之丘', '六本木ヒルズ', 'Roppongi Hills', 35.6604, 139.7292, '六本木'),
  mark('秋叶原电器街', '秋葉原電気街', 'Akihabara', 35.6997, 139.7715, ''),
  mark('银座', '銀座', 'Ginza', 35.6717, 139.765, ''),
  mark('台场', 'お台場', 'Odaiba', 35.6271, 139.7766, '海滨'),
  mark('羽田机场', '羽田空港', 'Haneda Airport', 35.5494, 139.7798, '飞机 airport'),
  mark(
    '品川入管局',
    '東京出入国在留管理局',
    'Immigration Bureau',
    35.6309,
    139.7514,
    '签证 visa 在留 入国管理',
  ),
  mark('上野公园', '上野公園', 'Ueno Park', 35.7148, 139.7734, '樱花 博物馆'),
  mark('浅草寺', '浅草寺', 'Senso-ji', 35.7148, 139.7967, '雷门'),
  mark('东京塔', '東京タワー', 'Tokyo Tower', 35.6586, 139.7454, ''),
  mark('晴空塔', '東京スカイツリー', 'Tokyo Skytree', 35.7101, 139.8107, ''),
  mark('下北泽', '下北沢', 'Shimokitazawa', 35.6614, 139.6681, 'live 二手店'),
  mark('吉祥寺·井之头公园', '吉祥寺・井の頭公園', 'Kichijoji', 35.7003, 139.5746, ''),
  mark('东京迪士尼', '東京ディズニーランド', 'Tokyo Disneyland', 35.6329, 139.8804, 'disney 舞浜'),
  mark('丰洲', '豊洲', 'Toyosu', 35.6549, 139.7966, '市场'),
  mark('中野百老汇', '中野ブロードウェイ', 'Nakano Broadway', 35.7093, 139.6657, ''),
  ...Object.entries(schools).map(([zh, row]): Spot => {
    const [ja = '', kana = '', en = '', alias = ''] = row.split('|')
    const [lat, lng] = schoolSites[zh]!
    return { name: [zh, ja, en], lat, lng, words: kana + ' ' + alias, kind: 'school' }
  }),
  ...moreSchools.map(([zh, ja, kana, en, alias, lat, lng]): Spot => ({
    name: [zh, ja, en],
    lat,
    lng,
    words: kana + ' ' + alias,
    kind: 'school',
  })),
]
/** Where most people have to be. */
export const popular = ['新宿', '渋谷', '東京', '池袋', '品川', '上野', '高田馬場']
export const busy = [
  '大手町・丸の内',
  '西新宿オフィス街',
  '六本木ヒルズ',
  '羽田空港',
  '東京出入国在留管理局',
]
export const stopSpot = (id: number): Spot => {
  const s = world().stops[id]!
  return { name: [stopName(id, 'zh'), s.ja, s.en], lat: s.lat, lng: s.lng, words: '', kind: 'mark' }
}
/** Destinations keep their Japanese name in the link, and are shown in the visitor's language. */
export const placeLabel = (d: Pick<Dest, 'name'>, lang: Lang): string => {
  const by = d.name.startsWith('~'),
    at = world().stops.findIndex((s) => s.ja === d.name.slice(Number(by)))
  if (at >= 0) {
    const n = stopName(at, lang)
    return !by ? n : lang === 'en' ? 'Near ' + n : n + (lang === 'zh' ? '附近' : '付近')
  }
  const s = spots.find((x) => x.name[1] === d.name)
  return s ? say(s.name, lang) : d.name
}

export type Found =
  | { kind: 'stop'; id: number; label: string }
  | { kind: 'area'; id: number; label: string }
  | { kind: 'line'; id: number; label: string }
  | { kind: 'spot'; spot: Spot; label: string }
  | { kind: 'ask'; next: Want; label: string }
let index: { n: string[]; make: (lang: Lang) => Found }[] | undefined
/** Stations, districts, lines, landmarks and schools in one list, however they are written. */
export function search(q: string, lang: Lang, limit = 8): Found[] {
  const text = foldText(q.trim())
  if (!text) return []
  const { stops, areas, lines } = world()
  index ??= [
    ...areas.map((a, id) => ({
      n: [a.name, areaEnglish[id]!],
      make: (l: Lang): Found => ({ kind: 'area', id, label: areaName(id, l) }),
    })),
    ...[...stops]
      .sort((a, b) => b.lines.length - a.lines.length)
      .filter((s, i, all) => s.lines.length && all.findIndex((x) => x.ja === s.ja) === i)
      .map((s) => ({
        n: [s.ja, s.en],
        make: (l: Lang): Found => ({ kind: 'stop', id: s.id, label: stopName(s.id, l) }),
      })),
    ...lines.map((name, id) => ({
      n: [lineName(name), name, lineEnglish[name] ?? ''],
      make: (l: Lang): Found => ({ kind: 'line', id, label: lineLabel(id, l) }),
    })),
    ...spots.map((spot) => ({
      n: [...spot.name, ...spot.words.split(/[ ,]/)],
      make: (l: Lang): Found => ({ kind: 'spot', spot, label: say(spot.name, l) }),
    })),
  ].map((e) => ({ ...e, n: e.n.filter(Boolean).map(foldText) }))
  const plain = text.replace(/(站|station)$/, '') || text
  const scored = index.flatMap((e, i) => {
    let s = 9
    for (const n of e.n)
      s = Math.min(s, n === plain || n === text ? 0 : n.startsWith(plain) ? 1 : n.includes(plain) ? 2 : 9)
    return s < 9 ? [{ e, s: s * 1000 + i / 10 }] : []
  })
  const found = scored
    .sort((a, b) => a.s - b.s)
    .slice(0, limit)
    .map((x) => x.e.make(lang))
  if (found.length) return found
  // Pinyin, romaji and small typing slips.
  const named = stops.map((s) => ({
    nameJa: s.ja,
    nameKana: '',
    nameZh: stopName(s.id, 'zh'),
    nameEn: s.en,
    aliases: [],
    id: s.id,
  }))
  return findPlaces(named, q)
    .slice(0, limit)
    .map((s) => ({ kind: 'stop', id: s.id, label: stopName(s.id, lang) }))
}

const number = (s: string) => {
  const cn = '零一二三四五六七八九十'.indexOf(s)
  return cn >= 0 ? cn : Number(s)
}
const N = '([\\d.]+|[一二三四五六七八九十])'
/** Reads a sentence such as "7万以内 钢筋混凝土 到新宿30分钟直达". Returns nothing when no condition was understood. */
export function readSentence(raw: string, w: Want): { next: Want; found: Facet[] } | undefined {
  let s =
    ' ' +
    raw
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[，。、；;！!？?]/g, ' ') +
    ' '
  const next: Want = structuredClone(w),
    found = new Set<Facet>()
  const take = (re: RegExp, f: Facet, set: (m: RegExpMatchArray) => void) => {
    const m = s.match(re)
    if (!m) return false
    set(m)
    found.add(f)
    s = s.replace(m[0], ' ')
    return true
  }
  const add = <T>(list: T[], v: T) => (list.includes(v) ? list : [...list, v])
  take(
    new RegExp('(?:步行|徒歩|走路?|walk)\\s*' + N + '\\s*(?:分钟?|min\\w*)?'),
    'walk',
    (m) => (next.walk = number(m[1]!)),
  )
  let changes: Changes | undefined
  if (/直达|直達|直通|不换乘|direct/.test(s)) changes = 0
  const swap =
    s.match(new RegExp('(?:换乘?|乗り?換え?)\\s*' + N + '\\s*[次回]')) ??
    s.match(new RegExp(N + '\\s*(?:changes?|次换乘)'))
  if (swap) changes = Math.min(2, number(swap[1]!)) as Changes
  s = s.replace(/直达|直達|直通|不换乘|direct/g, ' ')
  if (swap) s = s.replace(swap[0], ' ')
  const trip =
    s.match(/(?:到|去|离|通勤到?|to )\s*([^\s\d]{1,16}?)\s*(?:站|駅)?\s*(\d+)\s*(?:分钟?|min\w*)/) ??
    s.match(/([^\s\d]{1,16}?)\s*(?:站|駅)?\s*(?:まで|から)\s*(\d+)\s*分/) ??
    s.match(/(\d+)\s*(?:分钟?|min\w*)\s*(?:内|以内)?\s*(?:到|去|to )\s*([^\s\d]{1,16})/) ??
    s.match(/(?:到|去|to )\s*([^\s\d]{1,16})/)
  if (trip) {
    const [name, minutes] = /^\d+$/.test(trip[1]!) ? [trip[2]!, trip[1]!] : [trip[1]!, trip[2]]
    const hit = search(name, 'ja', 4).find((x) => x.kind === 'stop' || x.kind === 'spot')
    if (hit) {
      const at = hit.kind === 'stop' ? world().stops[hit.id]! : (hit as { spot: Spot }).spot
      const title = hit.kind === 'stop' ? world().stops[hit.id]!.ja : (hit as { spot: Spot }).spot.name[1]
      const dest: Dest = {
        name: title,
        lat: at.lat,
        lng: at.lng,
        max: minutes ? Number(minutes) : 30,
        changes: changes ?? 3,
      }
      next.dests = [...next.dests.filter((d) => d.name !== title), dest].slice(-3)
      found.add('trip')
      s = s.replace(trip[0], ' ')
    }
  } else {
    const m = s.match(/通勤\s*(\d+)/)
    if ((m || changes !== undefined) && next.dests.length) {
      next.dests = next.dests.map((d) => ({
        ...d,
        max: m ? Number(m[1]) : d.max,
        changes: changes ?? d.changes,
      }))
      found.add('trip')
    }
  }
  take(
    /([\d.]+)\s*(?:万|w)(?![a-z])[^\s\d]{0,3}/,
    'budget',
    (m) => (next.budget = Math.round(Number(m[1]) * 10) * 1000),
  )
  take(/(?:¥|￥|under )?\s*(\d{2,3})\s*k\b/, 'budget', (m) => (next.budget = Number(m[1]) * 1000))
  take(/(\d{5,6})\s*(?:日?[元円]|yen)?/, 'budget', (m) => (next.budget = Number(m[1])))
  take(/(\d+)\s*(?:平米?|㎡|m2|sqm)\w*/, 'sqm', (m) => (next.sqm = Number(m[1])))
  take(/(?:楼龄|築|筑)\s*(\d+)\s*年?/, 'age', (m) => (next.age = Number(m[1])))
  take(/(\d+)\s*年(?:以?内|以下)/, 'age', (m) => (next.age = Number(m[1])))
  take(/(?:新房|新築|新筑|new build)/, 'age', () => (next.age = 5))
  take(/(\d+)\s*(?:楼|階|层)以?上?/, 'floor', (m) => (next.floor = Math.max(2, Number(m[1]))))
  take(/高层|高階|high floor/, 'floor', () => (next.floor = 8))
  for (const l of ['3ldk', '2ldk', '1ldk', '1dk', '2k', '1k', '1r'])
    take(
      new RegExp('(?<![\\da-z])' + l + '(?![a-z])'),
      'layout',
      () => (next.layouts = add(next.layouts, l.toUpperCase() as LayoutKind)),
    )
  const kinds: [RegExp, Build[]][] = [
    [/钢骨混凝土|鉄骨鉄筋\S*|(?<![a-z])src(?![a-z])/, ['src']],
    [/钢筋混[凝泥]土|钢混|混凝土|鉄筋\S*|(?<![a-z])rc(?![a-z])|concrete/, ['rc', 'src']],
    [/轻钢|軽量鉄骨/, ['light']],
    [/重钢|重量鉄骨|钢结构/, ['steel']],
    [/木造|木头|wooden?/, ['wood']],
  ]
  for (const [re, v] of kinds) take(re, 'build', () => (next.builds = v.reduce(add, next.builds)))
  const facing: [string, Face][] = [
    ['东南|東南|南東', 'SE'],
    ['西南|南西', 'SW'],
    ['东北|東北|北東', 'NE'],
    ['西北|北西', 'NW'],
    ['南', 'S'],
    ['东|東', 'E'],
    ['西', 'W'],
    ['北', 'N'],
  ]
  for (const [k, v] of facing)
    take(new RegExp('朝(?:' + k + ')|(?:' + k + ')向き?'), 'face', () => (next.faces = add(next.faces, v)))
  take(/south[- ]?facing/, 'face', () => (next.faces = add(next.faces, 'S')))
  const see = '(?:能|可以?)?(?:看得?见?|望|见|view of |see )(?:得?到)?\\s*'
  const seen: [string, View][] = [
    ['大?海|sea|ocean', 'sea'],
    ['江|河|川|river', 'river'],
    ['公园|公園|绿|park', 'park'],
    ['东京塔|東京タワー|tokyo tower', 'tower'],
    ['晴空塔|天空树|スカイツリー|skytree', 'skytree'],
    ['富士山?|(?:mt )?fuji', 'fuji'],
  ]
  for (const [k, v] of seen)
    take(
      new RegExp(see + '(?:' + k + ')景?|(?:' + k + ')(?:景|が?見え\\S*| view)'),
      'view',
      () => (next.views = add(next.views, v)),
    )
  take(/东京塔|東京タワー/, 'view', () => (next.views = add(next.views, 'tower')))
  take(/富士山/, 'view', () => (next.views = add(next.views, 'fuji')))
  const by = '(?:旁边?|附近|边上?|近く|そば|沿い|nearby)'
  const around: [string, Near][] = [
    ['海', 'sea'],
    ['河|江|川', 'river'],
    ['公园|公園|park', 'park'],
    ['大学|学校', 'campus'],
    ['医院|病院', 'hospital'],
    ['便利店|コンビニ|convenience store', 'store'],
    ['超市|スーパー|supermarket', 'market'],
  ]
  for (const [k, v] of around)
    take(
      new RegExp('(?:' + k + ')\\s*' + by + '?|(?:near|靠近?|近|有)\\s*(?:' + k + ')'),
      'near',
      () => (next.near = add(next.near, v)),
    )
  take(/安静|静か|quiet/, 'calm', () => (next.calm = ['rail', 'road']))
  const things: [RegExp, Extra][] = [
    [/独立?卫浴?|干湿分离|バス・?トイレ別|separate bath/, 'bath'],
    [/阳台|バルコニー|balcony/, 'balcony'],
    [/(?:可?养|能养|可)?(?:宠物|猫|狗)|ペット可?|pets?/, 'pets'],
    [/电梯|エレベーター|lift|elevator/, 'lift'],
    [/空调|エアコン|air ?con\w*/, 'aircon'],
    [/自动门?锁|オートロック|auto-?lock/, 'autolock'],
    [/免费?网络?|ネット無料|wi-?fi/, 'net'],
    [/[免无]礼金|礼金なし|no key money/, 'nokey'],
    [/带?家具(?:付き)?|furnished/, 'furnished'],
  ]
  for (const [re, v] of things) take(re, 'extra', () => (next.extras = add(next.extras, v)))
  for (const word of s.split(/\s+|(?<=区|市|线|線)/).filter((x) => x.length > 1)) {
    const hit = search(word, 'ja', 1)[0],
      same = (n: string) => foldText(n).includes(foldText(word.replace(/附近|周边|的|沿线|沿線/g, '')))
    if (hit?.kind === 'area' && same(world().areas[hit.id]!.name)) {
      next.areas = add(next.areas, world().areas[hit.id]!.name)
      found.add('area')
    } else if (hit?.kind === 'line' && /线|線|line/.test(word)) {
      next.lines = add(next.lines, world().lines[hit.id]!)
      found.add('line')
    }
  }
  return found.size ? { next, found: [...found] } : undefined
}
