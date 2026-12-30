import { z } from 'zod'
import { Prisma, type Property, type PropertyStatus } from '@prisma/client'
import {
  calculateItems,
  commute,
  empty,
  enums,
  extractInput,
  filters,
  hideInput,
  listingInput,
  page,
  schoolInput,
  searchInput,
  sumCosts,
  type CostInput,
} from '@iesora/shared'
import { db } from './db.js'
import { route } from './http.js'
import {
  allow,
  audit,
  cardAgent,
  change,
  check,
  conflict,
  fail,
  found,
  lock,
  newest,
  pageArgs,
  pageResult,
  paginate,
  transaction,
  mac,
  type Tx,
} from './core.js'
import { owned, publicUrl } from './files.js'
import { adapters } from './services.js'

export const live = {
  status: 'published',
  agent: { verifyStatus: 'approved', user: { status: 'active' } },
} satisfies Prisma.PropertyWhereInput
export const withListing = {
  stations: { orderBy: { sort: 'asc' }, include: { station: true } },
  photos: { orderBy: { sort: 'asc' } },
  firstSchool: true,
  agent: { select: { ...cardAgent, verifyStatus: true } },
} satisfies Prisma.PropertyInclude
type Listing = Prisma.PropertyGetPayload<{ include: typeof withListing }>
export function project(row: Listing, privileged = false) {
  const { addressFull, delistReason, delistNote, rejectReason, needsReview, i18nJson, ...fields } = row
  const { photos, stations } = fields
  const { verifyStatus, ...agent } = fields.agent
  return {
    ...fields,
    agent: { ...agent, verified: verifyStatus === 'approved' },
    ...(privileged ? { addressFull, delistReason, delistNote, rejectReason, needsReview } : {}),
    sizeSqm: Number(fields.sizeSqm),
    monthly: row.rent + row.mgmtFee,
    nearestStation: stations[0]?.station.nameZh ?? '',
    walkMin: stations[0]?.walkMin ?? 0,
    school: row.firstSchool?.nameZh ?? '',
    photos: photos.map((p) => ({
      ...p,
      url: publicUrl(p.fileKey),
      thumbnailUrl: publicUrl(p.fileKey, 400),
    })),
  }
}
export async function costs(tx: Tx, ownerId: string, ownerType: 'property' | 'contract' = 'property') {
  return sumCosts(
    (await tx.costItem.findMany({ where: { ownerId, ownerType }, orderBy: { sort: 'asc' } })).map((i) => ({
      ...i,
      months: i.months == null ? null : Number(i.months),
    })),
  )
}
export async function setCosts(
  tx: Tx,
  ownerId: string,
  ownerType: 'property' | 'contract',
  rent: number,
  mgmtFee: number,
  values: CostInput[],
) {
  const base = [
    'firstRent',
    'mgmtFee',
    'deposit',
    'keyMoney',
    'agencyFee',
    'guarantorFee',
    'fireInsurance',
    'keyExchange',
  ] as const
  const items: CostInput[] = []
  for (const code of base) {
    const matches = values.filter((x) => x.code === code)
    check(matches.length <= 1, '费用项目重复')
    const entry = matches[0]
    items.push(
      entry ??
        (code === 'firstRent'
          ? { code, months: 1 }
          : code === 'mgmtFee'
            ? { code, amount: mgmtFee }
            : { code }),
    )
  }
  items.push(...values.filter((c) => c.code === 'other'))
  const data = calculateItems(rent, items).map((c) => ({ ...c, ownerType, ownerId }))
  await tx.costItem.deleteMany({ where: { ownerType, ownerId } })
  await tx.costItem.createMany({ data })
}
const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s・]/g, '')
    .replace(/[ァ-ヶ]/g, (x) => String.fromCharCode(x.charCodeAt(0) - 96))
