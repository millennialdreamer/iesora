import type { Lang, Property } from './domain.js'
import { knownInitial } from './atlasBudget.js'
import { pick, tripText } from './finderText.js'
import { featureText } from './strings.js'
import { yen } from './domain.js'

type Home = Property
export type CompareRow = {
  key: string
  label: string
  values: string[]
  /** Which columns win. Empty when nobody does, or when more or less is a matter of taste. */
  best: number[]
  same: boolean
}
/** One row per fact. The winner is marked only where a lower or higher number is plainly better. */
export function compareRows(items: Home[], lang: Lang): CompareRow[] {
  const l = pick(lang)
  const row = (
    key: string,
    label: string,
    show: (p: Home) => string,
    score?: (p: Home) => number | undefined,
  ): CompareRow => {
    const values = items.map(show)
    const same = new Set(values).size <= 1
    const scores = score ? items.map(score) : []
    const known = scores.filter((n): n is number => n !== undefined)
    const top = known.length === items.length && !same ? Math.max(...known) : undefined
    return {
      key,
      label,
      values,
      same,
      best: scores.flatMap((n, i) => (n === top && top !== undefined ? [i] : [])),
    }
  }
  const pending = l('待确认', '未確認', 'Pending')
  const minus = (n: number | undefined) => (n === undefined ? undefined : -n)
  const tag = (key: Property['tags'][number]) =>
    row(
      key,
      featureText(key, lang) ?? key,
      (p) => (p.tags.includes(key) ? l('有', 'あり', 'Yes') : l('没有', 'なし', 'No')),
      (p) => Number(p.tags.includes(key)),
    )
  const tags = [...new Set(items.flatMap((p) => p.tags))]
  return [
    row(
      'monthly',
      l('每月（含管理费）', '月額（管理費込み）', 'Monthly, all in'),
      (p) => yen(p.monthly),
      (p) => -p.monthly,
    ),
    row(
      'initial',
      l('入住合计（含首月）', '初期費用（初月込み）', 'Move-in, first month included'),
      (p) => {
        const n = knownInitial(p)
        return n === undefined ? pending : yen(n)
      },
      (p) => minus(knownInitial(p)),
    ),
    row(
      'year',
      l('住满一年，平均每月', '1年住んだ場合の月平均', 'Average month over a year'),
      (p) => (p.yearAverage === undefined ? pending : yen(p.yearAverage)),
      (p) => minus(p.yearAverage),
    ),
    ...(items.some((p) => p.trip)
      ? [
          row(
            'trip',
            l('到学校', '学校まで', 'To campus'),
            (p) => (p.trip ? tripText(p.trip, lang) : pending),
            (p) => minus(p.trip?.minutes),
          ),
        ]
      : []),
    row(
      'walk',
      l('到车站', '駅まで', 'To the station'),
      (p) => l(p.walkMin + ' 分钟', p.walkMin + '分', p.walkMin + ' min'),
      (p) => -p.walkMin,
    ),
    row(
      'size',
      l('面积', '広さ', 'Size'),
      (p) => p.sizeSqm + ' m²',
      (p) => p.sizeSqm,
    ),
    row('layout', l('户型', '間取り', 'Layout'), (p) => p.layout),
    row(
      'built',
      l('建成年份', '築年', 'Built'),
      (p) => String(p.builtYear ?? '—'),
      (p) => p.builtYear ?? undefined,
    ),
    row('floor', l('楼层', '階', 'Floor'), (p) => p.floor + ' / ' + p.totalFloors),
    row('facing', l('朝向', '向き', 'Facing'), (p) => featureText(p.orientation || '—', lang) ?? '—'),
    ...tags.map(tag),
    row('agent', l('中介', '不動産会社', 'Agency'), (p) => p.agent.company),
  ]
}
/** One plain sentence: who should take which home. */
export function compareVerdict(items: Home[], rows: CompareRow[], lang: Lang) {
  if (items.length < 2) return ''
  const l = pick(lang)
  const why: Record<string, string> = {
    year: l('最省钱', '総額が安い', 'cheapest over a year'),
    monthly: l('每月付得最少', '月額が安い', 'lowest monthly'),
    initial: l('入住时花得最少', '初期費用が安い', 'lowest move-in cost'),
    trip: l('上学最快', '通学が速い', 'shortest commute'),
    walk: l('离车站最近', '駅に近い', 'closest to a station'),
    size: l('最宽敞', '広い', 'largest'),
    built: l('最新', '新しい', 'newest'),
  }
  const parts = items.flatMap((p, i) => {
    const wins = rows
      .filter((r) => r.best.length === 1 && r.best[0] === i && why[r.key])
      .map((r) => why[r.key]!)
      .slice(0, 3)
    return wins.length
      ? [l(p.title + '：', p.title + '：', p.title + ': ') + wins.join(l('、', '・', ', '))]
      : []
  })
  return parts.length
    ? parts.join(l('。', '。', '. ')) + l('。', '。', '.')
    : l(
        '这几套各项都差不多，去看了再定。',
        '条件はほぼ同じです。内見で決めましょう。',
        'These are nearly equal. See them in person.',
      )
}
export type Visit = { at: string; ids: string[]; prices: Record<string, number> }
export const visitOf = (rows: readonly Home[], at = new Date().toISOString()): Visit => ({
  at,
  ids: rows.map((p) => p.id),
  prices: Object.fromEntries(rows.map((p) => [p.id, p.monthly])),
})
/** What changed since the last visit, limited to homes the renter would care about. */
export function visitNews(before: Visit | undefined, rows: readonly Home[]) {
  if (!before) return { fresh: [], cheaper: [] }
  return {
    fresh: rows.filter((p) => !before.ids.includes(p.id)),
    cheaper: rows.filter((p) => p.monthly < (before.prices[p.id] ?? 0)),
  }
}
export const noteMarks = [
  'quiet',
  'light',
  'water',
  'signal',
  'smell',
  'storage',
  'street',
  'neighbour',
] as const
export type NoteMark = (typeof noteMarks)[number]
export const markText = (m: NoteMark, lang: Lang) => {
  const l = pick(lang)
  return {
    quiet: l('关窗后安静', '窓を閉めると静か', 'Quiet with windows shut'),
    light: l('白天够亮', '昼は明るい', 'Bright by day'),
    water: l('水压够大', '水圧が十分', 'Good water pressure'),
    signal: l('手机有信号', '電波が入る', 'Phone signal'),
    smell: l('没有异味', '臭いなし', 'No smell'),
    storage: l('柜子够用', '収納が足りる', 'Enough storage'),
    street: l('晚上路上有灯', '夜道が明るい', 'Lit street at night'),
    neighbour: l('楼道干净', '共用部がきれい', 'Tidy shared areas'),
  }[m]
}
export function searchName(chips: { label: string }[], lang: Lang) {
  const l = pick(lang)
  return (
    chips
      .slice(0, 3)
      .map((c) => c.label)
      .join(' · ')
      .slice(0, 80) || l('全部房源', 'すべての物件', 'All homes')
  )
}
export const frequencyText = (f: 'instant' | 'daily' | 'weekly' | 'off', lang: Lang) => {
  const l = pick(lang)
  return {
    instant: l('有新房就告诉我', '新着ごと', 'As they appear'),
    daily: l('每天一次', '1日1回', 'Daily'),
    weekly: l('每周一次', '週1回', 'Weekly'),
    off: l('先不提醒', '通知しない', 'Off'),
  }[f]
}
/** Where tapping an alert leads. */
export function noticePath(n: { type: string; params: Record<string, string> }): string | undefined {
  const p = n.params
  if (n.type === 'search.new') return '/rent?' + (p.query || 'view=map')
  if (n.type === 'list.note') return '/shared/' + p.listId
  if (n.type === 'viewing.note') return '/rent/' + p.propertyId + '?note=1'
  if (n.type.startsWith('roommate.')) return '/me/roommates'
  if (n.type === 'favorite.gone') return '/me/favorites'
  return n.type.startsWith('favorite.') ? '/rent/' + p.propertyId : undefined
}
