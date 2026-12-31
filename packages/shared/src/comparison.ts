import { localized, stopOf, yen, type Lang, type Property, type School } from './domain.js'
import { knownInitial } from './atlasBudget.js'
import { commute } from './validation.js'

type Home = Pick<
  Property,
  | 'title'
  | 'lat'
  | 'lng'
  | 'layout'
  | 'sizeSqm'
  | 'monthly'
  | 'initialTotal'
  | 'unconfirmedCount'
  | 'nearestStation'
  | 'walkMin'
> &
  Partial<Pick<Property, 'stations'>>
const line = (value: string) => value.replace(/\s+/g, ' ').trim()
const labels = (lang: Lang) => (zh: string, ja: string, en: string) =>
  lang === 'zh' ? zh : lang === 'ja' ? ja : en
export function compareDifferences(items: Home[], school: School | undefined, lang: Lang) {
  const first = items[0]
  if (!first) return []
  const t = labels(lang)
  const diff = (amount: number, unit: 'rent' | 'initial' | 'walk') => {
    const more = amount > 0,
      equal = amount === 0
    const cost = yen(Math.abs(amount))
    if (unit === 'walk') {
      const d = Math.abs(amount)
      return equal
        ? t('到校时间相同', '通学時間は同じ', 'same estimated walk')
        : t(
            '到校约' + (more ? '多' : '少') + '走 ' + d + ' 分钟',
            '通学は約' + d + '分' + (more ? '長い' : '短い'),
            '~' + d + ' min ' + (more ? 'longer' : 'shorter') + ' walk',
          )
    }
    if (unit === 'initial')
      return equal
        ? t('入住费相同', '初期費用は同じ', 'same move-in cost')
        : t(
            '入住' + (more ? '多' : '少') + '准备 ' + cost,
            '初期費用が' + cost + (more ? '高い' : '安い'),
            cost + (more ? ' more' : ' less') + ' up front',
          )
    return equal
      ? t('月支出相同', '月額は同じ', 'same monthly cost')
      : t(
          '每月' + (more ? '多' : '少') + '付 ' + cost,
          '月額が' + cost + (more ? '高い' : '安い'),
          cost + (more ? ' more' : ' less') + ' monthly',
        )
  }
  return items.slice(1, 3).map((p) => {
    const a = knownInitial(first),
      b = knownInitial(p)
    const changes = [diff(first.monthly - p.monthly, 'rent')]
    if (a !== undefined && b !== undefined) changes.push(diff(a - b, 'initial'))
    else changes.push(t('入住费待确认', '初期費用は未確認', 'move-in charges pending'))
    if (school) changes.push(diff(commute(first, school).walkMin - commute(p, school).walkMin, 'walk'))
    const title = line(first.title),
      other = line(p.title)
    const name = t(
      title + '比' + other + '，',
      title + 'は' + other + 'より、',
      title + ' vs ' + other + ' · ',
    )
    return name + changes.join(t('，', '、', ', ')) + t('。', '。', '.')
  })
}
// Deliberately enumerate the public fields instead of serializing the listing.
export function comparisonText(items: Home[], school: School | undefined, lang: Lang) {
  const t = labels(lang)
  const month = t('月支出', '月額', 'Monthly'),
    initial = t('入住合计', '初期費用', 'Move-in')
  const lines = [
    t('住晴 · 房源对比', '住晴 · 物件比較', 'Iesora · Home comparison') +
      (school ? ' · ' + line(localized(school, lang)) : ''),
    t(
      '日元 · 月支出含管理费，入住合计含首月。',
      '円・月額は管理費込み、初期費用は初月分込み。',
      'JPY · Monthly costs include management. Move-in includes the first month.',
    ),
  ]
  for (const p of items.slice(0, 3)) {
    const total = knownInitial(p)
    lines.push('', line(p.title) + ' · ' + line(p.layout) + ' · ' + p.sizeSqm + ' m²')
    lines.push(
      month +
        ' ' +
        yen(p.monthly) +
        ' / ' +
        initial +
        ' ' +
        (total !== undefined ? yen(total) : t('待确认', '未確認', 'Pending')),
    )
    const min = school ? commute(p, school).walkMin : undefined
    lines.push(
      line(stopOf(p, lang)) +
        ' · ' +
        t(
          '到站步行 ' + p.walkMin + ' 分钟',
          '駅まで徒歩' + p.walkMin + '分',
          p.walkMin + ' min to station',
        ) +
        (min !== undefined
          ? ' / ' +
            t('到校步行估算 ' + min + ' 分钟', '学校まで徒歩約' + min + '分', '~' + min + ' min to campus')
          : ''),
    )
  }
  if (items.length > 1) lines.push('', ...compareDifferences(items, school, lang))
  lines.push(
    '',
    t(
      '仅供比较，签约前需再确认费用与空房情况。',
      '費用と空室状況は契約前に再確認してください。',
      'Confirm costs and availability before applying.',
    ),
  )
  return lines.join('\n')
}
