import { gzip } from 'node:zlib'
import { promisify } from 'node:util'
import { empty, type Inventory } from '@iesora/shared'
import { db } from './db.js'
import { route } from './http.js'
import { cardAgent } from './core.js'
import { cardCosts, live, onShelf } from './properties.js'
import { publicUrl } from './files.js'

const compress = promisify(gzip)
// Fully public data only. Avoid repeating the same stops, school and agency for thousands of units.
async function inventory(): Promise<Inventory> {
  const [homes, schools, stations, agents] = await Promise.all([
    db.property.findMany({
      where: onShelf,
      orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
      select: {
        id: true,
        title: true,
        agentId: true,
        firstSchoolId: true,
        buildingName: true,
        prefecture: true,
        city: true,
        addressPublic: true,
        lat: true,
        lng: true,
        layout: true,
        sizeSqm: true,
        floor: true,
        totalFloors: true,
        orientation: true,
        structure: true,
        builtYear: true,
        rent: true,
        mgmtFee: true,
        availableFrom: true,
        tags: true,
        description: true,
        sourceLocale: true,
        status: true,
        art: true,
        createdAt: true,
        publishedAt: true,
        updatedAt: true,
        viewCount: true,
        availabilityConfirmedAt: true,
        stations: {
          select: { stationId: true, line: true, walkMin: true, sort: true },
          orderBy: { sort: 'asc' },
        },
        photos: { select: { fileKey: true, kind: true, sort: true, room: true }, orderBy: { sort: 'asc' } },
      },
    }),
    db.school.findMany({ orderBy: { nameZh: 'asc' } }),
    db.station.findMany({ orderBy: { nameJa: 'asc' } }),
    db.agent.findMany({
      where: { verifyStatus: 'approved', user: { status: 'active' } },
      select: cardAgent,
    }),
  ])
  const counts = new Map<string, number>()
  const bySchool = new Map<string, number>()
  for (const home of homes) {
    counts.set(home.agentId, (counts.get(home.agentId) ?? 0) + 1)
    if (home.firstSchoolId) bySchool.set(home.firstSchoolId, (bySchool.get(home.firstSchoolId) ?? 0) + 1)
  }
  const rows = await cardCosts(homes)
  const items = rows.map((p) => ({
    ...p,
    sizeSqm: Number(p.sizeSqm),
    photos: p.photos.map((f) => ({
      ...f,
      url: publicUrl(f.fileKey),
      thumbnailUrl: publicUrl(f.fileKey, 400),
    })),
  }))
  // Dates and decimal values take the same wire representation as GET /properties/:id.
  return {
    items: items as unknown as Inventory['items'],
    schools: schools.map((s) => ({ ...s, propertyCount: bySchool.get(s.id) ?? 0 })),
    stations,
    agents: agents.map((a) => ({
      ...a,
      verified: true,
      rating: Number(a.rating),
      activeListings: counts.get(a.id) ?? 0,
    })),
  }
}
let batch: Promise<Buffer> | undefined
route(
  'get',
  '/discovery',
  'public',
  '地图与推荐共用的公开房源、车站和学校',
  empty,
  async ({ req, res }) => {
    // Only combine overlapping requests. Never serve a stale listing after an agent removes it.
    batch ??= inventory()
      .then((data) => Buffer.from(JSON.stringify(data)))
      .finally(() => {
        batch = undefined
      })
    const bytes = await batch
    res.type('application/json').vary('Accept-Encoding')
    if (req.acceptsEncodings('gzip', 'identity') === 'gzip')
      res.set('Content-Encoding', 'gzip').send(await compress(bytes, { level: 3 }))
    else res.send(bytes)
  },
  'Inventory',
)
route(
  'get',
  '/me/archived-favorites',
  'student',
  '已下架的收藏，仅显示收藏编号和状态',
  empty,
  async ({ user }) => {
    const saved = await db.favorite.findMany({
      where: { userId: user.id, NOT: { property: live } },
      select: { propertyId: true, createdAt: true, monthly: true },
      orderBy: { createdAt: 'desc' },
    })
    return { items: saved }
  },
  'ArchivedFavorites',
)
