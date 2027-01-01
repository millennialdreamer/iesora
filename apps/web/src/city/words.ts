import {
  cityQuery,
  cityWords,
  findPlaces,
  foldText,
  lineName,
  stationName,
  yen,
  type Lang,
} from '@iesora/shared'
import { moreSchools, schools, schoolSites } from '../../../api/prisma/places'
import type { Dest, Facet, Order, Want } from './want'
import { world } from './world'

export type Trio = cityWords.Trio
export const {
  say,
  buildName,
  buildNote,
  faceName,
  viewName,
  nearName,
  calmName,
  extraName,
  changesName,
  hans,
} = cityWords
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
export const orderName: Record<Order, Trio> = {
  best: ['综合', 'おすすめ', 'Best'],
  cheap: ['便宜', '安い順', 'Cheapest'],
  fast: ['路上最短', '近い順', 'Closest'],
  large: ['最大', '広い順', 'Largest'],
  new: ['最新', '新しい順', 'Newest'],
}
/** One character at a time, so spaces and marks in a name stay as they are. */
export const areaName = (i: number, lang: Lang) => {
  const { name } = world().areas[i]!
  return lang === 'ja' ? name : lang === 'zh' ? hans(name) : cityWords.areaEnglish[i]!
}
export const stopName = (id: number, lang: Lang) => {
  const { ja } = world().stops[id]!
  return lang === 'zh' ? hans(ja) : stationName(ja, lang).replace(/^Keikyu Corporation /, '')
}
export const lineLabel = (i: number, lang: Lang) => cityWords.routeLineName(world().lines[i]!, lang)
export const shortYen = (n: number, lang: Lang) =>
  lang === 'en' ? '¥' + Math.round(n / 1000) + 'k' : (n / 10000).toFixed(1).replace(/\.0$/, '') + '万'
export { yen }

export type Spot = cityWords.Spot
export const spots: Spot[] = [
  ...cityWords.landmarks,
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
      n: [a.name, cityWords.areaEnglish[id]!],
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
      n: [lineName(name), name, cityWords.routeLineName(name, 'en')],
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

export function readSentence(raw: string, w: Want) {
  return cityQuery.readSentence(raw, w, {
    destination(name) {
      const hit = search(name, 'ja', 4).find((x) => x.kind === 'stop' || x.kind === 'spot')
      if (hit?.kind === 'stop') {
        const s = world().stops[hit.id]!
        return { name: s.ja, lat: s.lat, lng: s.lng }
      }
      if (hit?.kind === 'spot') return { name: hit.spot.name[1], lat: hit.spot.lat, lng: hit.spot.lng }
      return undefined
    },
    region(word) {
      const hit = search(word, 'ja', 1)[0]
      if (hit?.kind === 'area') {
        const name = world().areas[hit.id]!.name
        if (foldText(name).includes(foldText(word.replace(/附近|周边|的|沿线|沿線/g, ''))))
          return { kind: 'area', name }
      }
      if (hit?.kind === 'line' && /线|線|line/.test(word))
        return { kind: 'line', name: world().lines[hit.id]! }
      return undefined
    },
  })
}
