import { samples } from '../src/experience/catalog'
import {
  cityNumber,
  discoverHomes,
  exactHomes,
  filterSections,
  finderPreferences,
  spotlightSchema,
  selectMapHomes,
  mapSpotlight,
  typedSearch,
  searchPins,
  withDestinations,
  withoutDestination,
} from '@iesora/shared'
import { describe, expect, it } from 'vitest'
import {
  bestOf,
  evaluate,
  fromHash,
  hints,
  nothing,
  ranked,
  toHash,
  type Dest,
  type Want,
} from '../src/city/want'
import { legsFrom, litEdges, reach } from '../src/city/reach'
import { include, verdicts } from '../src/city/detail'
import { readSentence, search } from '../src/city/words'
import { faces, views, world } from '../src/city/world'

const stop = (ja: string) => world().stops.find((s) => s.ja === ja)!
const to = (ja: string, max: number, changes: Dest['changes'] = 3): Dest => ({
  name: ja,
  lat: stop(ja).lat,
  lng: stop(ja).lng,
  max,
  changes,
})
const want = (w: Partial<Want>): Want => ({ ...nothing, ...w })

describe('city lights', () => {
  it('lights everything until something is asked for', () => {
    const r = evaluate(nothing)
    expect([r.lit, r.near]).toEqual([world().homes.length, 0])
  })
  it('keeps homes a little over budget glowing, fainter the further over', () => {
    const r = evaluate(want({ budget: 70000 })),
      { homes } = world()
    for (const h of homes) {
      expect(r.state[h.id]).toBe(h.monthly <= 70000 ? 2 : h.monthly <= 91000 ? 1 : 0)
    }
    const at = (n: number) => r.glow[homes.find((h) => h.monthly === n)!.id]!
    expect(at(75000)).toBeGreaterThan(at(85000))
  })
  it('keeps a wooden home glowing when only the structure is off', () => {
    const r = evaluate(want({ builds: ['rc'], budget: 90000, walk: 10 }))
    const wood = world().homes.filter((h) => h.build === 0 && h.monthly <= 90000 && h.stops[0]!.walk <= 10)
    expect(wood.length).toBeGreaterThan(20)
    for (const h of wood) expect(r.state[h.id]).toBe(1)
  })
  it('dims a home with a 30 minute commute that is over 5 minutes from the station', () => {
    const loose = evaluate(want({ dests: [to('新宿', 30)] })),
      r = evaluate(want({ dests: [to('新宿', 30)], walk: 5 }))
    let dimmed = 0
    for (const h of world().homes) {
      if (r.state[h.id] === 2) expect(h.stops.some((s) => s.walk <= 5)).toBe(true)
      if (loose.state[h.id] === 2 && h.stops.every((s) => s.walk > 5 && s.walk <= 8)) {
        expect(r.state[h.id]).toBe(1)
        dimmed++
      }
    }
    expect(dimmed).toBeGreaterThan(20)
  })
  it('asks one station to do for the walk and the trip together', () => {
    const w = want({ dests: [to('渋谷', 25, 0)], walk: 6 }),
      r = evaluate(w),
      go = reach(w.dests[0]!)
    for (const h of world().homes)
      if (r.state[h.id] === 2) {
        const s = h.stops[r.via[h.id]!]!
        expect(s.walk).toBeLessThanOrEqual(6)
        const ride = Math.round(s.walk + go.minutes[0]![s.stop]!)
        // A home close enough to walk all the way needs no train.
        expect(Math.min(ride, r.trips[0]![h.id]!)).toBeLessThanOrEqual(25)
        if (r.trips[0]![h.id]! < ride - 0.01) expect(ride).toBeLessThan(40)
      }
  })
  it('never lights less when more changes are allowed, and direct really is direct', () => {
    const lit = ([0, 1, 2, 3] as const).map((c) => evaluate(want({ dests: [to('新宿', 35, c)] })).lit)
    expect([...lit].sort((a, b) => a - b)).toEqual(lit)
    expect(lit[1]!).toBeGreaterThan(lit[0]!)
    const r = reach(to('新宿', 30))
    for (const s of world().stops)
      for (const c of [0, 1] as const)
        if (r.minutes[c]![s.id]! < 60) {
          const names = legsFrom(r, s.id, c).map((l) => l.line)
          if (c === 1) expect(names.length).toBeLessThanOrEqual(4)
        }
    expect(legsFrom(r, stop('吉祥寺').id, 0)).toHaveLength(1)
    for (const e of litEdges(r, 30, 0)) expect(e.far).toBeLessThanOrEqual(30)
  })
  it('puts a condition marked as a must out of bounds', () => {
    const soft = evaluate(want({ budget: 70000, faces: ['S'] })),
      hard = evaluate(want({ budget: 70000, faces: ['S'], must: ['budget'] }))
    expect(hard.lit).toBe(soft.lit)
    expect(hard.near).toBeLessThan(soft.near)
    for (const h of world().homes) if (hard.state[h.id]) expect(h.monthly).toBeLessThanOrEqual(70000)
    expect(evaluate(want({ budget: 70000, slack: 0 })).near).toBe(0)
  })
  it('promises exactly as many extra homes as a suggestion delivers', () => {
    const cases = [
      want({ budget: 70000, walk: 5, builds: ['rc'], dests: [to('新宿', 30, 0)] }),
      want({ areas: ['新宿区'], budget: 80000, faces: ['S'], extras: ['bath'] }),
      want({ views: ['river'], sqm: 25, age: 15, floor: 3 }),
    ]
    for (const w of cases) {
      const r = evaluate(w),
        list = hints(w, r)
      expect(list.length).toBeGreaterThan(1)
      for (const h of list) expect([h.facet, evaluate(h.next).lit - r.lit]).toEqual([h.facet, h.gain])
    }
  })
  it('counts homes held back by one condition alone', () => {
    const w = want({ budget: 80000, faces: ['S'], views: ['river', 'park'] }),
      r = evaluate(w)
    expect(r.blocked.face).toBe(evaluate({ ...w, faces: [] }).lit - r.lit)
    for (const h of world().homes)
      if (r.state[h.id] === 2) {
        expect(faces[h.face]).toBe('S')
        expect(h.views & ((1 << views.indexOf('river')) | (1 << views.indexOf('park')))).toBeTruthy()
      }
  })
  it('keeps every choice in the link and drops nonsense', () => {
    const w = want({
      dests: [to('新宿', 30, 1)],
      budget: 75000,
      areas: ['中野区'],
      must: ['budget'],
      slack: 2,
      near: ['park'],
    })
    expect(fromHash(toHash(w))).toEqual({ ...w, walk: undefined })
    expect(toHash(nothing)).toBe('')
    expect(fromHash('#{bad')).toEqual(nothing)
    expect(
      fromHash('#' + encodeURIComponent('{"areas":["火星"],"budget":"x","dests":[{"lat":0}]}')),
    ).toEqual(fromHash('#{}'))
  })
  it('reads a sentence in three languages', () => {
    const a = readSentence('7万以内 钢筋混凝土 到新宿30分钟直达 步行5分 朝南 看得见河', nothing)!.next
    expect(a).toMatchObject({
      budget: 70000,
      builds: ['rc', 'src'],
      walk: 5,
      faces: ['S'],
      views: ['river'],
    })
    expect(a.dests[0]).toMatchObject({ name: '新宿', max: 30, changes: 0 })
    const b = readSentence('渋谷まで25分 徒歩7分 南東向き 1LDK ペット可 8万円', nothing)!.next
    expect(b).toMatchObject({ budget: 80000, walk: 7, faces: ['SE'], layouts: ['1LDK'], extras: ['pets'] })
    expect(b.dests[0]).toMatchObject({ name: '渋谷', max: 25 })
    const c = readSentence('90k direct to Shinjuku 30 min balcony', nothing)!.next
    expect(c).toMatchObject({ budget: 90000, extras: ['balcony'] })
    expect(c.dests[0]).toMatchObject({ name: '新宿', max: 30, changes: 0 })
    expect(readSentence('世田谷区 安静', nothing)!.next).toMatchObject({
      areas: ['世田谷区'],
      calm: ['rail', 'road'],
    })
    expect(readSentence('你好', nothing)).toBeUndefined()
  })
  it('finds places by any spelling', () => {
    expect(search('涩谷', 'zh')[0]).toMatchObject({ kind: 'stop', label: '涩谷' })
    expect(search('高田马场', 'zh')[0]).toMatchObject({ kind: 'stop', label: '高田马场' })
    expect(search('shinjuku', 'en').map((x) => x.label)).toContain('Shinjuku')
    expect(search('入管', 'zh')[0]).toMatchObject({ kind: 'spot' })
    expect(search('中央线', 'zh')[0]).toMatchObject({ kind: 'line' })
  })
  it('explains every near miss and can light it with one press', () => {
    const w = want({
      budget: 75000,
      walk: 6,
      builds: ['rc'],
      faces: ['S', 'SE'],
      sqm: 20,
      near: ['park'],
      calm: ['rail'],
      extras: ['bath'],
      dests: [to('新宿', 30, 0)],
    })
    const r = evaluate(w),
      near = world().homes.filter((h) => r.state[h.id] === 1)
    expect(near.length).toBeGreaterThan(20)
    for (const h of near.slice(0, 60)) {
      const off = verdicts(w, r, h, 'zh').filter((v) => !v.ok)
      expect(off.length).toBeGreaterThan(0)
      expect(off.every((v) => v.text)).toBe(true)
      expect([h.id, evaluate(include(w, r, h)).state[h.id]]).toEqual([h.id, 2])
    }
  })
  it('leads to the best value that fits, or to the closest home when none does', () => {
    const some = want({ budget: 80000, walk: 5, dests: [to('新宿', 30, 0)] }),
      r = evaluate(some)
    expect(r.state[bestOf(some, r)!]).toBe(2)
    expect(bestOf(some, r)).toBe(ranked(some, r)[0])
    const hard = want({ budget: 30000, sqm: 70, walk: 1, floor: 30, views: ['sea'] }),
      none = evaluate(hard)
    expect([none.lit, none.near]).toEqual([0, 0])
    const best = bestOf(hard, none)!
    expect(none.gap[best]).toBeLessThan(Math.min(...none.gap) + 0.6)
  })
  it('puts every home in exactly one of the three lists', () => {
    const w = want({ budget: 80000, walk: 5, dests: [to('新宿', 30, 0)] }),
      r = evaluate(w)
    const lists = ([2, 1, 0] as const).map((f) => ranked(w, r, 'cheap', f))
    expect(lists.map((x) => x.length)).toEqual([r.lit, r.near, 9000 - r.lit - r.near])
    expect(new Set(lists.flat()).size).toBe(9000)
    // Whatever is not a full fit says which condition it misses.
    for (const i of [...lists[1]!, ...lists[2]!.slice(0, 500)]) {
      const off = verdicts(w, r, world().homes[i]!, 'zh').filter((v) => !v.ok)
      expect(off.length).toBeGreaterThan(0)
      for (const v of off) expect(v.text).not.toMatch(/NaN|Infinity|undefined/)
    }
  })
})

