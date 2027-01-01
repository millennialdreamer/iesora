import {
  cityArt,
  cityPropertyId,
  cityFees,
  calculateItems,
  sumCosts,
  cardMoney,
  type Property,
  type Tag,
  type Station,
  type Agent,
  type Lang,
} from '@iesora/shared'
import { builds, extras, faces, layouts, toPoint, world, type Extra, type CityHome } from './world'
import { areaName, stopName } from './words'

const has = (h: CityHome, key: Extra) => !!(h.extras & (1 << extras.indexOf(key)))
export const cityBill = (h: CityHome) =>
  sumCosts(calculateItems(h.rent, cityFees(h.rent, h.fee, has(h, 'nokey'))))
const stationCache = new Map<number, Station>()
function stationAt(id: number) {
  const prior = stationCache.get(id)
  if (prior) return prior
  const { stops, lines } = world(),
    s = stops[id]!
  const station = {
    id: '1e503001-0000-4000-8000-' + String(id + 1).padStart(12, '0'),
    nameJa: s.ja,
    nameZh: stopName(id, 'zh'),
    nameKana: s.ja,
    aliases: [s.en],
    lines: s.lines.map((i) => lines[i]!),
    lat: s.lat,
    lng: s.lng,
  }
  stationCache.set(id, station)
  return station
}
export function cityText(n: number, lang: Lang) {
  const h = world().homes[n]!,
    name = stopName(h.stops[0]!.stop, lang),
    min = h.stops[0]!.walk
  return {
    zh: '从' + name + '站步行约' + min + '分钟。欢迎留学生咨询，入住日期和具体申请条件请向中介确认。',
    ja: name + '駅から徒歩約' + min + '分。留学生の方もご相談ください。入居日と審査条件は要確認です。',
    en:
      'About ' +
      min +
      ' min on foot from ' +
      name +
      '. Students welcome. Ask the agent about dates and screening.',
  }[lang]
}
export function cityListing(n: number, agents: Agent[], now = Date.now()): Property {
  const h = world().homes[n]!,
    agent = agents[n % agents.length]!
  const id = cityPropertyId(n),
    layout = layouts[h.layout]!,
    city = areaName(h.area, 'zh')
  const stations = h.stops.map(({ stop, walk }, sort) => {
    const station = stationAt(stop)
    return { stationId: station.id, station, walkMin: walk, line: station.lines[0] || station.nameJa, sort }
  })
  const nearestStation = stations[0]!.station.nameZh,
    walkMin = stations[0]!.walkMin
  const tags: Tag[] = ['studentOk', 'foreignerOk']
  if (walkMin <= 5) tags.push('nearStation')
  if (n % 3 === 0) tags.push('overseasScreening')
  if (n % 4 === 0) tags.push('noGuarantor')
  for (const [feature, tag] of [
    ['nokey', 'noKeyMoney'],
    ['net', 'freeInternet'],
    ['bath', 'separateBath'],
    ['autolock', 'autoLock'],
    ['lift', 'elevator'],
    ['pets', 'petsOk'],
    ['furnished', 'furnished'],
  ] as const)
    if (has(h, feature) && tags.length < 8) tags.push(tag)
  const built = builds[h.build]!,
    createdAt = new Date(now - (1 + ((n * 73) % 940)) * 3600000).toISOString()
  const confirmed = new Date(
    Math.max(+new Date(createdAt), now - (1 + ((n * 31) % 300)) * 3600000),
  ).toISOString()
  const point = toPoint(h.x, h.y)
  const prefecture = /^(和光|朝霞|川口|新座|所泽)/.test(city)
    ? '埼玉県'
    : /^(浦安|松户|市川)/.test(city)
      ? '千葉県'
      : city.startsWith('川崎')
        ? '神奈川県'
        : '東京都'
  return {
    id,
    art: cityArt(n),
    title: nearestStation + ' · ' + layout + ' ' + String(n + 1).padStart(4, '0'),
    agent,
    agentId: agent.id,
    school: '',
    firstSchool: null,
    firstSchoolId: null,
    nearestStation,
    stations,
    walkMin,
    prefecture,
    city,
    addressPublic: prefecture + city + ' · ' + nearestStation,
    ...point,
    buildingName: null,
    layout,
    sizeSqm: h.sqm,
    floor: h.floor,
    totalFloors: h.floors,
    orientation: faces[h.face]!,
    structure: built === 'light' ? 'light_steel' : built,
    builtYear: h.built,
    rent: h.rent,
    mgmtFee: h.fee,
    monthly: h.monthly,
    tags,
    description: cityText(n, 'ja'),
    sourceLocale: 'ja',
    status: 'published',
    photos: [],
    ...cardMoney({ rent: h.rent, mgmtFee: h.fee }, cityBill(h).items),
    availableFrom: new Date(now + ((n * 17) % 35) * 86400000).toISOString().slice(0, 10),
    viewCount: 0,
    createdAt,
    updatedAt: createdAt,
    publishedAt: createdAt,
    availabilityConfirmedAt: confirmed,
  }
}
