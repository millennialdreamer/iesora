import { knownInitial, rankHomes, type AtlasBudget } from './atlasBudget.js'
import { localized, type Lang, type Property, type School, type Station, type Tag } from './domain.js'
import { enums } from './enums.js'
import { commute, layouts } from './rentalMath.js'
import { railNet, schoolTrip } from './rail.js'
import { findPlaces, foldText, samePlace } from './placeNames.js'

export const DAY = 86400000
/** Listings not reconfirmed for this long sink below fresher ones. */
export const STALE_DAYS = 7
export type LatLng = { lat: number; lng: number }
export type Destination = LatLng & { id: string; nameJa: string }
export type HomeFilter = {
  q?: string
  area?: string
  agentId?: string
  stationIds?: string[]
  schools?: Destination[]
  layouts?: string[]
  tags?: Tag[]
  /** Nice to have: changes the order, never hides a home. */
  prefer?: Tag[]
  /** Tags required by the renter's own situation, kept apart from the ones they picked. */
  need?: Tag[]
  rentMin?: number
  rentMax?: number
  sizeMin?: number
  sizeMax?: number
  walkMax?: number
  tripMax?: number
  transferMax?: number
  moveIn?: string
  freshDays?: number
  saveMin?: number
  poly?: LatLng[]
  mode?: string
  sort?: string
}
const num = (v: string | null | undefined) => {
  if (!v?.trim()) return undefined
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}
const csv = (v: string | null | undefined) => v?.split(',').filter(Boolean) ?? []
const tagList = (v: string | null | undefined) =>
  csv(v).filter((x): x is Tag => (enums.PropertyTag as readonly string[]).includes(x))
export function readPoly(v: string | null | undefined): LatLng[] | undefined {
  const points = (v ?? '').split(';').map((p) => p.split(',').map(Number))
  if (points.length < 3 || points.length > 60) return undefined
  if (points.some((p) => p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]!) > 90))
    return undefined
  return points.map(([lat, lng]) => ({ lat: lat!, lng: lng! }))
}
export const polyString = (points: LatLng[]) =>
  points.map((p) => p.lat.toFixed(4) + ',' + p.lng.toFixed(4)).join(';')
export function insidePoly(p: LatLng, poly: LatLng[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!,
      b = poly[j]!
    if (
      a.lat > p.lat !== b.lat > p.lat &&
      p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng
    )
      inside = !inside
  }
  return inside
}
/** Any Tokyo station can be a destination, even when no listing is next to it. */
export function railStop(name: string | null | undefined): Destination | undefined {
  const s = name ? railNet().stops.find((x) => x.ja === name) : undefined
  return s && { id: 'rail:' + s.ja, nameJa: s.ja, lat: s.lat, lng: s.lng }
}
export function findStops(q: string, limit = 6) {
  const list = railNet().stops.map((s) => ({
    ...s,
    nameJa: s.ja,
    nameZh: s.ja,
    nameKana: '',
    nameEn: s.en,
    aliases: [],
  }))
  return findPlaces(list, q).slice(0, limit)
}
/** Reads the address bar or a plain query object. Unknown or malformed values are ignored. */
export function readFilter(
  p: { get(key: string): string | null },
  schools: School[],
  routeSchool?: string,
): HomeFilter {
  const ids = [routeSchool ?? p.get('schoolId'), p.get('school2')]
  const stop = railStop(p.get('to'))
  return {
    q: p.get('q') ?? undefined,
    area: p.get('area') ?? undefined,
    agentId: p.get('agentId') || undefined,
    stationIds: csv(p.get('stationId')),
    schools: [...ids.flatMap((id) => schools.filter((s) => s.id === id)), ...(stop ? [stop] : [])].slice(
      0,
      2,
    ),
    layouts: csv(p.get('layouts')),
    tags: tagList(p.get('tags')),
    prefer: tagList(p.get('prefer')),
    need: tagList(p.get('need')),
    rentMin: num(p.get('rentMin')),
    rentMax: num(p.get('rentMax')),
    sizeMin: num(p.get('sizeMin')),
    sizeMax: num(p.get('sizeMax')),
    walkMax: num(p.get('walkMax')),
    tripMax: num(p.get('tripMax')),
    transferMax: num(p.get('transferMax')),
    moveIn: /^\d{4}-\d\d-\d\d$/.test(p.get('moveIn') ?? '') ? p.get('moveIn')! : undefined,
    freshDays: num(p.get('freshDays')),
    saveMin: num(p.get('saveMin')),
    poly: readPoly(p.get('poly')),
    mode: p.get('mode') ?? undefined,
    sort: p.get('sort') ?? undefined,
  }
}
type Row = Property
const near = (p: LatLng & { firstSchoolId: string | null }, s: LatLng & { id: string }) =>
  p.firstSchoolId === s.id || commute(p, s).meters <= 5000