function match(q: string, parts: (string | null | undefined)[]) {
  return !q || parts.some((s) => s && normalize(s).includes(q))
}
function hasName(
  r: { nameJa: string; nameZh: string; nameKana: string; aliases: string[]; nameEn?: string | null },
  q: string,
) {
  return match(q, [r.nameJa, r.nameZh, r.nameKana, r.nameEn, ...r.aliases])
}
function near(
  p: { firstSchoolId: string | null; lat: number; lng: number },
  s: { id: string; lat: number; lng: number },
) {
  return p.firstSchoolId === s.id || commute(p, s).meters <= 5000
}
route(
  'get',
  '/stations',
  'public',
  '按日中名称、读音和别名查车站',
  searchInput,
  async ({ input }) => {
    const q = normalize(input.q ?? '')
    return paginate(
      (await db.station.findMany({ orderBy: { nameJa: 'asc' } })).filter(
        (s) => hasName(s, q) || match(q, s.lines),
      ),
      input,
    )
  },
  'Station[]',
)
async function schoolList(input: z.output<typeof schoolInput>, id?: string) {
  const [schools, homes] = await Promise.all([
    db.school.findMany({
      where: { id, type: input.type, prefecture: input.prefecture },
      orderBy: { nameZh: 'asc' },
    }),
    db.property.findMany({ where: live, select: { lat: true, lng: true, firstSchoolId: true } }),
  ])
  const q = normalize(input.q ?? '')
  return schools
    .filter((s) => hasName(s, q))
    .map((s) => ({ ...s, propertyCount: homes.filter((p) => near(p, s)).length }))
    .sort((a, b) => b.propertyCount - a.propertyCount)
}
route(
  'get',
  '/schools',
  'public',
  '学校目录与周边房源数量',
  schoolInput,
  async ({ input }) => paginate(await schoolList(input), input),
  'School[]',
)
route(
  'get',
  '/schools/:id',
  'public',
  '学校详情',
  empty,
  async ({ id }) => found((await schoolList({ limit: 1 }, id))[0]),
  'School',
)
export async function listings(input: z.output<typeof filters>) {
  const school = input.schoolId
    ? found(await db.school.findUnique({ where: { id: input.schoolId } }))
    : null
  const q = normalize(input.q ?? ''),
    area = normalize(input.area ?? '')
  const data = await db.property.findMany({
    where: {
      ...live,
      agentId: input.agentId,
      layout: input.layouts ? { in: input.layouts } : undefined,
      tags: input.tags ? { hasEvery: input.tags } : undefined,
      sizeSqm: { gte: input.sizeMin, lte: input.sizeMax },
      stations: { some: { stationId: input.stationId, walkMin: { lte: input.walkMax } } },
    },
    include: withListing,
    orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
  })
  const results = data
    .filter((p) => {
      if (p.rent + p.mgmtFee < (input.rentMin ?? 0) || p.rent + p.mgmtFee > (input.rentMax ?? Infinity))
        return false
      if (!match(area, [p.city, p.prefecture, p.addressPublic])) return false
      if (school && input.mode !== 'all' && !near(p, school)) return false
      return (
        !q ||
        match(q, [p.title, p.city, p.prefecture, p.addressPublic, p.layout]) ||
        p.stations.some((s) => hasName(s.station, q)) ||
        !!(p.firstSchool && hasName(p.firstSchool, q))
      )
    })
    .map((row) => ({ ...project(row), commute: school ? commute(row, school) : undefined }))
  if (input.sort === 'rentAsc') results.sort((a, b) => a.monthly - b.monthly)
  else if (input.sort === 'walkAsc') results.sort((a, b) => a.walkMin - b.walkMin)
  else if (school && input.sort === 'recommended')
    results.sort((a, b) => a.commute!.meters - b.commute!.meters)
  return results
}
async function cardCosts<T extends { id: string }>(result: {
  items: T[]
  total: number
  nextCursor: string | null
}) {
  const rows = await db.costItem.findMany({
    where: { ownerType: 'property', ownerId: { in: result.items.map((p) => p.id) } },
    select: { ownerId: true, confirmed: true, amount: true },
  })
  const groups = new Map<string, typeof rows>()
  for (const item of rows) {
    const entries = groups.get(item.ownerId) ?? []
    entries.push(item)
    groups.set(item.ownerId, entries)
  }
  return {
    ...result,
    items: result.items.map((p) => {
      const items = groups.get(p.id)
      if (!items) return p
      const { total, unconfirmed } = sumCosts(items)
      return { ...p, initialTotal: total, unconfirmedCount: unconfirmed.length }
    }),
  }
}
route(
  'get',
  '/properties',
  'public',
  '按月租含管理费筛选房源',
  filters,
  async ({ input }) => cardCosts(paginate(await listings(input), input)),
  'Property[]',
)
route(
  'get',
  '/schools/:id/properties',
  'public',
  '学校周边与估算通勤',
  filters,
  async ({ input, id }) => cardCosts(paginate(await listings({ ...input, schoolId: id }), input)),
  'Property[]',
)
route(
  'get',
  '/properties/facets',
  'public',
  '区域、户型、标签分布',
  filters,
  async ({ input }) => {
    const rows = await listings(input)
    const count = (names: string[]) => {
      const map: Record<string, number> = Object.create(null)
      for (const value of names) map[value] = (map[value] ?? 0) + 1
      return map
    }
    return {
      areas: count(rows.map((x) => x.city)),
      layouts: count(rows.map((x) => x.layout)),
      tags: count(rows.flatMap((x) => x.tags)),
    }
  },
  'Facets',
)
export async function listingFor(tx: Tx, id: string, agentId?: string, admin = false) {
  const row = found(
    await tx.property.findFirst({ where: { id, status: { not: 'deleted' } }, include: withListing }),
  )
  const privileged = admin || row.agentId === agentId
  if (!privileged && (row.status !== 'published' || !(await tx.property.count({ where: { id, ...live } }))))
    fail(404, 'not_found', '该房源已下架')
  if (agentId && agentId !== row.agentId && !admin) allow(false)
  const property = project(row, privileged)
  return { property, agent: property.agent, costs: await costs(tx, id) }
}
route(
  'get',
  '/properties/:id',
  'public',
  '房源详情、费用与中介',
  empty,
  async ({ id, viewer, req }) => {
    const agentId =
      viewer?.role === 'agent' && viewer.agent?.verifyStatus === 'approved' ? viewer.agent.id : undefined
    const info = await listingFor(db, id, agentId, viewer?.role === 'admin')
    const visitor = mac('visit:' + (viewer?.id ?? req.ip + '|' + req.get('user-agent')))
    if (info.property.status === 'published') {
      await transaction(async (tx) => {
        await lock(tx, 'view:' + id + ':' + visitor)
        const prior = await tx.propertyView.findUnique({
          where: { propertyId_visitor: { propertyId: id, visitor } },
        })
        if (prior && +prior.seenAt > Date.now() - 1800000) return
        await tx.propertyView.upsert({
          where: { propertyId_visitor: { propertyId: id, visitor } },
          update: { seenAt: new Date() },
          create: { propertyId: id, visitor },
        })
        info.property.viewCount = (
          await tx.property.update({ where: { id }, data: { viewCount: { increment: 1 } } })
        ).viewCount
      })
    }
    const isFavorite =
      !!viewer &&
      !!(await db.favorite.findUnique({
        where: { userId_propertyId: { userId: viewer.id, propertyId: id } },
      }))
    // Use the same breakdown as the detail page so both map clients see the same totals.
    const { items, total, unconfirmed } = info.costs
    const property = items.length
      ? { ...info.property, initialTotal: total, unconfirmedCount: unconfirmed.length }
      : info.property
    return { ...info, property, isFavorite }
  },
  'PropertyDetail',
)
route(
  'get',
  '/properties/:id/costs',
  'public',
  '只读费用明细',
  empty,
  async ({ id }) => {
    found(await db.property.findFirst({ where: { id, ...live } }))
    return costs(db, id)
  },
  'Costs',
)
route(
  'get',
  '/me/favorites',
  'login',
  '已收藏的在架房源',
  page,
  async ({ input, user }) => {
    const list = await db.favorite.findMany({
      where: { userId: user.id, property: live },
      include: { property: { include: withListing } },
      orderBy: newest,
    })
    return cardCosts(
      paginate(
        list.map((v) => project(v.property)),
        input,
      ),
    )
  },
  'Property[]',
)
for (const method of ['put', 'delete'] as const)
  route(
    method,
    '/properties/:id/favorite',
    'login',
    method === 'put' ? '收藏' : '取消收藏',
    empty,
    async ({ user, id }) => {
      const pair = { userId: user.id, propertyId: id }
      if (method === 'put') {
        found(await db.property.findFirst({ where: { id, ...live } }))
        await db.favorite.upsert({ where: { userId_propertyId: pair }, create: pair, update: {} })
      } else await db.favorite.deleteMany({ where: pair })
      return { isFavorite: method === 'put' }
    },
    'FavoriteResult',
  )

