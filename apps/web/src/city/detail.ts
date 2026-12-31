import { commute, pick, type Lang } from '@iesora/shared'
import { legsFrom, reach, type Changes, type Leg } from './reach'
import type { Way } from './Stage'
import {
  areaName,
  buildName,
  extraName,
  faceName,
  lineLabel,
  nearName,
  calmName,
  placeLabel,
  say,
  shortYen,
  stopName,
  viewName,
} from './words'
import { bit, calmLimit, facets, isSet, nearLimit, type Facet, type Result, type Want } from './want'
import { builds, extras, faces, layouts, toXY, views, world, type CityHome } from './world'

export type Trip = {
  minutes: number
  walk: number
  legs: Leg[]
  last: number
  onFoot: boolean
  over: number
  more: boolean
}
/** The trip that was counted for a home, train by train. */
export function tripsOf(w: Want, r: Result, h: CityHome): Trip[] {
  const { stop, walk } = h.stops[r.via[h.id]!]!,
    s = world().stops[stop]!
  return w.dests.map((d, i) => {
    const go = reach(d),
      minutes = r.trips[i]![h.id]!
    let changes = d.changes
    if (
      Math.round(walk + go.minutes[changes]![stop]!) > d.max &&
      changes < 3 &&
      Math.round(walk + go.minutes[changes + 1]![stop]!) <= d.max
    )
      changes = (changes + 1) as Changes
    const ride = Math.round(walk + go.minutes[changes]![stop]!),
      onFoot = minutes < ride - 0.01 && !(changes > d.changes)
    const legs = onFoot || !isFinite(ride) ? [] : legsFrom(go, stop, changes)
    const end = legs.length ? world().stops[legs.at(-1)!.to]! : s
    const total = Math.round(onFoot ? minutes : ride)
    return {
      minutes: total,
      walk,
      legs,
      last: onFoot ? 0 : commute(end, d).walkMin,
      onFoot,
      over: Math.max(0, total - d.max),
      more: changes > d.changes,
    }
  })
}
export function waysOf(w: Want, r: Result, h: CityHome): Way[] {
  const { stops } = world(),
    at = (id: number) => ({ x: stops[id]!.x, y: stops[id]!.y })
  if (!w.dests.length) return [{ x: h.x, y: h.y, stops: [at(h.stops[r.via[h.id]!]!.stop)], edges: [] }]
  return tripsOf(w, r, h).map((t, i) => ({
    x: h.x,
    y: h.y,
    stops: t.onFoot
      ? []
      : t.legs.length
        ? [at(t.legs[0]!.from), ...t.legs.map((l) => at(l.to))]
        : [at(h.stops[r.via[h.id]!]!.stop)],
    edges: t.legs.flatMap((l) => l.edges),
    to: toXY(w.dests[i]!.lat, w.dests[i]!.lng),
  }))
}
export type Verdict = { facet: Facet; ok: boolean; text: string; short: string }
/** Each condition that was asked for, and how this home answers it. */
export function verdicts(w: Want, r: Result, h: CityHome, lang: Lang): Verdict[] {
  const l = pick(lang),
    { stop, walk } = h.stops[r.via[h.id]!]!,
    bad = r.fails[h.id]!
  const min = (n: number) => n + l(' 分钟', '分', ' min')
  const lack = <T extends string>(
    asked: T[],
    has: (x: T) => boolean,
    name: Record<T, readonly [string, string, string]>,
  ) => {
    const no = asked.filter((x) => !has(x))
    return [
      asked.map((x) => say(name[x], lang)).join('·'),
      no.map((x) => say(name[x], lang)).join('·'),
    ] as const
  }
  const answer = (f: Facet): [ok: string, off: string] => {
    switch (f) {
      case 'area':
        return [areaName(h.area, lang), l('在', '', 'In ') + areaName(h.area, lang)]
      case 'line':
      case 'stop':
        return [stopName(stop, lang), l('最近是', '最寄りは', 'Nearest is ') + stopName(stop, lang)]
      case 'walk':
        return [min(walk), l('多走 ', '徒歩+', '+') + min(walk - w.walk!)]
      case 'budget':
        return h.monthly > (w.budget ?? Infinity)
          ? ['', l('贵 ', '+', '+') + shortYen(h.monthly - w.budget!, lang)]
          : [shortYen(h.monthly, lang), l('低于下限', '下限より安い', 'Below the least')]
      case 'layout':
        return [layouts[h.layout]!, layouts[h.layout]!]
      case 'sqm':
        return [h.sqm + '㎡', l('小 ', '−', '−') + Math.round((w.sqm! - h.sqm) * 10) / 10 + '㎡']
      case 'build':
        return [say(buildName[builds[h.build]!], lang), say(buildName[builds[h.build]!], lang)]
      case 'age': {
        const age = 2026 - h.built
        return [
          l(age + ' 年', '築' + age + '年', age + ' yr old'),
          l('旧 ' + (age - w.age!) + ' 年', '築年+' + (age - w.age!), age - w.age! + ' yr older'),
        ]
      }
      case 'floor':
        return [h.floor + l(' 楼', '階', 'F'), h.floor + l(' 楼', '階', 'F')]
      case 'face':
        return [
          l('朝', '', '') + say(faceName[faces[h.face]!], lang) + l('', '向き', '-facing'),
          l('朝', '', '') + say(faceName[faces[h.face]!], lang) + l('', '向き', '-facing'),
        ]
      case 'view':
        return [
          w.views
            .filter((v) => h.views & (1 << views.indexOf(v)))
            .map((v) => say(viewName[v], lang))
            .join('·'),
          l('看不见', '', 'No ') +
            w.views.map((v) => say(viewName[v], lang)).join('·') +
            l('', 'は見えない', ' view'),
        ]
      case 'near': {
        const [all, no] = lack(
          w.near,
          (k) => {
            const at = ({ sea: 0, river: 1, park: 2, campus: 3, hospital: 4 } as Record<string, number>)[k]
            return at === undefined
              ? !!(h.extras & (1 << extras.indexOf(k as 'store')))
              : h.far[at]! <= nearLimit[k]!
          },
          nearName,
        )
        return [all, l('离', '', 'Far from ') + no + l('远', 'が遠い', '')]
      }
      case 'calm': {
        const [all, no] = lack(w.calm, (k) => h.far[k === 'rail' ? 5 : 6] >= calmLimit[k], calmName)
        return [all, l('没做到：', '未達：', 'Not ') + no]
      }
      case 'extra': {
        const [all, no] = lack(w.extras, (k) => !!(h.extras & (1 << extras.indexOf(k))), extraName)
        return [all, l('没有', '', 'No ') + no + l('', 'なし', '')]
      }
      case 'trip': {
        const t = tripsOf(w, r, h),
          off = t.find((x) => x.over || x.more)
        return [
          t.map((x) => min(x.minutes)).join(' / '),
          !isFinite(off?.minutes ?? 0)
            ? l('坐车到不了', '電車で行けない', 'No train there')
            : off?.over
              ? l('多 ', '+', '+') + min(off.over)
              : l('要多换一次', '乗換が1回多い', 'One more change'),
        ]
      }
    }
  }
  return facets
    .filter((f) => isSet(w, f))
    .map((facet) => {
      const ok = !(bad & bit(facet)),
        [yes, no] = answer(facet)
      return { facet, ok, text: ok ? yes : no, short: ok ? yes : no }
    })
}
/** The smallest change to the conditions that would light this home fully. */
export function include(w: Want, r: Result, h: CityHome): Want {
  const bad = r.fails[h.id]!,
    { stop, walk } = h.stops[r.via[h.id]!]!,
    off = (f: Facet) => bad & bit(f)
  const next: Want = { ...w }
  if (off('area')) next.areas = [...w.areas, world().areas[h.area]!.name]
  if (off('line')) next.lines = [...w.lines, world().lines[world().stops[stop]!.lines[0]!]!]
  if (off('stop')) next.stops = [...w.stops, world().stops[stop]!.ja]
  if (off('walk')) next.walk = walk
  if (off('budget')) {
    if (h.monthly > (w.budget ?? Infinity)) next.budget = Math.ceil(h.monthly / 5000) * 5000
    else next.least = Math.floor(h.monthly / 5000) * 5000
  }
  if (off('layout')) next.layouts = [...w.layouts, layouts[h.layout]!]
  if (off('sqm')) next.sqm = Math.floor(h.sqm)
  if (off('build')) next.builds = [...w.builds, builds[h.build]!]
  if (off('age')) next.age = 2026 - h.built
  if (off('floor')) next.floor = h.floor > 1 ? h.floor : undefined
  if (off('face')) next.faces = [...w.faces, faces[h.face]!]
  if (off('view')) next.views = []
  if (off('near'))
    next.near = w.near.filter((k) => {
      const at = ({ sea: 0, river: 1, park: 2, campus: 3, hospital: 4 } as Record<string, number>)[k]
      return at === undefined ? h.extras & (1 << extras.indexOf(k as 'store')) : h.far[at]! <= nearLimit[k]!
    })
  if (off('calm')) next.calm = w.calm.filter((k) => h.far[k === 'rail' ? 5 : 6] >= calmLimit[k])
  if (off('extra')) next.extras = w.extras.filter((k) => h.extras & (1 << extras.indexOf(k)))
  if (off('trip')) {
    const t = tripsOf(w, r, h)
    next.dests = w.dests.map((d, i) => ({
      ...d,
      changes: (t[i]!.more ? d.changes + 1 : d.changes) as Changes,
      max: Math.min(90, t[i]!.over ? Math.ceil((t[i]!.minutes + 0.5) / 5) * 5 : d.max),
    }))
  }
  return next
}
export const routeLine = (t: Trip, lang: Lang) => t.legs.map((x) => lineLabel(x.line, lang)).join(' → ')
export { placeLabel }