describe('Shared Explore rules', () => {
  const c = samples()
  const pin = (q: string) => typedSearch(c, q, 'zh', {}).target!
  it('uses the same options in three languages, preserves zero transfers and validates one criterion', () => {
    for (const lang of ['zh', 'ja', 'en'] as const) {
      const sections = filterSections(c, lang)
      expect(sections.map((s) => s.id)).toEqual(['cost', 'travel', 'rooms', 'sun', 'nearby', 'terms'])
      for (const g of sections.flatMap((s) => s.groups)) {
        expect(g.items.length).toBeGreaterThan(0)
        expect(g.items.every((o) => o.label.length > 0)).toBe(true)
      }
    }
    expect(finderPreferences.safeParse({ monthly: 60000, least: 75000 }).success).toBe(false)
    expect(spotlightSchema.safeParse({}).success).toBe(false)
    expect(spotlightSchema.safeParse({ walk: 5, size: 20 }).success).toBe(false)
    expect(spotlightSchema.safeParse({ tags: ['noKeyMoney', 'freeInternet'] }).success).toBe(false)
    expect(spotlightSchema.parse({ target: pin('新宿站'), commute: 25, changes: 0 }).changes).toBe(0)
    expect(exactHomes(c.homes, { layout: '1K' }).length).toEqual(
      exactHomes(c.homes, { layouts: ['1K'] }).length,
    )
  })
  it('previews replacing a highlight within the chosen budget group and restores the original rows', () => {
    const base = c.homes[0]!
    const homes = [
      { ...base, id: 'low', monthly: 63000, tags: ['noKeyMoney' as const], floor: 1 },
      { ...base, id: 'other', monthly: 63000, tags: [], floor: 4 },
      { ...base, id: 'far', monthly: 91000, tags: ['noKeyMoney' as const], floor: 6 },
    ]
    const group = { budget: true, group: 'within' as const }
    const f = { monthly: 65000 }
    const start = selectMapHomes(homes, f, 'zh', group)
    const a = selectMapHomes(homes, f, 'zh', { ...group, custom: { tags: ['noKeyMoney'] } })
    expect(a.homes.map((p) => p.id)).toEqual(['low'])
    expect(a.choices?.[3].rows.map((p) => p.id)).toEqual(['far'])
    expect(a.scope).toEqual(start.homes)
    const b = selectMapHomes(homes, f, 'zh', { ...group, custom: { floor: 4 } })
    expect(b.homes).toEqual(exactHomes(a.scope, { floor: 4 }))
    expect(b.homes.map((p) => p.id)).toEqual(['other'])
    expect(selectMapHomes(homes, f, 'zh', group).homes).toEqual(start.homes)
  })
  it('shows the requested cost and never treats missing move-in charges as zero', () => {
    const sections = filterSections(c, 'zh')
    const rows = [
      { ...c.homes[0]!, initialTotal: 175000, unconfirmedCount: 1 },
      { ...c.homes[1]!, initialTotal: 180000, unconfirmedCount: 0 },
    ]
    const limit = { initial: 180000 }
    const kept = exactHomes(rows, limit)
    expect(kept.map((h) => h.id)).toEqual([rows[1]!.id])
    expect(mapSpotlight(sections, limit, 'zh').cost).toEqual('initial')
    expect(mapSpotlight(sections, { least: 65000 }, 'zh').cost).toEqual('monthly')
    expect(mapSpotlight(sections, { size: 10 }, 'zh').badge(kept[0]!)).toEqual(kept[0]!.sizeSqm + '㎡')
  })
  it('respects all three commute limits, including a slower direct alternative, and counts the same data in the sheet', () => {
    const first = pin('新宿站'),
      second = pin('池袋站'),
      third = pin('东京站')
    const f = withDestinations({ walk: 10 }, [
      { target: first, commute: 40, changes: 0 },
      { target: second, commute: 45, changes: 1 },
      { target: third, commute: 48, changes: 2 },
    ])
    const r = discoverHomes(c.homes, f, new Set(), 'smart')
    expect(r.fit.length).toBeGreaterThan(0)
    expect(r.fit.length).toBeLessThan(
      exactHomes(c.homes, { target: first, commute: 40, walk: 10, changes: 0 }).length,
    )
    expect(
      r.fit.every(
        (p) =>
          p.routes?.length === 3 &&
          p.routes.every(
            (route, i) => route.minutes <= [40, 45, 48][i]! && (route.rail?.transfers ?? 0) <= i,
          ),
      ),
    ).toBe(true)
    expect(exactHomes(c.homes, f).length).toBe(r.fit.length)
    expect(withoutDestination(f, first.id).target?.id).toBe(second.id)
    const regular = exactHomes(c.homes, { target: first, commute: 80 })
    const limited = exactHomes(c.homes, { target: first, commute: 80, changes: 0 })
    const map = new Map(regular.map((h) => [h.id, h.trip!]))
    expect(
      limited.some(
        (h) =>
          h.trip?.rail &&
          h.trip.rail.transfers === 0 &&
          (map.get(h.id)?.rail?.transfers ?? 0) > 0 &&
          map.get(h.id)!.minutes < h.trip.minutes,
      ),
    ).toBe(true)
  }, 25000)
  it('requires the same departure station, includes live non-city properties and never invents a view', () => {
    const [x, y] = c.stations
    const home = {
      ...c.homes[0]!,
      id: 'other',
      floor: 4,
      structure: 'light_steel',
      builtYear: 2020,
      orientation: 'SE',
      stations: [x!, y!].map((station, sort) => ({
        stationId: station.id,
        line: sort ? 'Y' : 'X',
        station,
        walkMin: sort ? 12 : 3,
        sort,
      })),
    }
    expect(exactHomes([home], { walk: 4, lines: ['Y'] })).toHaveLength(0)
    expect(exactHomes([home], { lines: ['Y'], stops: [x!.nameJa] })).toHaveLength(0)
    expect(
      exactHomes([home], { lines: ['Y'], walk: 12, builds: ['light'], floor: 4, faces: ['SE'] })[0]
        ?.walkMin,
    ).toBe(12)
    expect(home.stations[0]!.station).toBe(x)
    expect(exactHomes([home], { views: ['park'] })).toHaveLength(0)
    expect(exactHomes([{ ...home, builtYear: null }], { age: 20 })).toHaveLength(0)
    const nearby = exactHomes(c.homes, { near: ['park'] })
    expect(nearby.length).toBeGreaterThan(0)
    expect(nearby.every((h) => world().homes[cityNumber(h.id)!]!.far[2] <= 400)).toBe(true)
    expect(nearby.length).not.toBe(exactHomes(c.homes, { views: ['park'] }).length)
  })
})