type NewListing = z.output<typeof listingInput>
type EditListing = Partial<NewListing>
export async function ownProperty(tx: Tx, id: string, agentId: string) {
  const row = found(await tx.property.findFirst({ where: { id, status: { not: 'deleted' } } }))
  allow(row.agentId === agentId)
  return row
}
export const propertyEdges = {
  draft: ['in_review'],
  in_review: ['published', 'rejected'],
  rejected: ['in_review'],
  published: ['hidden', 'rented', 'in_review'],
  hidden: ['published'],
  rented: ['published'],
}
export async function changeProperty(
  tx: Tx,
  p: Property,
  status: PropertyStatus,
  actor: string | null,
  action: string,
  data: Prisma.PropertyUpdateManyMutationInput = {},
) {
  if (status !== 'deleted') change(p.status, status, propertyEdges)
  const result = await tx.property.updateMany({
    where: { id: p.id, status: p.status },
    data: { ...data, status },
  })
  conflict(result.count === 1)
  await audit(
    tx,
    actor,
    action,
    'property',
    p.id,
    { status: p.status },
    { status, reason: data.delistReason ?? data.rejectReason },
  )
}
export async function saveListing(tx: Tx, userId: string, agentId: string, d: EditListing, id?: string) {
  await lock(tx, 'agent:' + agentId)
  if (id) await lock(tx, 'property:' + id)
  const prior = id ? await ownProperty(tx, id, agentId) : null
  const { stations, photos, schoolId, costItems, availableFrom, ...fields } = d
  if (schoolId) found(await tx.school.findUnique({ where: { id: schoolId } }))
  if (photos)
    await owned(
      tx,
      userId,
      photos.map((a) => a.fileKey),
      'property',
      true,
    )
  const patch = {
    ...fields,
    firstSchoolId: schoolId,
    availableFrom: typeof availableFrom === 'string' ? new Date(availableFrom) : availableFrom,
  }
  check((d.floor ?? prior?.floor ?? 0) <= (d.totalFloors ?? prior?.totalFloors ?? 0), '楼层不能高于总层数')
  const important = ['title', 'rent', 'mgmtFee', 'sizeSqm', 'layout'] as const
  let mustReview = !!prior && important.some((k) => d[k] != null && String(d[k]) !== String(prior[k]))
  if (prior && stations) {
    const current = await tx.propertyStation.findMany({
      where: { propertyId: prior.id },
      orderBy: { sort: 'asc' },
    })
    mustReview ||=
      JSON.stringify(current.map((x) => [x.stationId, x.line, x.walkMin, x.sort])) !==
      JSON.stringify(stations.map((x, i) => [x.stationId, x.line, x.walkMin, x.sort ?? i]))
  }
  if (prior && photos) {
    const current = await tx.propertyPhoto.findMany({
      where: { propertyId: prior.id },
      orderBy: { sort: 'asc' },
    })
    mustReview ||=
      JSON.stringify(current.map((x) => [x.fileKey, x.kind, x.sort])) !==
      JSON.stringify(photos.map((x, i) => [x.fileKey, x.kind, x.sort ?? i]))
  }
  if (prior && mustReview)
    conflict(!['hidden', 'rented'].includes(prior.status), '请先重新上架或复制为草稿再编辑关键字段')
  if (prior && mustReview && prior.status === 'published')
    await changeProperty(tx, prior, 'in_review', userId, 'property.resubmit')
  const p = prior
    ? await tx.property.update({
        where: { id: prior.id },
        data: {
          ...patch,
          needsReview: mustReview || prior.needsReview,
          i18nJson: d.description && prior.description !== d.description ? {} : undefined,
        },
      })
    : await tx.property.create({ data: { ...patch, agentId } as Prisma.PropertyUncheckedCreateInput })
  if (stations) {
    await tx.propertyStation.deleteMany({ where: { propertyId: p.id } })
    await tx.propertyStation.createMany({
      data: stations.map((s, i) => ({ ...s, propertyId: p.id, sort: s.sort ?? i })),
    })
  }
  if (photos) {
    await tx.propertyPhoto.deleteMany({ where: { propertyId: p.id } })
    await tx.propertyPhoto.createMany({
      data: photos.map((s, i) => ({ ...s, propertyId: p.id, sort: s.sort ?? i })),
    })
  }
  if (costItems || !prior || d.rent != null || d.mgmtFee != null) {
    const values =
      costItems ??
      (await costs(tx, p.id)).items.map((item) =>
        item.code === 'mgmtFee' ? { ...item, amount: p.mgmtFee } : item,
      )
    await setCosts(tx, p.id, 'property', p.rent, p.mgmtFee, values)
  }
  await audit(tx, userId, prior ? 'property.edit' : 'property.create', 'property', p.id, undefined, {
    status: p.status,
    fields: Object.keys(d),
  })
  return p
}
route(
  'post',
  '/properties',
  'agent',
  '保存草稿',
  listingInput,
  async ({ user, agentId, input }) => {
    const p = await transaction((tx) => saveListing(tx, user.id, agentId, input))
    return (await listingFor(db, p.id, agentId)).property
  },
  'Property',
)
route(
  'patch',
  '/properties/:id',
  'agent',
  '编辑房源，关键字段变化需重审',
  listingInput.partial().strict(),
  async ({ user, agentId, input, id }) => {
    await transaction((tx) => saveListing(tx, user.id, agentId, input, id))
    return (await listingFor(db, id, agentId)).property
  },
  'Property',
)
route(
  'get',
  '/partner/properties',
  'agent',
  '管理自己的房源',
  page.extend({ status: z.enum(enums.PropertyStatus).optional() }),
  async ({ agentId, input }) => {
    const list = await db.property.findMany({
      where: { agentId, status: input.status ?? { not: 'deleted' } },
      include: withListing,
      ...pageArgs(input),
    })
    return pageResult(
      list.map((x) => project(x, true)),
      input,
    )
  },
  'Property[]',
)
for (const action of ['submit', 'republish', 'confirm-available', 'delete'] as const)
  route(
    action === 'delete' ? 'delete' : 'post',
    '/properties/:id' + (action === 'delete' ? '' : '/' + action),
    'agent',
    { submit: '提交审核', republish: '重新上架', 'confirm-available': '确认可租', delete: '软删除' }[
      action
    ],
    empty,
    ({ id, user, agentId }) =>
      transaction(async (tx) => {
        await lock(tx, 'agent:' + agentId)
        await lock(tx, 'property:' + id)
        const p = await ownProperty(tx, id, agentId)
        if (action === 'confirm-available') {
          conflict(p.status === 'published')
          await tx.property.update({ where: { id }, data: { availabilityConfirmedAt: new Date() } })
          await audit(tx, user.id, 'property.available', 'property', id)
        } else {
          if (action === 'submit') conflict(['draft', 'rejected'].includes(p.status))
          if (action === 'republish')
            conflict(
              ['hidden', 'rented'].includes(p.status) && !p.needsReview,
              '改过关键字段，请先重新审核',
            )
          const status = action === 'delete' ? 'deleted' : action === 'submit' ? 'in_review' : 'published'
          await changeProperty(
            tx,
            p,
            status,
            user.id,
            'property.' + action,
            status === 'published'
              ? {
                  publishedAt: new Date(),
                  availabilityConfirmedAt: new Date(),
                  delistReason: null,
                  delistNote: null,
                }
              : { rejectReason: null },
          )
        }
        return tx.property.findUniqueOrThrow({ where: { id } })
      }),
    'Property',
  )
