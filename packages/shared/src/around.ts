import type { Lang, Property } from './domain.js'
import { commute } from './rentalMath.js'
import { pick } from './finderText.js'

export const placeKinds = [
  'convenience',
  'supermarket',
  'pharmacy',
  'laundry',
  'hospital',
  'police',
] as const
export type PlaceKind = (typeof placeKinds)[number]
export type NearPlace = {
  kind: PlaceKind
  name: string
  lat: number
  lng: number
  walkMin: number
  allDay?: boolean
}
/** Depth bands on the official map: 0 is no flooding drawn at this point. */
export type FloodBand = 0 | 1 | 2 | 3 | 4 | 5 | 6
export type Around = { places: NearPlace[]; flood?: FloodBand }

export const floodSource = 'https://disaportal.gsi.go.jp/'
export function floodText(band: FloodBand | undefined, lang: Lang) {
  const l = pick(lang)
  if (band === undefined)
    return {
      level: 'unknown',
      title: l('水灾风险这次没查到', '浸水想定を取得できませんでした', 'Flood data unavailable'),
      body: l(
        '可以在官方灾害地图上按地址查。',
        '公式ハザードマップで住所から確認できます。',
        'Check the address on the official hazard map.',
      ),
    } as const
  if (band === 0)
    return {
      level: 'low',
      title: l('官方水灾地图上，这里没有画淹水', '洪水浸水想定区域の外', 'Outside the mapped flood area'),
      body: l(
        '指河流泛滥的最坏情况。暴雨时低洼路段仍可能积水。',
        '河川氾濫の想定最大規模です。内水氾濫は別に確認してください。',
        'Worst-case river flooding. Streets can still flood in heavy rain.',
      ),
    } as const
  const list = {
    1: [
      l('最坏时淹到脚踝或膝盖，不到半米', '最大0.5m未満（床下程度）', 'Up to 0.5 m, below knee height'),
      l(
        '一楼的鞋柜和电器要垫高。',
        '1階は家電や靴の置き場所に注意。',
        'Keep things off the floor on level 1.',
      ),
    ],
    2: [
      l('最坏时可能淹到一楼，0.5 到 3 米', '最大0.5〜3m（1階が浸水）', 'Level 1 may flood, 0.5–3 m'),
      l(
        '尽量选二楼以上，先记住附近的避难所。',
        '2階以上がおすすめ。避難所も確認しましょう。',
        'Prefer level 2 or higher and know your shelter.',
      ),
    ],
    3: [
      l('最坏时可能淹到二楼，3 到 5 米', '最大3〜5m（2階まで浸水）', 'Level 2 may flood, 3–5 m'),
      l(
        '选三楼以上，收到避难通知要提前走。',
        '3階以上がおすすめ。早めの避難が必要です。',
        'Prefer level 3 or higher and leave early.',
      ),
    ],
    4: [
      l('最坏时可能淹到三四楼，5 到 10 米', '最大5〜10m（3〜4階まで浸水）', 'Levels 3–4 may flood, 5–10 m'),
      l(
        '遇到大洪水必须提前离开这一带。',
        '大規模氾濫時は早期の立ち退き避難が必要です。',
        'Evacuate the area early in a major flood.',
      ),
    ],
    5: [
      l('最坏时超过 10 米', '最大10m以上', 'Over 10 m'),
      l('遇到大洪水必须提前离开这一带。', '早期の立ち退き避難が必要です。', 'Evacuate the area early.'),
    ],
    6: [
      l('最坏时超过 20 米', '最大20m以上', 'Over 20 m'),
      l('遇到大洪水必须提前离开这一带。', '早期の立ち退き避難が必要です。', 'Evacuate the area early.'),
    ],
  }[band]
  return { level: band < 2 ? 'mid' : 'high', title: list[0]!, body: list[1]! } as const
}
export const kindText = (k: PlaceKind, lang: Lang) => {
  const l = pick(lang)
  return {
    convenience: l('便利店', 'コンビニ', 'Convenience store'),
    supermarket: l('超市', 'スーパー', 'Supermarket'),
    pharmacy: l('药妆店、药房', 'ドラッグストア・薬局', 'Pharmacy'),
    laundry: l('洗衣店', 'ランドリー', 'Laundry'),
    hospital: l('医院', '病院', 'Hospital'),
    police: l('派出所', '交番・警察署', 'Police box'),
  }[k]
}
/** What the walk home looks like, from things that can be counted. It never calls an area "safe". */
export function nightText(a: Around, lang: Lang) {
  const l = pick(lang)
  const near = (k: PlaceKind) => a.places.filter((p) => p.kind === k)
  const police = near('police')[0],
    open = near('convenience').filter((p) => p.walkMin <= 5).length
  return [
    police
      ? l(
          '最近的派出所走 ' + police.walkMin + ' 分钟',
          '最寄りの交番まで徒歩' + police.walkMin + '分',
          'Nearest police box: ' + police.walkMin + ' min walk',
        )
      : l('走 20 分钟内没有派出所', '徒歩20分以内に交番なし', 'No police box within 20 min'),
    open
      ? l(
          '5 分钟内有 ' + open + ' 家便利店，晚上多半亮着灯',
          '徒歩5分以内にコンビニ' + open + '店',
          open + ' convenience store(s) within 5 min, usually lit at night',
        )
      : l(
          '5 分钟内没有便利店，晚上可能偏暗',
          '徒歩5分以内にコンビニなし',
          'No convenience store within 5 min, so it may be dark',
        ),
    l(
      '签约前晚上自己走一遍从车站回家的路。',
      '契約前に夜の帰り道を歩いてみましょう。',
      'Walk the route from the station after dark before you sign.',
    ),
  ]
}
const median = (n: number[]) => {
  const s = [...n].sort((a, b) => a - b),
    m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}
export const MIN_COMPARABLE = 5
/** Against homes with a similar size within 3 km. Too few of them means no answer. */
export function rentLevel(p: Property, all: readonly Property[]) {
  const like = all.filter(
    (x) =>
      x.id !== p.id && Math.abs(x.sizeSqm - p.sizeSqm) <= p.sizeSqm * 0.25 && commute(x, p).meters <= 3000,
  )
  if (like.length < MIN_COMPARABLE) return undefined
  const typical = Math.round(median(like.map((x) => x.monthly)) / 100) * 100
  return { typical, diff: p.monthly - typical, count: like.length }
}
export function rentLevelText(r: NonNullable<ReturnType<typeof rentLevel>>, lang: Lang) {
  const l = pick(lang),
    n = Math.abs(r.diff).toLocaleString('en-US')
  const based = l(
    '和 3 公里内 ' + r.count + ' 套大小差不多的房比',
    '3km圏内・同程度の広さ' + r.count + '件との比較',
    'Compared with ' + r.count + ' similar homes within 3 km',
  )
  return {
    title:
      Math.abs(r.diff) < 1500
        ? l('和这一带差不多', '周辺相場並み', 'About typical for the area')
        : r.diff < 0
          ? l('比这一带便宜 ' + n + ' 日元', '周辺より ' + n + '円 安い', '¥' + n + ' below typical')
          : l('比这一带贵 ' + n + ' 日元', '周辺より ' + n + '円 高い', '¥' + n + ' above typical'),
    based,
  }
}