export { near as nearSchool }
export const confirmedDays = (p: Pick<Property, 'availabilityConfirmedAt'>, now = Date.now()) =>
  Math.max(0, Math.floor((now - Date.parse(p.availabilityConfirmedAt)) / DAY))
function text(p: Row, q: string) {
  const plain = foldText(q)
  return (
    !plain ||
    [p.title, p.city, p.prefecture, p.addressPublic, p.layout].some(
      (v) => v && foldText(v).includes(plain),
    ) ||
    p.stations.some(
      (s) => samePlace(s.station, q) || s.station.lines.some((l) => foldText(l).includes(plain)),
    ) ||
    !!(p.firstSchool && samePlace(p.firstSchool, q))
  )
}
/** The one place where search conditions are applied. The API, web, mobile and the public demo all call it. */
export function matchHomes<T extends Row>(rows: readonly T[], f: HomeFilter, now = Date.now()): T[] {
  const [school, second] = f.schools ?? []
  const required = [...(f.tags ?? []), ...(f.need ?? [])]
  const area = foldText(f.area ?? '')
  const found = rows.flatMap((p) => {
    if (f.agentId && p.agentId !== f.agentId) return []
    if (f.layouts?.length && !f.layouts.includes(p.layout)) return []
    if (!required.every((t) => p.tags.includes(t))) return []
    if (p.sizeSqm < (f.sizeMin ?? 0) || p.sizeSqm > (f.sizeMax ?? Infinity)) return []
    if (p.monthly < (f.rentMin ?? 0) || p.monthly > (f.rentMax ?? Infinity)) return []
    if (
      (f.stationIds?.length || f.walkMax !== undefined) &&
      !p.stations.some(
        (s) =>
          (!f.stationIds?.length || f.stationIds.includes(s.stationId)) &&
          s.walkMin <= (f.walkMax ?? Infinity),
      )
    )
      return []
    if (f.moveIn && p.availableFrom && p.availableFrom.slice(0, 10) > f.moveIn) return []
    if (f.freshDays !== undefined && confirmedDays(p, now) > f.freshDays) return []
    if (f.saveMin && (p.savings ?? 0) < f.saveMin) return []
    if (f.poly && !insidePoly(p, f.poly)) return []
    if (area && ![p.city, p.prefecture, p.addressPublic].some((v) => foldText(v).includes(area))) return []
    if (f.q && !text(p, f.q)) return []
    if (!school) return [p]
    const limited = f.tripMax !== undefined || f.transferMax !== undefined
    if (!limited && f.mode !== 'all' && !near(p, school)) return []
    const trips = [school, second].flatMap((s) => (s ? [schoolTrip(p, s)] : []))
    if (
      trips.some(
        (t) =>
          t.minutes > (f.tripMax ?? Infinity) || (t.rail?.transfers ?? 0) > (f.transferMax ?? Infinity),
      )
    )
      return []
    return [{ ...p, commute: commute(p, school), trip: trips[0], trip2: trips[1] }]
  })
  const wish = (p: T) => (f.prefer ?? []).filter((t) => p.tags.includes(t)).length
  const old = (p: T) => Number(confirmedDays(p, now) > STALE_DAYS)
  const minutes = (p: T) => (p.trip?.minutes ?? 0) + (p.trip2?.minutes ?? 0)
  const order: Record<string, (a: T, b: T) => number> = {
    rentAsc: (a, b) => a.monthly - b.monthly,
    walkAsc: (a, b) => a.walkMin - b.walkMin,
    tripAsc: (a, b) => minutes(a) - minutes(b),
    yearAsc: (a, b) => (a.yearAverage ?? Infinity) - (b.yearAverage ?? Infinity),
    newest: (a, b) => Date.parse(b.publishedAt ?? b.createdAt) - Date.parse(a.publishedAt ?? a.createdAt),
  }
  const chosen = order[f.sort ?? '']
  return found.sort(
    chosen ?? ((a, b) => wish(b) - wish(a) || old(a) - old(b) || (school ? minutes(a) - minutes(b) : 0)),
  )
}
/** Filter plus the move-in budget and map limits, as shown on the result page. */
export function countHomes(rows: readonly Row[], f: HomeFilter, budget: AtlasBudget = {}) {
  const r = rankHomes(matchHomes(rows, f), budget)
  return { all: r.visible.length, fit: r.fit.length }
}
export type Relaxation = {
  key: string
  value: string
  from: string
  add: number
  tag?: Tag
  /** A second condition that has to go as well, used only when no single change helps. */
  also?: { key: string; value: string; tag?: Tag }
}
/** What to loosen, best first. Every number is counted, never guessed. */
export function relaxations(
  rows: readonly Row[],
  p: URLSearchParams,
  schools: School[],
  readBudget: (p: URLSearchParams) => AtlasBudget,
  routeSchool?: string,
): Relaxation[] {
  const count = (q: URLSearchParams) =>
    countHomes(rows, readFilter(q, schools, routeSchool), readBudget(q)).fit
  const base = count(p),
    out: Relaxation[] = []
  const attempt = (key: string, value: string, tag?: Tag) => {
    const next = new URLSearchParams(p)
    if (value) next.set(key, value)
    else next.delete(key)
    const add = count(next) - base
    if (add > 0) out.push({ key, value, from: p.get(key) ?? '', add, tag })
    return add > 0
  }
  const steps: Record<string, number[]> = {
    walkMax: [5, 10],
    tripMax: [10, 20],
    campusMax: [10, 20],
    transferMax: [1],
    rentMax: [3000, 5000, 10000, 20000],
    initialMax: [10000, 30000, 50000, 100000],
    sizeMin: [-3, -5, -10],
  }
  for (const [key, list] of Object.entries(steps)) {
    const now = num(p.get(key))
    if (now === undefined) continue
    if (!list.some((d) => now + d > 0 && attempt(key, String(now + d)))) attempt(key, '')
  }
  for (const key of ['tags', 'need'] as const) {
    const list = tagList(p.get(key))
    if (key === 'need') continue // the renter's own situation is not something to argue with
    for (const tag of list) attempt(key, list.filter((t) => t !== tag).join(','), tag)
  }
  for (const key of [
    'layouts',
    'area',
    'q',
    'poly',
    'box',
    'moveIn',
    'freshDays',
    'saveMin',
    'school2',
    'rentMin',
    'sizeMax',
    'stationId',
    'to',
  ])
    if (p.get(key)) attempt(key, '')
  if (!out.length && base === 0) {
    const drops = [
      ...tagList(p.get('tags')).map((tag) => ({ key: 'tags', value: '', tag })),
      ...[...p.keys()]
        .filter(
          (key) =>
            key in steps ||
            ['layouts', 'area', 'q', 'poly', 'box', 'moveIn', 'freshDays', 'saveMin', 'stationId'].includes(
              key,
            ),
        )
        .map((key) => ({ key, value: '', tag: undefined })),
    ]
    for (const [i, a] of drops.entries())
      for (const b of drops.slice(i + 1)) {
        const next = new URLSearchParams(p)
        const tagsLeft = tagList(p.get('tags')).filter((t) => t !== a.tag && t !== b.tag)
        for (const x of [a, b]) next.delete(x.key)
        if ((a.tag || b.tag) && tagsLeft.length) next.set('tags', tagsLeft.join(','))
        const add = count(next)
        const value = tagsLeft.join(',')
        if (add > 0)
          out.push({
            key: a.key,
            value: a.tag ? value : '',
            from: p.get(a.key) ?? '',
            add,
            tag: a.tag,
            also: { key: b.key, value: b.tag ? value : '', tag: b.tag },
          })
      }
  }
  return out.sort((a, b) => b.add - a.add)
}

