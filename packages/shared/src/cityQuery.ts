import type { Calm, Near, Changes } from './cityWords.js'
import { hans } from './cityWords.js'
import type { Build, Extra, Face, LayoutKind, View } from './cityStock.js'
import type { Tag } from './domain.js'
import {
  finderPreferences,
  preferenceCount,
  withDestinations,
  type Preferences,
  type TripRule,
} from './preferences.js'

type Resolver = {
  destination: (q: string) => Pick<Dest, 'lat' | 'lng' | 'name'> | undefined
  region: (q: string) => { kind: 'area' | 'line'; name: string } | undefined
}
export type Dest = { name: string; lat: number; lng: number; max: number; changes: Changes }
/** 0 shows only full matches, 1 lets a home be a little off, 2 is generous. */
export type Slack = 0 | 1 | 2
export type Want = {
  areas: string[]
  lines: string[]
  stops: string[]
  dests: Dest[]
  walk?: number
  budget?: number
  least?: number
  layouts: LayoutKind[]
  sqm?: number
  builds: Build[]
  age?: number
  floor?: number
  faces: Face[]
  views: View[]
  near: Near[]
  calm: Calm[]
  extras: Extra[]
  /** Conditions that may not bend. */
  must: Facet[]
  slack: Slack
}
export const facets = [
  'area',
  'line',
  'stop',
  'trip',
  'walk',
  'budget',
  'layout',
  'sqm',
  'build',
  'age',
  'floor',
  'face',
  'view',
  'near',
  'calm',
  'extra',
] as const
export type Facet = (typeof facets)[number]
export const bit = (f: Facet) => 1 << facets.indexOf(f)
export const nothing: Want = {
  areas: [],
  lines: [],
  stops: [],
  dests: [],
  layouts: [],
  builds: [],
  faces: [],
  views: [],
  near: [],
  calm: [],
  extras: [],
  must: [],
  slack: 1,
}
const number = (s: string) => {
  const cn = '零一二三四五六七八九十'.indexOf(s)
  return cn >= 0 ? cn : Number(s)
}
const N = '([\\d.]+|[一二三四五六七八九十])'
/** Reads a sentence such as "7万以内 钢筋混凝土 到新宿30分钟直达". Returns nothing when no condition was understood. */
export function readSentence(
  raw: string,
  w: Want,
  lookup: Resolver,
): { next: Want; found: Facet[] } | undefined {
  let s =
    ' ' +
    raw
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[，。、；;！!？?]/g, ' ') +
    ' '
  const next: Want = { ...w },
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
    s.match(
      /(?:到|去|离|通勤到?|to )\s*([^\s\d,]{1,32}(?:\s+[a-z.-]{1,32}){0,5})\s*,?\s*(\d+)\s*(?:分钟?|min\w*)/,
    ) ??
    s.match(/([^\s\d,]{1,32}?)\s*(?:まで|から)\s*(\d+)\s*分/) ??
    s.match(/(\d+)\s*(?:分钟?|min\w*)\s*(?:内|以内)?\s*(?:到|去|to )\s*([^\s\d,]{1,32}(?:\s+station)?)/) ??
    s.match(/(?:到|去|to )\s*([^\s\d,]{1,32}(?:\s+station)?)/)
  if (trip) {
    const [name, minutes] = /^\d+$/.test(trip[1]!) ? [trip[2]!, trip[1]!] : [trip[1]!, trip[2]]
    const at = lookup.destination(name)
    if (at) {
      const title = at.name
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
    const hit = lookup.region(word)
    if (hit?.kind === 'area') {
      next.areas = add(next.areas, hit.name)
      found.add('area')
    } else if (hit?.kind === 'line') {
      next.lines = add(next.lines, hit.name)
      found.add('line')
    }
  }
  return found.size ? { next, found: [...found] } : undefined
}

export function cityPreferences(w: Want): Preferences | undefined {
  const tags: Tag[] = []
  const extraTag = {
    bath: 'separateBath',
    pets: 'petsOk',
    lift: 'elevator',
    autolock: 'autoLock',
    net: 'freeInternet',
    nokey: 'noKeyMoney',
    furnished: 'furnished',
  } as const
  const extras: Want['extras'] = []
  const near = new Set(w.near)
  for (const k of w.extras) {
    if (k === 'market' || k === 'store') near.add(k)
    else if (k in extraTag) tags.push(extraTag[k as keyof typeof extraTag])
    else extras.push(k)
  }
  const trips = w.dests.map(({ name, lat, lng, max, changes }, i): TripRule => ({
    target: { id: 'city-' + i, name, lat, lng },
    commute: max,
    changes: changes === 3 ? undefined : changes,
  }))
  const f = withDestinations(
    {
      areas: w.areas.map(hans),
      lines: w.lines,
      stops: w.stops,
      walk: w.walk,
      monthly: w.budget,
      least: w.least,
      layouts: w.layouts,
      size: w.sqm,
      builds: w.builds,
      age: w.age,
      floor: w.floor,
      faces: w.faces,
      views: w.views,
      near: [...near],
      calm: w.calm,
      extras,
      tags,
    },
    trips,
  )
  return preferenceCount(f) ? finderPreferences.safeParse(f).data : undefined
}
