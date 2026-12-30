// Only these pure, fictional fixtures are shared with the seeder. Never query a running API.
import { descriptions, rows } from '../../../api/prisma/rooms'
import { fixtureFees, fixtureTags, schools as schoolInfo, transport } from '../../../api/prisma/places'
import {
  calculateItems,
  sumCosts,
  commute,
  queryString,
  type Agent,
  type Breakdown,
  type Client,
  type Lang,
  type Property,
  type School,
  type Station,
  type Place,
} from '@iesora/shared'

// Public IDs deliberately have no relationship to any database row.
const key = (group: number, index: number) =>
  '1e5000' + String(group).padStart(2, '0') + '-0000-4000-8000-' + String(index + 1).padStart(12, '0')
const cityOf = (s: string) => s.match(/^.+?[区市]/)?.[0] ?? s
const prefecture = '東京都'
export const agents: Agent[] = ['晴桥住研', '青叶房屋', '山手安居'].map((company, i) => ({
  id: key(4, i),
  company,
  licenseNo: '',
  rating: 0,
  creditScore: 62,
  dealCount: 1,
  reviewCount: 0,
  activeListings: rows.filter((_, j) => j % 3 === i).length,
  verified: true,
}))
export const stations: Station[] = rows.map((r, i) => {
  const [nameJa, nameKana, alias, line] = transport[i]!.split('|') as [string, string, string, string]
  return {
    id: key(2, i),
    nameJa,
    nameKana,
    nameZh: r[3],
    aliases: [alias],
    lines: [line],
    lat: r[4] + 0.001,
    lng: r[5] - 0.001,
  }
})
export const schools: School[] = Object.entries(schoolInfo).map(([nameZh, str], i) => {
  const [nameJa, nameKana, nameEn, aliases] = str.split('|') as [string, string, string, string]
  const row = rows.find((x) => x[2] === nameZh)!
  return {
    id: key(3, i),
    nameJa,
    nameKana,
    nameZh,
    nameEn,
    aliases: aliases.split(','),
    prefecture,
    city: cityOf(row[1]),
    type: 'university',
    lat: row[4] + 0.004,
    lng: row[5] - 0.004,
    propertyCount: 0,
  }
})
export const priceSheets = new Map<string, Breakdown>()
export function translation(p: Property, lang: Lang) {
  const [ja, zh, en] = descriptions[p.art % descriptions.length]!
  return { ja, zh, en }[lang]
}
export const homes: Property[] = rows.map(
  (
    [title, area, school, nearestStation, lat, lng, walkMin, sizeSqm, layout, rent, mgmtFee, builtYear],
    art,
  ) => {
    const id = key(1, art),
      station = stations[art]!,
      firstSchool = schools.find((s) => s.nameZh === school)!,
      agent = agents[art % 3]!
    const fees = sumCosts(calculateItems(rent, fixtureFees(art, rent, mgmtFee)))
    priceSheets.set(id, fees)
    const createdAt = new Date(Date.UTC(2026, 0, 1) - 60000 * art).toISOString()
    return {
      id,
      art,
      title,
      agent,
      agentId: agent.id,
      school,
      firstSchool,
      firstSchoolId: firstSchool.id,
      nearestStation,
      stations: [{ stationId: station.id, station, line: station.lines[0]!, sort: 0, walkMin }],
      walkMin,
      prefecture,
      city: cityOf(area),
      addressPublic: prefecture + area,
      lat,
      lng,
      buildingName: null,
      layout,
      sizeSqm,
      floor: (art % 7) + 2,
      totalFloors: 10,
      orientation: ['S', 'SE', 'E', 'SW'][art % 4]!,
      structure: art % 4 === 2 ? 'steel' : 'rc',
      builtYear,
      rent,
      mgmtFee,
      monthly: rent + mgmtFee,
      tags: fixtureTags(art, walkMin),
      description: descriptions[art % descriptions.length]![0],
      sourceLocale: 'ja',
      status: 'published',
      photos: [],
      initialTotal: fees.total,
      unconfirmedCount: fees.unconfirmed.length,
      availableFrom: null,
      viewCount: 0,
      createdAt,
      updatedAt: createdAt,
      publishedAt: createdAt,
      availabilityConfirmedAt: createdAt,
    }
  },
)
function nearby(h: Property, s: School) {
  return h.firstSchoolId === s.id || commute(h, s).meters <= 5000
}
for (const s of schools) s.propertyCount = homes.filter((h) => nearby(h, s)).length
schools.sort((a, b) => b.propertyCount - a.propertyCount)
const norm = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s・]/g, '')
    .replace(/[ァ-ヶ]/g, (x) => String.fromCharCode(x.charCodeAt(0) - 96))
