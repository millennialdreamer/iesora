import { roomEvidence } from './roomEvidence.js'
import { around } from './around.js'
import { z } from 'zod'
import { Prisma, type Property, type PropertyStatus } from '@prisma/client'
import {
  calculateItems,
  cityPropertyId,
  featuredCityNumbers,
  cardMoney,
  empty,
  enums,
  extractInput,
  filters,
  findPlaces,
  foldText,
  hideInput,
  listingInput,
  matchHomes,
  nearSchool,
  page,
  readFilter,
  schoolInput,
  searchInput,
  sumCosts,
  type CostInput,
  type Property as SharedProperty,
  type School,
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
import { raise, suspicions } from './trust.js'
import { adapters } from './services.js'

/** Every home shown here accepts tenants from abroad. */
export const live = {
  status: 'published',
  tags: { has: 'foreignerOk' },
  agent: { verifyStatus: 'approved', user: { status: 'active' } },
} satisfies Prisma.PropertyWhereInput
// Filter the old demo range at browse time only. Never delete a listing or break its saved records.
export const onShelf = {
  ...live,
  OR: [
    { id: { lt: cityPropertyId(0) } },
    { id: { gt: cityPropertyId(8999) } },
    { id: { in: featuredCityNumbers().map(cityPropertyId) } },
  ],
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
      ...(p.stagedKey ? { stagedUrl: publicUrl(p.stagedKey) } : {}),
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
route(
  'get',
  '/stations',
  'public',
  '按日中名称、读音和别名查车站',
  searchInput,
  async ({ input }) => {
    const all = await db.station.findMany({ orderBy: { nameJa: 'asc' } })
    const line = foldText(input.q ?? '')
    if (!line) return paginate(all, input)
    const named = findPlaces(all, input.q!)
    const served = all.filter((s) => !named.includes(s) && s.lines.some((l) => foldText(l).includes(line)))
    return paginate([...named, ...served], input)
  },
  'Station[]',
)
async function schoolList(input: z.output<typeof schoolInput>, id?: string) {
  const [schools, homes] = await Promise.all([
    db.school.findMany({
      where: { id, type: input.type, prefecture: input.prefecture },
      orderBy: { nameZh: 'asc' },
    }),
    db.property.findMany({ where: onShelf, select: { lat: true, lng: true, firstSchoolId: true } }),
  ])
  const counted = schools
    .map((s) => ({ ...s, propertyCount: homes.filter((p) => nearSchool(p, s)).length }))
    .sort((a, b) => b.propertyCount - a.propertyCount)
  return foldText(input.q ?? '') ? findPlaces(counted, input.q!) : counted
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
  const wanted = [input.schoolId, input.school2].filter((id): id is string => !!id)
  const schools = await db.school.findMany({ where: { id: { in: wanted } } })
  for (const id of wanted) found(schools.find((s) => s.id === id))
  const data = await db.property.findMany({
    where: { ...onShelf, agentId: input.agentId },
    include: withListing,
    orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
  })
  const values: Record<string, unknown> = input
  const filter = readFilter(
    { get: (key) => (values[key] == null ? null : String(values[key])) },
    schools as unknown as School[],
  )
  // Prisma dates are compared as the strings the clients receive.
  const rows = JSON.parse(
    JSON.stringify(await cardCosts(data.map((row) => project(row)))),
  ) as SharedProperty[]
  return matchHomes(rows, filter)
}
/** Money shown on cards comes from the same breakdown as the detail page. */
export async function cardCosts<T extends { id: string; rent: number; mgmtFee: number }>(homes: T[]) {
  const rows = await db.costItem.findMany({
    where: { ownerType: 'property', ownerId: { in: homes.map((p) => p.id) } },
    select: { ownerId: true, code: true, confirmed: true, amount: true, refundable: true },
  })
  const groups = new Map<string, typeof rows>()
  for (const item of rows) groups.set(item.ownerId, [...(groups.get(item.ownerId) ?? []), item])
  return homes.map((p) => {
    const items = groups.get(p.id)
    return items ? { ...p, ...cardMoney(p, items) } : p
  })
}
route(
  'get',
  '/properties',
  'public',
  '按月租含管理费筛选房源',
  filters,
  async ({ input }) => paginate(await listings(input), input),
  'Property[]',
)
route(
  'get',
  '/schools/:id/properties',
  'public',
  '学校周边与估算通勤',
  filters,
  async ({ input, id }) => paginate(await listings({ ...input, schoolId: id }), input),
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
    const { items } = info.costs
    const property = items.length ? { ...info.property, ...cardMoney(info.property, items) } : info.property
    const evidence = await roomEvidence(property.photos)
    return { ...info, property: evidence ? { ...property, roomEvidence: evidence } : property, isFavorite }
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
  '/properties/:id/around',
  'public',
  '周边店铺、医院、派出所和官方洪水浸水深度',
  empty,
  async ({ id }) => {
    const home = found(
      await db.property.findFirst({ where: { id, ...live }, select: { lat: true, lng: true } }),
    )
    return around(home.lat, home.lng)
  },
  'Around',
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
    return paginate(await cardCosts(list.map((v) => project(v.property))), input)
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
        const p = found(await db.property.findFirst({ where: { id, ...live } }))
        await db.favorite.upsert({
          where: { userId_propertyId: pair },
          create: { ...pair, monthly: p.rent + p.mgmtFee },
          update: {},
        })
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
  hidden: ['published', 'in_review'],
  rented: ['published', 'in_review'],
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
      photos.flatMap((a) => (a.stagedKey ? [a.fileKey, a.stagedKey] : [a.fileKey])),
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
      JSON.stringify(current.map((x) => [x.fileKey, x.kind, x.sort, x.stagedKey])) !==
      JSON.stringify(photos.map((x, i) => [x.fileKey, x.kind, x.sort ?? i, x.stagedKey ?? null]))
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
  page.extend({
    q: z.string().trim().max(120).optional(),
    status: z.enum(enums.PropertyStatus).optional(),
  }),
  async ({ agentId, input }) => {
    const list = await db.property.findMany({
      where: {
        agentId,
        status: input.status ?? { not: 'deleted' },
        OR: input.q
          ? [
              { title: { contains: input.q, mode: 'insensitive' } },
              { addressPublic: { contains: input.q, mode: 'insensitive' } },
              { addressFull: { contains: input.q, mode: 'insensitive' } },
            ]
          : undefined,
      },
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
          if (action !== 'delete') check(p.tags.includes('foreignerOk'), '本站只收外国人可租的房源')
          if (action === 'submit') conflict(['draft', 'rejected'].includes(p.status))
          if (action === 'republish')
            conflict(
              ['hidden', 'rented'].includes(p.status) && !p.needsReview,
              '改过关键字段，请先重新审核',
            )
          const marks = action === 'delete' ? [] : await suspicions(tx, p)
          if (marks.length) await raise(tx, p, marks)
          // A doubtful listing never goes straight back online: a person looks first.
          const status =
            action === 'delete'
              ? 'deleted'
              : action === 'submit' || marks.length
                ? 'in_review'
                : 'published'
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
        [s.nameJa, s.nameZh, s.nameKana, ...s.aliases].some((x) => foldText(text).includes(foldText(x))),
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
