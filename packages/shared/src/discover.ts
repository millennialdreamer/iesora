import { cityPreferences, readSentence, nothing } from './cityQuery.js'
import { geoOptions } from './filterSections.js'
import {
  finderPreferences,
  primaryDestination,
  type DestinationPin,
  type Preferences,
} from './preferences.js'
import { matchCriteria, routeTo, type FoundHome } from './matches.js'
import { landmarks, say } from './cityWords.js'
import { localized, stopOf, yen, type Lang, type Property, type School, type Station } from './domain.js'
import { pick } from './finderText.js'
import { confirmedDays, matchHomes, STALE_DAYS } from './find.js'
import { placeScore, foldText } from './placeNames.js'
import { knownInitial } from './atlasBudget.js'
import type { Catalog } from './inventory.js'

export type OrderBy = 'smart' | 'latest' | 'select'
export function choosePin(place: School | Station, lang: Lang): DestinationPin {
  return { id: place.id, name: localized(place, lang), lat: place.lat, lng: place.lng }
}
// Compare destinations together. A school whose name merely starts with 新宿 cannot outrank 新宿駅.
// A station suffix disambiguates names such as 早稻田, also a common university alias.
function rankedPins(c: Catalog, query: string, lang: Lang) {
  const raw = query.trim()
  const term = raw.replace(/(?:车站|車站|[站駅驛]|\s+station)$/i, '').trim()
  const stationOnly = term !== raw
  if (!term)
    return stationOnly
      ? []
      : c.schools.slice(0, 4).map((p) => ({ score: 1, pin: choosePin(p, lang), school: true }))
  const candidates: { score: number; pin: DestinationPin; school: boolean }[] = []
  const add = (places: (School | Station)[], school: boolean) => {
    const seen = new Set<string>()
    for (const p of places) {
      const score = placeScore(p, term)
      if (score === undefined || seen.has(p.nameJa)) continue
      seen.add(p.nameJa)
      candidates.push({ score, school, pin: choosePin(p, lang) })
    }
  }
  if (!stationOnly) add(c.schools, true)
  add(c.stations, false)
  if (!stationOnly) {
    const keyword = foldText(term)
    if (keyword)
      landmarks.forEach((p, id) => {
        if (!foldText([...p.name, p.words].join(' ')).includes(keyword)) return
        const exact = p.name.some((n) => foldText(n) === keyword)
        candidates.push({
          score: exact ? 0 : 2,
          school: false,
          pin: { id: 'landmark-' + id, name: say(p.name, lang), lat: p.lat, lng: p.lng },
        })
      })
  }
  candidates.sort((a, b) => a.score - b.score)
  const best = candidates[0]?.score ?? 4
  let schools = 0
  return candidates
    .filter(({ score, school }) => (score < 4 || best === 4) && (!school || ++schools <= 4))
    .slice(0, 8)
}
export function searchPins(c: Catalog, q: string, lang: Lang) {
  return rankedPins(c, q, lang).map(({ pin, school }) => ({ ...pin, school }))
}
export function typedSearch(c: Catalog, q: string, lang: Lang, old: Preferences): Preferences {
  const text = q.trim()
  if (!text) return primaryDestination(old)
  const first = rankedPins(c, text, lang)[0]
  if (first?.score === 0) return primaryDestination(old, first.pin)
  return sentence(c, text, lang, old) ?? { ...primaryDestination(old), text }
}
export function withTrip(home: Property, target?: DestinationPin) {
  return target ? { ...home, trip: routeTo(home, { target }) } : home
}
export type ResultHome = { home: FoundHome; gap: number; unknown: boolean; score: number; age: number }
export function discoverHomes(
  homes: Property[],
  filter: Preferences,
  saved: ReadonlySet<string>,
  order: OrderBy,
  now = Date.now(),
) {
  const f = filter
  const filtered = matchHomes(homes, {
    q: f.text,
    moveIn: f.date,
    sort: 'newest',
    mode: 'all',
  })
  const liked = new Set<string>(),
    layouts = new Set<string>()
  for (const p of homes)
    if (saved.has(p.id)) {
      liked.add(p.city)
      layouts.add(p.layout)
    }
  const match = matchCriteria(f, now)
  const rows: ResultHome[] = []
  for (const item of filtered) {
    if (f.date && !item.availableFrom) continue
    const home = match(item)
    if (!home) continue
    const age = confirmedDays(home, now)
    const initial = knownInitial(home),
      unknown = !!f.initial && initial === undefined
    if (
      order === 'select' &&
      (age > STALE_DAYS ||
        initial === undefined ||
        home.walkMin > 8 ||
        !home.tags.includes('overseasScreening'))
    )
      continue
    const gap =
      Math.max(0, home.monthly - (f.monthly ?? Infinity)) +
      Math.max(0, (initial ?? 0) - (f.initial ?? Infinity))
    const score =
      (home.routes?.reduce((sum, t) => sum + Math.min(t.minutes, 120) * 1.2, 0) ?? 0) +
      Math.min(40, age) * 1.8 +
      (age > STALE_DAYS ? 28 : 0) +
      home.walkMin * 1.4 +
      (initial === undefined ? 30 : initial / 26000) +
      home.monthly / 7000 -
      (home.tags.includes('overseasScreening') ? 7 : 0) -
      (liked.has(home.city) ? 9 : 0) -
      (layouts.has(home.layout) ? 4 : 0) -
      Math.min(32, home.sizeSqm) * 0.34 -
      (home.agent.verified ? 2 : 0)
    rows.push({ home, gap, unknown, score, age })
  }
  const fit = rows.filter((r) => r.gap === 0 && !r.unknown)
  const other = rows
    .filter((r) => r.gap > 0 || r.unknown)
    .sort((a, b) => Number(a.unknown) - Number(b.unknown) || a.gap - b.gap || a.score - b.score)
  if (order !== 'latest') {
    fit.sort((a, b) => a.score - b.score)
    // Avoid showing two nearly identical sample photos in one screenful.
    const seen: number[] = []
    for (let i = 0; i < Math.min(60, fit.length); i++) {
      let j = i
      while (
        j < Math.min(i + 24, fit.length - 1) &&
        fit[j]!.home.art &&
        seen.includes(fit[j]!.home.art % 20)
      )
        j++
      if (j > i) {
        const move = fit.splice(j, 1)
        fit.splice(i, 0, move[0]!)
      }
      seen.push(fit[i]!.home.art % 20)
      if (seen.length > 4) seen.shift()
    }
  }
  return { fit: fit.map((r) => r.home), other: other.map((r) => r.home) }
}
export function highlight(p: Property, f: Preferences, lang: Lang) {
  const l = pick(lang),
    cost = knownInitial(p)
  if (f.monthly && p.monthly > f.monthly)
    return l('月支出超出 ', '月額予算を超過 ', 'Over monthly budget by ') + yen(p.monthly - f.monthly)
  if (f.initial && cost === undefined)
    return l('入住费用待核实', '初期費用は要確認', 'Move-in costs need checking')
  if (f.initial && cost !== undefined && cost > f.initial)
    return l('入住还差 ', '初期費用の差額 ', 'Move-in gap ') + yen(cost - f.initial)
  if (f.target && p.trip)
    return l(
      '到' + f.target.name + '约 ' + p.trip.minutes + ' 分钟',
      f.target.name + 'まで約' + p.trip.minutes + '分',
      '~' + p.trip.minutes + ' min to ' + f.target.name,
    )
  if (f.initial && cost !== undefined)
    return l('入住预算还剩 ', '初期費用の余裕 ', 'Under move-in budget by ') + yen(f.initial - cost)
  if (p.tags.includes('noKeyMoney'))
    return l('免礼金，入住少一笔支出', '礼金不要、初期費用を節約', 'No key money at move-in')
  if (p.tags.includes('overseasScreening'))
    return l('人在海外也能申请', '海外から申込可', 'Apply from abroad')
  return l(
    '步行 ' + p.walkMin + ' 分钟到' + stopOf(p, lang) + '站',
    stopOf(p, lang) + '駅まで徒歩' + p.walkMin + '分',
    p.walkMin + ' min to ' + stopOf(p, lang),
  )
}
export function homeLine(p: Property, lang: Lang) {
  const l = pick(lang)
  return (
    stopOf(p, lang) +
    l('站', '駅', '') +
    '  ·  ' +
    l('步行 ' + p.walkMin + ' 分钟', '徒歩' + p.walkMin + '分', p.walkMin + ' min walk')
  )
}
export function houseTags(p: Property, lang: Lang) {
  const l = pick(lang)
  return [
    p.tags.includes('overseasScreening')
      ? l('海外审查可', '海外審査可', 'Overseas OK')
      : l('海外审查待确认', '海外審査は要確認', 'Check overseas eligibility'),
    p.tags.includes('noGuarantor') ? l('无需保证人', '保証人不要', 'No guarantor') : '',
    p.tags.includes('noKeyMoney') ? l('免礼金', '礼金なし', 'No key money') : '',
    p.tags.includes('freeInternet') ? l('网络免费', 'ネット無料', 'Free Wi-Fi') : '',
    p.tags.includes('studentOk') ? l('留学生可', '留学生可', 'Students OK') : '',
  ]
    .filter(Boolean)
    .slice(0, 3)
}
export const popularTags = [
  'studentOk',
  'noGuarantor',
  'nearStation',
  'noKeyMoney',
  'freeInternet',
  'overseasScreening',
] as const
export function reviewAge(p: Property, lang: Lang) {
  const l = pick(lang),
    days = confirmedDays(p)
  return days > STALE_DAYS
    ? l('空房待复核', '空室要確認', 'Check availability')
    : days
      ? l(days + ' 天前核实', days + '日前に確認', 'Checked ' + days + 'd ago')
      : l('今日核实', '本日確認', 'Checked today')
}
export function relatedHomes(ids: readonly string[], rows: Property[], target?: DestinationPin) {
  const byId = new Map(rows.map((p) => [p.id, p]))
  return ids.flatMap((id) => {
    const p = byId.get(id)
    return p ? [withTrip(p, target)] : []
  })
}
export const focusBounds = (p: Pick<Property, 'lat' | 'lng'>) => ({
  north: p.lat + 0.0027,
  south: p.lat - 0.0027,
  east: p.lng + 0.00245,
  west: p.lng - 0.00245,
})
export const routeSummary = (p: Property, lang: Lang) => {
  const trip = p.trip
  if (!trip) return ''
  return (
    pick(lang)('约 ' + trip.minutes + ' 分钟', '約' + trip.minutes + '分', '~' + trip.minutes + ' min') +
    ' · ' +
    (trip.rail?.legs.map((x) => x.from + ' → ' + x.to + ' (' + x.line + ')').join(' / ') ||
      pick(lang)('步行', '徒歩', 'Walk'))
  )
}