const match = (q: string, parts: (string | null | undefined)[]) =>
  !q || parts.some((v) => v && norm(v).includes(q))
const named = (p: Place & { nameEn?: string | null }, q: string) =>
  match(q, [p.nameJa, p.nameZh, p.nameKana, p.nameEn, ...p.aliases])
export function search(params: URLSearchParams, schoolId = params.get('schoolId')) {
  const school = schools.find((s) => s.id === schoolId)
  const q = norm(params.get('q') || ''),
    area = norm(params.get('area') || '')
  const num = (key: string, fallback: number) => {
    const raw = params.get(key)
    return raw && Number.isFinite(+raw) ? +raw : fallback
  }
  const tags = params.get('tags')?.split(',').filter(Boolean) ?? []
  const layouts = params.get('layouts')?.split(',').filter(Boolean) ?? []
  const station = params.get('stationId'),
    agent = params.get('agentId'),
    sort = params.get('sort')
  const found = homes
    .filter(
      (p) =>
        (!school || params.get('mode') === 'all' || nearby(p, school)) &&
        (!agent || agent === p.agentId) &&
        (!layouts.length || layouts.includes(p.layout)) &&
        tags.every((tag) => p.tags.some((t) => t === tag)) &&
        p.monthly >= num('rentMin', 0) &&
        p.monthly <= num('rentMax', Infinity) &&
        p.sizeSqm >= num('sizeMin', 0) &&
        p.sizeSqm <= num('sizeMax', Infinity) &&
        p.stations.some(
          (s) => (!station || station === s.stationId) && s.walkMin <= num('walkMax', Infinity),
        ) &&
        match(area, [p.city, p.prefecture, p.addressPublic]) &&
        (match(q, [p.title, p.city, p.prefecture, p.addressPublic, p.layout]) ||
          p.stations.some((s) => named(s.station, q) || match(q, s.station.lines)) ||
          !!(p.firstSchool && named(p.firstSchool, q))),
    )
    .map((p) => ({ ...p, commute: school ? commute(p, school) : undefined }))
  if (sort === 'rentAsc') found.sort((a, b) => a.monthly - b.monthly)
  else if (sort === 'walkAsc') found.sort((a, b) => a.walkMin - b.walkMin)
  else if (school && (!sort || sort === 'recommended'))
    found.sort((a, b) => a.commute!.meters - b.commute!.meters)
  return found
}
function required<T>(v: T | undefined): T {
  if (!v) throw Error('Unknown sample')
  return v
}
// This client is intentionally read-only. Every other method is absent, including auth and writes.
const catalog = {
  async all<T>(path: string) {
    const [route = '', query = ''] = path.split('?')
    const params = new URLSearchParams(query),
      q = norm(params.get('q') || '')
    if (route === '/schools') return schools.filter((s) => named(s, q)) as T[]
    if (route === '/stations') return stations.filter((s) => named(s, q) || match(q, s.lines)) as T[]
    if (route === '/agents') return agents as T[]
    const campus = route.match(/^\/schools\/([^/]+)\/properties$/)?.[1]
    if (route === '/properties' || campus) return search(params, campus) as T[]
    throw Error('Unavailable in the public demo')
  },
  async get<T>(path: string) {
    const school = path.match(/^\/schools\/([^/]+)$/)?.[1]
    if (school) return required(schools.find((s) => s.id === school)) as T
    throw Error('Unavailable in the public demo')
  },
  async properties(filter = {}) {
    return search(new URLSearchParams(queryString(filter)))
  },
  async costs(id: string) {
    return required(priceSheets.get(id))
  },
  asset: () => '',
} satisfies Pick<Client, 'all' | 'get' | 'properties' | 'costs' | 'asset'>
export const sampleApi = catalog as unknown as Client