it('distinguishes exact stations from school prefixes and explicit station names from university aliases', () => {
  const c = samples()
  for (const [q, name, minutes] of [
    ['到新宿 30 分钟直达 步行 8 分', '新宿', 30],
    ['東京駅まで25分', '東京', 25],
    ['to Shinjuku Station 20 min', '新宿', 20],
    ['到早稻田站35分钟', '早稲田', 35],
    ['早稲田駅まで40分', '早稲田', 40],
    ['to Waseda Station 25 min', '早稲田', 25],
  ] as const) {
    const expected = c.stations.find((p) => p.nameJa === name)!
    expect(expected).toBeTruthy()
    const parsed = typedSearch(c, q, 'zh', {})
    expect(parsed.target?.id, q).toBe(expected.id)
    expect(parsed.commute, q).toBe(minutes)
  }
  for (const q of ['早稻田站', '早稲田駅', 'Waseda Station', '新宿', '新宿駅', 'Shinjuku', '東京']) {
    const top = searchPins(c, q, 'zh')[0]!
    expect(top.school, q).toBe(false)
    expect(typedSearch(c, q, 'zh', {}).target?.id, q).toBe(top.id)
  }
  for (const q of ['早稻田大学', '新宿日本语学校', '东京大学']) {
    const university = c.schools.find((s) => s.nameZh === q)!
    expect(typedSearch(c, '到' + q + '25分钟', 'zh', {}).target?.id, q).toBe(university.id)
  }
})

it('understands the same commute, budget and amenity phrase on home and map', () => {
  const c = samples()
  for (const [q, lang] of [
    ['到新宿30分钟直达 8万以内 步行5分 免礼金', 'zh'],
    ['新宿まで30分 直通 8万円以内 徒歩5分 礼金なし', 'ja'],
    ['to Shinjuku 30 min direct 80k walk 5 min no key money', 'en'],
  ] as const) {
    const f = typedSearch(c, q, lang, { size: 22 })
    expect(f).toMatchObject({
      size: 22,
      commute: 30,
      changes: 0,
      monthly: 80000,
      walk: 5,
      tags: ['noKeyMoney'],
    })
    expect(f.target?.id).toBe(c.stations.find((station) => station.nameJa === '新宿')!.id)
    expect(f.text).toBeUndefined()
  }
  expect(typedSearch(c, '入住预算30万 月支出8万', 'zh', {})).toMatchObject({
    initial: 300000,
    monthly: 80000,
  })
  expect(typedSearch(c, 'hello sunshine', 'en', {}).text).toBe('hello sunshine')
})