for (const action of ['hide', 'rent-out'])
  route(
    'post',
    '/properties/:id/' + action,
    'agent',
    action === 'hide' ? '下架并记录原因' : '标记已出租',
    hideInput,
    ({ id, user, agentId, input }) =>
      transaction(async (tx) => {
        await lock(tx, 'agent:' + agentId)
        await lock(tx, 'property:' + id)
        const p = await ownProperty(tx, id, agentId)
        conflict(p.status === 'published')
        if (action === 'rent-out') check(input.reason === 'leased', '已租必须使用 leased 原因')
        if (input.inquiryId)
          found(await tx.inquiry.findFirst({ where: { id: input.inquiryId, propertyId: id, agentId } }))
        await changeProperty(
          tx,
          p,
          action === 'hide' ? 'hidden' : 'rented',
          user.id,
          'property.' + action,
          { delistReason: input.reason, delistNote: input.note },
        )
        if (
          input.reason === 'leased' &&
          !(await tx.inquiry.findFirst({
            where: { id: input.inquiryId, propertyId: id, agentId, status: 'signed' },
          }))
        ) {
          const alert = await tx.alert.findFirst({
            where: { propertyId: id, status: 'open', type: 'leased_without_deal' },
          })
          if (!alert) {
            const a = await tx.alert.create({
              data: { agentId, propertyId: id, inquiryId: input.inquiryId, type: 'leased_without_deal' },
            })
            await audit(tx, null, 'alert.open', 'alert', a.id, undefined, { type: a.type })
          }
        }
        return tx.property.findUniqueOrThrow({ where: { id } })
      }),
    'Property',
  )
