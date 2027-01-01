import type { Property, School, Station, Agent } from './domain.js'

type Item = Omit<
  Property,
  'agent' | 'monthly' | 'nearestStation' | 'walkMin' | 'school' | 'firstSchool' | 'stations'
> & {
  stations: Omit<Property['stations'][number], 'station'>[]
}
export type Inventory = { items: Item[]; agents: Agent[]; schools: School[]; stations: Station[] }
export type Catalog = { homes: Property[]; schools: School[]; stations: Station[] }
export type ArchivedFavorite = { propertyId: string; createdAt: string; monthly: number | null }
export function unpackInventory({ items, schools, agents, stations }: Inventory): Catalog {
  const stops = new Map(stations.map((s) => [s.id, s])),
    owners = new Map(agents.map((a) => [a.id, a])),
    campus = new Map(schools.map((s) => [s.id, s]))
  const homes: Property[] = []
  for (const row of items) {
    const agent = owners.get(row.agentId)
    if (!agent) continue
    const firstSchool = campus.get(row.firstSchoolId ?? '') ?? null
    const links = row.stations.flatMap((s) => {
      const station = stops.get(s.stationId)
      return station ? [{ ...s, station }] : []
    })
    homes.push({
      ...row,
      agent,
      firstSchool,
      stations: links,
      nearestStation: links[0]?.station.nameZh ?? '',
      walkMin: links[0]?.walkMin ?? 0,
      school: firstSchool?.nameZh ?? '',
      monthly: row.rent + row.mgmtFee,
    })
  }
  return { homes, schools, stations }
}
