// Only these pure, fictional fixtures are shared with the seeder. Never query a running API.
import { descriptions, rows } from '../../../api/prisma/rooms'
import {
  fixtureDates,
  fixtureFees,
  fixtureTags,
  homePoint,
  moreSchools,
  schools as schoolInfo,
  schoolSites,
  stationPoint,
  transport,
} from '../../../api/prisma/places'
import surroundings from './around.json'
import { cityBill, cityListing, cityText } from '../city/listing'
import { world } from '../city/world'
import { cityNumber, featuredCityNumbers, type Catalog } from '@iesora/shared'
import { moreHomes } from './moreHomes'
import {
  calculateItems,
  sumCosts,
  cardMoney,
  commute,
  findPlaces,
  matchHomes,
  nearSchool,
  readFilter,
  queryString,
  type Agent,
  type Around,
  type Breakdown,
  type Client,
  type Lang,
  type Property,
  type School,
  type Station,
} from '@iesora/shared'

// Public IDs deliberately have no relationship to any database row.
const key = (group: number, index: number) =>
  '1e5000' + String(group).padStart(2, '0') + '-0000-4000-8000-' + String(index + 1).padStart(12, '0')
const cityOf = (s: string) => s.match(/^.+?[区市]/)?.[0] ?? s
const prefecture = '東京都'
const more = moreHomes(rows.length)
export const agents: Agent[] = ['晴桥住研', '青叶房屋', '山手安居'].map((company, i) => ({
  id: key(4, i),
  company,
  licenseNo: '',
  rating: 0,
  creditScore: 62,
  dealCount: 1,
  reviewCount: 0,
  activeListings: Array.from({ length: rows.length + more.homes.length }).filter((_, j) => j % 3 === i)
    .length,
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
    ...stationPoint(i),
  }
})
more.stations.forEach(({ nameJa, nameKana, nameZh, alias, line, lat, lng }, i) =>
  stations.push({
    id: key(2, 100 + i),
    nameJa,
    nameKana,
    nameZh,
    aliases: [alias],
    lines: [line],
    lat,
    lng,
  }),
)
export const schools: School[] = Object.entries(schoolInfo).map(([nameZh, str], i) => {
  const [nameJa, nameKana, nameEn, aliases] = str.split('|') as [string, string, string, string]
  const [lat, lng, city] = schoolSites[nameZh]!
  return {
    id: key(3, i),
    nameJa,
    nameKana,
    nameZh,
    nameEn,
    aliases: aliases.split(','),
    prefecture,
    city,
    type: 'university',
    lat,
    lng,
    propertyCount: 0,
  } as School
})
moreSchools.forEach(([nameZh, nameJa, nameKana, nameEn, aliases, lat, lng, city, type], i) =>
  schools.push({
    id: key(3, 100 + i),
    nameZh,
    nameJa,
    nameKana,
    nameEn,
    aliases: aliases.split(','),
    prefecture,
    city,
    type,
    lat,
    lng,
    propertyCount: 0,
  }),
)
export const priceSheets = new Map<string, Breakdown>()
export function translation(p: Property, lang: Lang) {
  const city = cityNumber(p.id)
  if (city !== undefined) return cityText(city, lang)
  const [ja, zh, en] = descriptions[(p.art - 1) % descriptions.length]!
  return { ja, zh, en }[lang]
}
type Draft = Pick<
  Property,
  'title' | 'city' | 'addressPublic' | 'walkMin' | 'sizeSqm' | 'layout' | 'rent' | 'mgmtFee' | 'lat' | 'lng'
> & { station: Station; firstSchool: School; builtYear: number }
const nearest = (p: { lat: number; lng: number }) =>
  schools.reduce((a, b) => (commute(p, b).meters < commute(p, a).meters ? b : a))