export type CostGroup = 'within' | 'near' | 'over' | 'unknown'
export function budgetGroup(
  monthly: number,
  initial: number | undefined,
  cap?: number,
  cash?: number,
): CostGroup {
  if (cash && initial === undefined) return 'unknown'
  const ratio = Math.max(cap ? monthly / cap : 0, cash ? (initial ?? 0) / cash : 0)
  return ratio <= 1 ? 'within' : ratio <= 1.1 ? 'near' : 'over'
}
export function budgetChoices(homes: Property[], f: Preferences, lang: Lang) {
  const l = pick(lang)
  const groups: Record<CostGroup, Property[]> = { within: [], near: [], over: [], unknown: [] }
  for (const p of homes) groups[budgetGroup(p.monthly, knownInitial(p), f.monthly, f.initial)].push(p)
  return [
    {
      value: undefined,
      name: l('全部', 'すべて', 'All'),
      detail: l('含预算外收藏', '予算外の保存も含む', 'Includes saved homes outside the budget'),
      rows: homes,
      color: 'rgb(51,71,66)',
    },
    {
      value: 'within',
      name: l('预算内', '予算内', 'Within budget'),
      detail: l('不超过你设的上限', '設定した上限以内', 'Meets the selected limits'),
      rows: groups.within,
      color: 'rgb(16,96,74)',
    },
    {
      value: 'near',
      name: l('略超预算', '予算に近い', 'Near budget'),
      detail: l('最多超出 10%', '超過は10%以内', 'Up to 10% over'),
      rows: groups.near,
      color: 'rgb(152,203,169)',
    },
    {
      value: 'over',
      name: l('超出预算', '予算超過', 'Over budget'),
      detail: l('至少一项超出 10%', '10%を超える項目あり', 'One or both limits exceeded by over 10%'),
      rows: groups.over,
      color: 'rgb(139,151,150)',
    },
    {
      value: 'unknown',
      name: l('费用待核实', '要確認', 'Unconfirmed'),
      detail: l('还缺部分入住费用', '初期費用の情報が不足', 'Incomplete move-in estimate'),
      rows: groups.unknown,
      color: 'rgb(185,193,196)',
    },
  ] as const
}