route(
  'post',
  '/partner/properties/extract',
  'agent',
  '文本识别或图纸预填，仅返回草稿',
  extractInput,
  async ({ user, agentId, input }) => {
    if (input.fileKeys) await owned(db, user.id, input.fileKeys, 'property', input.type === 'image')
    const text = input.text?.replace(/https?:\/\/\S+/gi, '').normalize('NFKC') ?? ''
    const rules: Record<string, unknown> = {}
    if (text) {
      const price = (hit: RegExpMatchArray | null) =>
        hit ? Math.round(Number(hit[1]!.replaceAll(',', '')) * (hit[2] ? 10000 : 1)) : undefined
      rules.rent = price(text.match(/(?:賃料|家賃|月租|租金)[:\s]*([\d,.]+)\s*(万)?/))
      rules.mgmtFee = price(text.match(/(?:管理费|管理費|共益費)[:\s]*([\d,.]+)\s*(万)?/))
      const layout = text.match(/(?:[1-3]L?D?K|1R)/i)?.[0]
      const size = text.match(/([\d.]+)\s*(?:平米|m2|平方)/i)
      const walk = text.match(/(?:徒歩|步行)\s*(\d{1,2})\s*分/)
      const station = (await db.station.findMany()).find((s) =>
        [s.nameJa, s.nameZh, s.nameKana, ...s.aliases].some((x) => normalize(text).includes(normalize(x))),
      )
      const title = text.match(/(?:标题|物件名|房源名)[:\s]*([^\n,， ]{1,80})/)?.[1]
      if (title) rules.title = title
      if (layout) rules.layout = layout.toUpperCase()
      if (size) rules.sizeSqm = Number(size[1])
      if (station)
        rules.stations = [
          { stationId: station.id, line: station.lines[0], walkMin: walk ? Number(walk[1]) : undefined },
        ]
      rules.description = text.slice(0, 6000)
      rules.tags = ['studentOk']
    }
    const ai = await adapters.extract({ ...input, text }).catch(() => null)
    const draft = {
      ...rules,
      ...ai,
      ...(input.type === 'image'
        ? { photos: input.fileKeys?.map((fileKey) => ({ fileKey, kind: 'floorplan' })) }
        : {}),
    } as Record<string, unknown>
    const parsed = listingInput.safeParse(draft)
    const missingFields = parsed.success
      ? []
      : [...new Set(parsed.error.issues.map((i) => i.path.join('.')))]
    const duplicates =
      typeof draft.title === 'string'
        ? await db.property.findMany({
            where: { agentId, title: draft.title, status: { not: 'deleted' } },
            select: { id: true, title: true },
          })
        : []
    const remainingToday = await transaction(async (tx) => {
      await lock(tx, 'extract:' + agentId)
      const since = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)
      const used = await tx.auditLog.count({
        where: {
          actorId: user.id,
          action: 'property.extract',
          createdAt: { gte: new Date(since + 'T00:00:00+09:00') },
        },
      })
      if (used >= 100) fail(429, 'rate_limited', '今日解析次数已用完')
      await audit(tx, user.id, 'property.extract', 'agent', agentId)
      return 99 - used
    })
    return { draft, missingFields, source: ai ? 'ai' : text ? 'rules' : 'none', duplicates, remainingToday }
  },
  'Extraction',
)
