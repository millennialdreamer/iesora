/** Local, additive V3 fixtures. The isolated v1 test seeder remains deliberately small. */
import { db } from '../apps/api/src/db'
import { homes, agents, priceSheets, translation } from '../apps/web/src/experience/catalog'
import { cityListing, cityBill, cityText } from '../apps/web/src/city/listing'
import { world } from '../apps/web/src/city/world'
import { featuredCityNumbers, cityNumber, type Property } from '@iesora/shared'
import { rows } from '../apps/api/prisma/rooms'
import type { Prisma } from '@prisma/client'
async function seed() {
  const url = new URL(process.env.DATABASE_URL!)
  if (
    process.env.NODE_ENV === 'production' ||
    process.env.DEMO_AUTH !== 'true' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  )
    throw Error('Local demo only')
  const owners = await db.agent.findMany({
    where: { licenseNo: { startsWith: 'SAMPLE-TK-00' } },
    select: { licenseNo: true, id: true },
  })
  const ids = agents.map((_, i) => owners.find((x) => x.licenseNo === 'SAMPLE-TK-00' + (i + 1))?.id)
  if (ids.some((x) => !x)) throw Error('Run the original demo seed first')
  const schoolIds = new Map((await db.school.findMany()).map((s) => [s.nameJa, s.id]))
  const now = Date.now()
  await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(7139256)`
      const known = new Set((await tx.property.findMany({ select: { id: true } })).map((p) => p.id))
      const catalog = [
        ...homes.slice(rows.length),
        ...featuredCityNumbers().map((n) => cityListing(n, agents, now)),
      ].filter((p) => !known.has(p.id))
      console.log('V3 new homes:', catalog.length)
      const stops = new Map(catalog.flatMap((h) => h.stations.map(({ station: s }) => [s.id, s] as const)))
      if (stops.size) await tx.station.createMany({ data: [...stops.values()], skipDuplicates: true })
      for (let i = 0; i < catalog.length; i += 320) {
        const batch = catalog.slice(i, i + 320)
        const properties = batch.map((p: Property): Prisma.PropertyCreateManyInput => {
          const n = cityNumber(p.id)
          const {
            id,
            title,
            city,
            prefecture,
            addressPublic,
            lat,
            lng,
            layout,
            sizeSqm,
            floor,
            totalFloors,
            orientation,
            builtYear,
            rent,
            mgmtFee,
            tags,
            description,
            art,
          } = p
          return {
            id,
            title,
            city,
            prefecture,
            addressPublic,
            lat,
            lng,
            layout,
            sizeSqm,
            floor,
            totalFloors,
            orientation,
            builtYear,
            rent,
            mgmtFee,
            tags,
            description,
            art,
            structure: p.structure as Prisma.PropertyCreateManyInput['structure'],
            addressFull: addressPublic + '（虚构示例）',
            agentId: ids[agents.indexOf(p.agent)]!,
            firstSchoolId: p.firstSchool ? schoolIds.get(p.firstSchool.nameJa) : null,
            i18nJson: {
              ja: description,
              zh: n === undefined ? translation(p, 'zh') : cityText(n, 'zh'),
              en: n === undefined ? translation(p, 'en') : cityText(n, 'en'),
            },
            status: 'published',
            publishedAt: p.publishedAt,
            createdAt: p.createdAt,
            availableFrom: p.availableFrom ? new Date(p.availableFrom) : null,
            availabilityConfirmedAt: p.availabilityConfirmedAt,
          }
        })
        await tx.property.createMany({ data: properties })
        await tx.propertyStation.createMany({
          data: batch.flatMap((p) =>
            p.stations.map(({ stationId, line, walkMin, sort }) => ({
              propertyId: p.id,
              stationId,
              line,
              walkMin,
              sort,
            })),
          ),
        })
        await tx.costItem.createMany({
          data: batch.flatMap((p) => {
            const n = cityNumber(p.id)
            const fees = n === undefined ? priceSheets.get(p.id)! : cityBill(world().homes[n]!)
            return fees.items.map((item, sort) => ({
              ...item,
              sort,
              ownerType: 'property' as const,
              ownerId: p.id,
            }))
          }),
        })
      }
    },
    { timeout: 180000 },
  )
  console.log('Local properties:', await db.property.count())
}
seed()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