/** Interpret the existing city shorthand on either platform. A plain listing keyword stays a keyword. */
function sentence(c: Catalog, text: string, lang: Lang, old: Preferences): Preferences | undefined {
  const { areas, lines } = geoOptions(c, lang)
  let initial: number | undefined
  const words = text
    .normalize('NFKC')
    .replace(
      /(?:入住(?:费用?|总额|预算)?|初期(?:费用|費用)?|move-?in(?: cost)?)\s*[≤:：¥]?\s*([\d,.]+)\s*(万|萬|man)?(?:日元|円|yen)?/i,
      (_, n: string, unit: string | undefined) => {
        initial = Math.round(Number(n.replaceAll(',', '')) * (unit ? 10000 : 1))
        return ' '
      },
    )
  let pin: DestinationPin | undefined
  const parsed = readSentence(words, nothing, {
    destination(name) {
      pin = rankedPins(c, name, lang)[0]?.pin
      return pin
    },
    region(word) {
      const name = foldText(word.replace(/附近|周边|的|沿线|沿線/g, ''))
      const same = (item: { value: string; label: string }) =>
        [item.value, item.label].some((s) => foldText(s) === name)
      const area = areas.find(same)
      if (area) return { kind: 'area', name: area.value }
      const line = lines.find(same)
      if (line) return { kind: 'line', name: line.value }
      return undefined
    },
  })
  const filters = parsed && cityPreferences(parsed.next)
  const tags = [...(filters?.tags ?? [])]
  for (const [pattern, tag] of [
    [/海外审查|海外審査|apply abroad/i, 'overseasScreening'],
    [/无保证人|无需保证人|保証人不要|no guarantor/i, 'noGuarantor'],
    [/留学生可|学生歓迎|students welcome/i, 'studentOk'],
    [/免押金|敷金なし|no deposit/i, 'noDeposit'],
    [/网络免费|ネット無料|free internet/i, 'freeInternet'],
    [/近车站|駅近|near station/i, 'nearStation'],
  ] as const)
    if (pattern.test(text) && !tags.includes(tag)) tags.push(tag)
  if (!filters && !tags.length && !initial) return
  // Keep existing choices unless the sentence specifies a replacement in that field.
  const next: Preferences = { ...old, text: undefined }
  for (const [key, value] of Object.entries(filters ?? {})) {
    if (value !== undefined && (!Array.isArray(value) || value.length))
      Object.assign(next, { [key]: value })
  }
  if (filters?.layouts?.length) next.layout = undefined
  if (pin) {
    next.target = pin
    next.changes = filters?.changes
    next.moreTrips = old.moreTrips?.filter((t) => t.target.id !== pin!.id)
  }
  if (tags.length) next.tags = [...new Set([...(old.tags ?? []), ...tags])]
  if (initial) next.initial = initial
  return finderPreferences.safeParse(next).data
}