const drafts: Draft[] = [
  ...rows.map(
    ([title, area, school, , , , walkMin, sizeSqm, layout, rent, mgmtFee, builtYear], i): Draft => ({
      title,
      city: cityOf(area),
      addressPublic: prefecture + area,
      station: stations[i]!,
      firstSchool: schools.find((s) => s.nameZh === school)!,
      walkMin,
      sizeSqm,
      layout,
      rent,
      mgmtFee,
      builtYear,
      ...homePoint(i),
    }),
  ),
  ...more.homes.map(
    ({ title, place, station, walkMin, sizeSqm, layout, rent, mgmtFee, builtYear, lat, lng }): Draft => ({
      title,
      city: place.city,
      addressPublic: prefecture + place.city + ' · ' + place.nameZh,
      station: stations[rows.length + station]!,
      firstSchool: nearest({ lat, lng }),
      walkMin,
      sizeSqm,
      layout,
      rent,
      mgmtFee,
      builtYear,
      lat,
      lng,
    }),
  ),
]
export const homes: Property[] = drafts.map(
  ({ station, firstSchool, title, walkMin, sizeSqm, layout, rent, mgmtFee, builtYear, ...where }, art) => {
    const id = key(1, art),
      agent = agents[art % 3]!
    const fees = sumCosts(calculateItems(rent, fixtureFees(art, rent, mgmtFee)))
    priceSheets.set(id, fees)
    const dates = fixtureDates(art)
    const createdAt = new Date(
      Date.now() - (0.5 + (art < rows.length ? art : 5 + ((art * 13) % 40))) * 80000000,
    ).toISOString()
    return {
      id,
      art: art + 1,
      title,
      agent,
      agentId: agent.id,
      school: firstSchool.nameZh,
      firstSchool,
      firstSchoolId: firstSchool.id,
      nearestStation: station.nameZh,
      stations: [{ stationId: station.id, station, line: station.lines[0]!, sort: 0, walkMin }],
      walkMin,
      prefecture,
      ...where,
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
      ...cardMoney({ rent, mgmtFee }, fees.items),
      availableFrom: dates.availableFrom,
      viewCount: 0,
      createdAt,
      updatedAt: createdAt,
      publishedAt: createdAt,
      availabilityConfirmedAt: dates.availabilityConfirmedAt.toISOString(),
    }
  },
)
for (const s of schools) s.propertyCount = homes.filter((h) => nearSchool(h, s)).length
schools.sort((a, b) => b.propertyCount - a.propertyCount)
export function search(params: URLSearchParams, schoolId?: string) {
  return matchHomes(homes, readFilter(params, schools, schoolId))
}
function required<T>(v: T | undefined): T {
  if (!v) throw Error('Unknown sample')
  return v
}
// This client is intentionally read-only. Every other method is absent, including auth and writes.
let allSamples: Catalog | undefined
export function samples(): Catalog {
  if (!allSamples) {
    const now = Date.now()
    const city = featuredCityNumbers().map((n) => cityListing(n, agents, now))
    for (const a of agents) a.activeListings = [...homes, ...city].filter((p) => p.agentId === a.id).length
    const byId = new Map(stations.map((s) => [s.id, s]))
    for (const p of city) for (const s of p.stations) byId.set(s.stationId, s.station)
    allSamples = { homes: [...homes, ...city], schools, stations: [...byId.values()] }
  }
  return allSamples
}
export function sampleHome(id: string) {
  const n = cityNumber(id)
  if (n === undefined) return homes.find((h) => h.id === id)
  const idx = featuredCityNumbers().indexOf(n)
  if (idx >= 0) return samples().homes[homes.length + idx]
  return cityListing(n, agents, 1735689600000)
}
export function sampleCosts(id: string) {
  const n = cityNumber(id)
  return n === undefined ? required(priceSheets.get(id)) : cityBill(world().homes[n]!)
}
const catalog = {
  discover: async () => samples(),
  async detail(id: string) {
    const property = required(sampleHome(id))
    return { property, agent: property.agent, costs: sampleCosts(id), isFavorite: false }
  },
  async property(id: string) {
    return required(sampleHome(id))
  },
  async all<T>(path: string) {
    const [route = '', query = ''] = path.split('?')
    const params = new URLSearchParams(query),
      q = params.get('q') || ''
    if (route === '/schools') return (q ? findPlaces(schools, q) : schools) as T[]
    if (route === '/stations') return (q ? findPlaces(stations, q) : stations) as T[]
    if (route === '/agents') return agents as T[]
    const campus = route.match(/^\/schools\/([^/]+)\/properties$/)?.[1]
    if (path === '/properties?mode=all&limit=50') return samples().homes as T[]
    if (route === '/properties' || campus) return search(params, campus) as T[]
    throw Error('Unavailable in the public demo')
  },
  async get<T>(path: string) {
    const school = path.match(/^\/schools\/([^/]+)$/)?.[1]
    if (school) return required(schools.find((s) => s.id === school)) as T
    const top = path.match(/^\/schools\?limit=(\d+)$/)?.[1]
    if (top) return { items: schools.slice(0, Number(top)) } as T
    throw Error('Unavailable in the public demo')
  },
  async properties(filter = {}) {
    return search(new URLSearchParams(queryString(filter)))
  },
  async around(id: string) {
    // Shops and flood depth are real data, looked up for the first homes only.
    return ((surroundings as Around[])[homes.findIndex((h) => h.id === id)] ?? null) as Around
  },
  async costs(id: string) {
    return sampleCosts(id)
  },
  asset: () => '',
} satisfies Pick<
  Client,
  'discover' | 'detail' | 'property' | 'all' | 'get' | 'properties' | 'costs' | 'around' | 'asset'
>
export const sampleApi = catalog as unknown as Client