export type Profile = {
  visa: 'student' | 'work' | 'other'
  overseas: boolean
  guarantor: boolean
  japanese: 0 | 1 | 2 | 3
}
/** Conditions a home must state before this renter can apply without asking first. */
export function neededTags(p: Profile): Tag[] {
  return [
    'foreignerOk',
    ...(p.visa === 'student' ? (['studentOk'] as const) : []),
    ...(p.overseas ? (['overseasScreening'] as const) : []),
    ...(!p.guarantor ? (['noGuarantor'] as const) : []),
  ]
}
export function eligibility(p: Profile, home: Pick<Property, 'tags'>) {
  const ask = neededTags(p).filter((t) => !home.tags.includes(t))
  return { ok: !ask.length, ask }
}

const digits: Record<string, number> = {
  一: 1,
  二: 2,
  两: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
}
function chinese(s: string) {
  return s
    .replace(/([一二两兩三四五六七八九])?十([一二三四五六七八九])?/g, (_, a, b) =>
      String((a ? digits[a]! : 1) * 10 + (b ? digits[b]! : 0)),
    )
    .replace(/[一二两兩三四五六七八九](?=\s*(?:万|萬|分|次|回|平|㎡|个月|月))/g, (x) => String(digits[x]))
}
const words: [Tag, RegExp][] = [
  [
    'noGuarantor',
    /(?:不要|不用|不需要?|无需?|無需?|免|没有?|沒有?)(?:日本)?(?:保证人|保證人|担保人|连带)|保証人(?:不要|なし|無し)|no guarantor/i,
  ],
  [
    'overseasScreening',
    /海外(?:审查|審査|申请|申し?込み?)|人(?:还|還)?在(?:国内|國內|海外|中国)|(?:apply|screening) from (?:abroad|overseas)|overseas/i,
  ],
  [
    'noKeyMoney',
    /(?:不要|免|无|無|零|没有?)礼金|(?:不要|免|无|零)禮金|礼金(?:なし|無し|ゼロ|0)|no key money/i,
  ],
  ['noDeposit', /(?:不要|免|无|無|零|没有?)(?:押金|敷金)|敷金(?:なし|無し|ゼロ|0)|no deposit/i],
  ['lowInitialCost', /初期(?:费用|費用)?(?:低|便宜|安い)|low (?:initial|move-in) cost/i],
  ['petsOk', /宠物|寵物|养猫|养狗|猫|犬|ペット|\bpets?\b/i],
  ['furnished', /家具|家电|家電|拎包|furnished/i],
  [
    'freeInternet',
    /(?:免费|免費|包|带|有)(?:网|宽带|wifi)|ネット無料|インターネット無料|wi-?fi|free internet/i,
  ],
  ['autoLock', /门禁|自动锁|自動鎖|オートロック|auto-?lock/i],
  ['elevator', /电梯|電梯|エレベーター|elevator|\blift\b/i],
  ['deliveryBox', /快递柜|快遞櫃|宅配(?:ボックス|柜|箱)|parcel|delivery box/i],
  ['cornerRoom', /转角|轉角|角部屋|边套|corner/i],
  ['southFacing', /朝南|南向き?|south/i],
  ['newlyBuilt', /新(?:建|房|築)|newly built/i],
  ['separateBath', /(?:干湿|浴厕|卫浴)分离|独立卫浴|バス・?トイレ別|separate bath/i],
  ['sharingOk', /合租|室友|两个人住|二人入居|ルームシェア|shar(?:e|ing)|roommate/i],
  ['womenOnly', /(?:女生|女性)(?:专用|專用|限定|公寓)|women only/i],
  ['foreignerOk', /外国人可|外國人可|foreigners? ok/i],
]
export type Wish = { patch: Record<string, string>; rest: string }
/** Turns one sentence into ordinary, visible conditions. Whatever is not understood is returned as text. */
export function parseWish(
  sentence: string,
  places: { schools: School[]; stations: Station[] },
  now = new Date(),
): Wish {
  let s = ' ' + chinese(sentence.normalize('NFKC')) + ' '
  const patch: Record<string, string> = {}
  const take = (re: RegExp, use: (m: RegExpMatchArray) => void) => {
    const m = s.match(re)
    if (!m) return false
    use(m)
    s = s.replace(m[0], ' ')
    return true
  }
  const yen = (n: string, man?: string) =>
    String(Math.round(Number(n.replaceAll(',', '')) * (man ? 10000 : 1)))
  const amount = '(?:([\\d,.]+)\\s*(万|萬|man)|[¥￥]?(\\d{2,3},?\\d{3}))\\s*(?:日元|日圓|円|yen|jpy)?'
  const upto = '(?:以内|以下|之内|内|まで|上限|封顶)?'
  take(
    new RegExp(
      '(?:入住(?:费用?|总额|预算)?|初期(?:费用|費用)?|搬进去|move-?in(?: cost)?)[^\\d]{0,8}' +
        amount +
        upto,
      'i',
    ),
    (m) => {
      patch.initialMax = yen(m[1] ?? m[3]!, m[2])
    },
  )
  take(
    new RegExp(
      '(?:月付|月租|房租|租金|月支出|预算|家賃|賃料|rent|budget|under|below|每月|一个月)[^\\d]{0,8}' +
        amount +
        upto,
      'i',
    ),
    (m) => {
      patch.rentMax = yen(m[1] ?? m[3]!, m[2])
    },
  ) ||
    take(/([\d,.]+)\s*(万|萬)\s*(?:日元|円)?(?:以内|以下|之内|内|まで|左右)?/, (m) => {
      patch.rentMax = yen(m[1]!, m[2])
    }) ||
    take(/[¥￥]?\s*(\d{2,3},?\d{3})\s*(?:日元|円|yen)?(?:以内|以下|之内|まで)?/i, (m) => {
      patch.rentMax = yen(m[1]!)
    })
  take(
    /(?:不|免|零|無|0\s*次?)(?:用|要|需)?(?:换乘|換乘|转车|轉車|倒车)|直达|直達|(?:乗り?換え?)(?:なし|無し|不要)|no transfers?|direct train/i,
    () => {
      patch.transferMax = '0'
    },
  ) ||
    take(
      /(?:最多|至多)?(?:换乘?|換乘|转车?|乗り?換え?)\s*(\d)\s*(?:次|回)(?:以内|まで)?|(?:max(?:imum)?|up to)?\s*(\d) transfers?/i,
      (m) => {
        patch.transferMax = m[1] ?? m[2]!
      },
    )
  take(
    /(?:离|離|距离?)?(?:车站|車站|地铁站?|駅|station)[^\d,，。]{0,8}(\d{1,2})\s*(?:分钟?|分鐘|min(?:ute)?s?)(?:以内|之内|内|まで)?|(\d{1,2})\s*min(?:ute)?s? (?:walk )?(?:to|from) (?:the )?station/i,
    (m) => {
      patch.walkMax = m[1] ?? m[2]!
    },
  )
  take(
    /(?:步行|走路|走|徒歩)(?:到学校|去学校|上学|通学)?\s*(\d{1,2})\s*(?:分钟?|分鐘|分)(?:以内|之内|内|まで)?/,
    (m) => {
      patch[/学/.test(m[0]) ? 'campusMax' : 'walkMax'] = m[1]!
    },
  )
  take(
    /(?:(?:通学|通勤|到校|上学|坐车|电车|電車|门到门|commute)[^\d,，。]{0,6})?(\d{1,3})\s*(?:分钟?|分鐘|min(?:ute)?s?)(?:以内|之内|内|まで)?(?:到校|到学校|上学|通学)?/i,
    (m) => {
      patch.tripMax = m[1]!
    },
  )
  const sizes: string[] = []
  while (take(/\b([1-3](?:LDK|DK|K|R))(?![A-Za-z])/i, (m) => sizes.push(m[1]!.toUpperCase())));
  if (take(/一室一厅|一室一廳/, () => {})) sizes.push('1LDK', '1DK')
  if (take(/单间|單間|开间|ワンルーム|studio/i, () => {})) sizes.push('1R', '1K')
  if (take(/两室一厅|2室一厅/, () => {})) sizes.push('2LDK', '2DK')
  const layout = [...new Set(sizes)].filter((x) => (layouts as readonly string[]).includes(x))
  if (layout.length) patch.layouts = layout.join(',')
  take(/(\d{2,3})\s*(?:平米?|平方米?|㎡|m2|sqm)(?:以上|起|\+)?/i, (m) => {
    patch.sizeMin = m[1]!
  })
  const today = new Date(+now + 9 * 3600000).toISOString().slice(0, 10)
  take(/(?:马上|立刻|立即|现在就?|即)(?:能|可)?(?:入住|搬)|即入居可?|move in now/i, () => {
    patch.moveIn = today
  }) ||
    take(
      /(\d{1,2})\s*月\s*(?:(\d{1,2})\s*(?:日|号|號))?\s*(?:后|後|以后|左右|前)?\s*(?:能|可)?(?:入住|搬家?|入居)?/,
      (m) => {
        const mm = Number(m[1]),
          dd = Number(m[2] ?? 1)
        if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return
        const year = Number(today.slice(0, 4))
        const make = (y: number) =>
          y + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0')
        patch.moveIn = make(year) < today ? make(year + 1) : make(year)
      },
    )
  const tags = words.filter(([, re]) => take(re, () => {})).map(([tag]) => tag)
  if (tags.length) patch.tags = tags.join(',')
  take(/最便宜|租金低|cheapest|安い順/i, () => {
    patch.sort = 'rentAsc'
  }) ||
    take(/离学校最近|通学最快|最快到校|closest to (?:school|campus)/i, () => {
      patch.sort = 'tripAsc'
    })
  // Longest name first, so 西早稻田 is not read as 早稻田.
  const names = [
    ...places.schools.map((x) => ({ key: 'schoolId', x: x as School | Station })),
    ...places.stations.map((x) => ({ key: 'stationId', x: x as School | Station })),
  ].flatMap(({ key, x }) =>
    [x.nameZh, x.nameJa, 'nameEn' in x ? x.nameEn : null, ...x.aliases]
      .filter((n): n is string => !!n && n.length > 1)
      .map((n) => ({ key, id: x.id, n: foldText(n) })),
  )
  const station = /站|駅|station/i
  names.sort((a, b) => b.n.length - a.n.length)
  let folded = foldText(s)
  for (const { key, id, n } of names) {
    const at = folded.indexOf(n)
    if (at < 0) continue
    const explicit = station.test(folded.slice(at + n.length, at + n.length + 2))
    const key2 = explicit ? 'stationId' : key
    const real =
      explicit && key === 'schoolId' ? names.find((o) => o.key === 'stationId' && o.n === n)?.id : id
    if (!real) continue
    if (patch[key2] && key2 === 'schoolId') {
      if (!patch.school2 && patch.schoolId !== real) patch.school2 = real
    } else if (patch[key2]) {
      if (!patch[key2].split(',').includes(real)) patch[key2] += ',' + real
    } else if (key2 === 'schoolId' || !patch.schoolId || explicit) patch[key2] = real
    folded = folded.slice(0, at) + '|' + folded.slice(at + n.length)
  }
  const area = folded.match(/([\u4e00-\u9fff]{2,4}[区市])/)
  if (area && !/市区|地区|学区|校区/.test(area[1]!)) {
    patch.area = area[1]!
    folded = folded.replace(area[1]!, '|')
  }
  if (!patch.stationId && !patch.schoolId) {
    const stop = railNet()
      .stops.map((x) => ({ ja: x.ja, n: foldText(x.ja) }))
      .filter(
        (x) =>
          x.n.length > 1 && new RegExp(x.n + '(?:站|駅)|^' + x.n + '$|(?:到|去)' + x.n).test(folded.trim()),
      )
      .sort((a, b) => b.n.length - a.n.length)[0]
    if (stop) {
      patch.to = stop.ja
      patch.tripMax ??= patch.walkMax ?? '30'
      delete patch.walkMax
      folded = folded.replace(stop.n, '|')
    }
  }
  if (!patch.schoolId && !patch.to) {
    delete patch.campusMax
    if (patch.tripMax && patch.stationId && !patch.walkMax)
      patch.walkMax = String(Math.min(60, Number(patch.tripMax)))
    delete patch.tripMax
    delete patch.transferMax
  }
  const rest = folded
    .replace(
      /まで|附近|周边|周邊|旁边|近く|周辺|想找|我想|找|要|的|房子|公寓|房|租|住|最好|能|可以|有|和|在|到|离|上学|通学|通勤|车站|站|駅|\b(?:with|and|in|the|a|for|near|around)\b|物件|部屋|で|の|が|に|を|、/gi,
      ' ',
    )
    .replace(/[\s|,，。.;；!！?？]+/g, ' ')
    .trim()
  return { patch, rest: Object.keys(patch).length ? rest : sentence.trim() }
}
export function placeLabel(id: string | null, list: (School | Station)[], lang: Lang) {
  return (id ?? '')
    .split(',')
    .flatMap((x) => list.filter((p) => p.id === x))
    .map((p) => localized(p, lang))
    .join(' · ')
}
export { knownInitial as moveInTotal }
