import { parse } from 'csv-parse/sync'
import { z } from 'zod'
import { agreementInput, attachInput, empty, listingInput, page, translationInput } from '@iesora/shared'
import { db } from './db.js'
import { route } from './http.js'
import {
  HttpError,
  audit,
  cardAgent,
  check,
  digest,
  fail,
  found,
  lock,
  pageArgs,
  pageResult,
  transaction,
} from './core.js'
import { objects, owned } from './files.js'
import { costs, live, ownProperty, saveListing } from './properties.js'
import { threadFor } from './chat.js'
import { adapters } from './services.js'
import { csvText, fromSheet, isSheet } from './listingSheet.js'

route(
  'get',
  '/agents',
  'public',
  '有成交的中介排行',
  page,
  async ({ input }) => {
    const list = await db.agent.findMany({
      where: { verifyStatus: 'approved', dealCount: { gt: 0 } },
      select: { ...cardAgent, _count: { select: { properties: { where: { status: 'published' } } } } },
      ...pageArgs(input),
      orderBy: [{ dealCount: 'desc' }, { rating: 'desc' }, { creditScore: 'desc' }, { id: 'asc' }],
    })
    return pageResult(
      list.map(({ _count, ...a }) => ({ ...a, activeListings: _count.properties, verified: true })),
      input,
    )
  },
  'Agent[]',
)
route(
  'get',
  '/agents/:id/reviews',
  'public',
  '查看已公开评价',
  page,
  async ({ id, input }) => {
    const agent = found(await db.agent.findFirst({ where: { id, verifyStatus: 'approved' } }))
    const items = await db.review.findMany({
      where: { revieweeId: agent.userId, revealedAt: { not: null } },
      select: {
        id: true,
        stars: true,
        body: true,
        revealedAt: true,
        reviewer: { select: { nickname: true } },
      },
      ...pageArgs(input),
    })
    return pageResult(items, input)
  },
  'Review[]',
)
route(
  'get',
  '/partner/agreements',
  'agent',
  '合作合同列表',
  page,
  async ({ agentId, input }) =>
    pageResult(await db.partnerAgreement.findMany({ where: { agentId }, ...pageArgs(input) }), input),
  'PartnerAgreement[]',
)
route(
  'post',
  '/partner/agreements',
  'agent',
  '追加合作合同',
  agreementInput,
  ({ input, user, agentId }) =>
    transaction(async (tx) => {
      await owned(tx, user.id, [input.fileKey], 'contract')
      const agreement = await tx.partnerAgreement.create({
        data: {
          ...input,
          agentId,
          uploadedBy: user.id,
          startsOn: new Date(input.startsOn),
          endsOn: input.endsOn ? new Date(input.endsOn) : null,
        },
      })
      await audit(tx, user.id, 'agreement.add', 'agreement', agreement.id)
      return agreement
    }),
  'PartnerAgreement',
)
route(
  'post',
  '/properties/:id/duplicate',
  'agent',
  '同栋复制，返回待补楼层和租金的表单',
  empty,
  async ({ agentId, id }) => {
    const p = await ownProperty(db, id, agentId)
    const stations = await db.propertyStation.findMany({
      where: { propertyId: id },
      select: { stationId: true, line: true, walkMin: true, sort: true },
    })
    const photos = await db.propertyPhoto.findMany({
      where: { propertyId: id },
      select: { fileKey: true, kind: true, sort: true },
    })
    const items = await costs(db, id)
    const source = {
      ...p,
      sizeSqm: Number(p.sizeSqm),
      availableFrom: null,
      schoolId: p.firstSchoolId,
      stations,
      photos,
      costItems: items.items.map(({ code, label, months, amount, refundable, confirmed }) => ({
        code,
        label,
        months,
        amount: months != null || code === 'firstRent' ? null : amount,
        refundable,
        confirmed,
      })),
    }
    const values = Object.fromEntries(
      Object.keys(listingInput.shape).map((k) => [k, source[k as keyof typeof source]]),
    )
    return { draft: { ...values, floor: null, rent: null }, missingFields: ['floor', 'rent'] }
  },
  'Duplicate',
)
function fromCsv(line: Record<string, string>) {
  const numeric = new Set(['lat', 'lng', 'rent', 'mgmtFee', 'floor', 'totalFloors', 'builtYear', 'sizeSqm'])
  const draft: Record<string, unknown> = Object.create(null)
  for (const [k, v] of Object.entries(line)) {
    if (!v || ['stationId', 'walkMin', 'line'].includes(k)) continue
    if (numeric.has(k)) draft[k] = Number(v)
    else if (k === 'tags') draft.tags = v.split('|').map((s) => s.trim())
    else if (['stations', 'photos', 'costItems'].includes(k)) draft[k] = JSON.parse(v)
    else draft[k] = v
  }
  draft.stations ??= [{ stationId: line.stationId, walkMin: Number(line.walkMin), line: line.line }]
  return listingInput.parse(draft)
}
route(
  'post',
  '/partner/properties/import',
  'agent',
  'CSV 分行校验并创建草稿，最多 200 行',
  attachInput,
  async ({ user, input, agentId }) => {
    const files = await owned(db, user.id, [input.fileKey], 'property')
    check(files?.[0]?.mime === 'text/csv', '需要 CSV 文件')
    let records: Record<string, string>[]
    try {
      records = parse(csvText(Buffer.from(await objects.read(input.fileKey))), {
        columns: true,
        bom: true,
        trim: true,
        skip_empty_lines: true,
        to: 201,
        max_record_size: 100000,
      })
    } catch {
      fail(422, 'csv', 'CSV 格式无效')
    }
    check(records.length > 0 && records.length <= 200, 'CSV 必须包含 1 至 200 行数据')
    const rows = []
    for (const [i, raw] of records.entries()) {
      const line = i + 2
      try {
        const sheet = isSheet(raw) ? await fromSheet(raw) : undefined
        const d = fromCsv(sheet?.row ?? raw)
        const same = await db.property.findFirst({
          where: { agentId, title: d.title, status: { not: 'deleted' } },
        })
        const p = await transaction((tx) => saveListing(tx, user.id, agentId, d))
        rows.push({
          line,
          ok: true,
          propertyId: p.id,
          errors: [],
          warnings: [
            ...(same ? ['同名房源已存在，请核对'] : []),
            ...(sheet && !sheet.placed
              ? ['緯度・経度が空のため駅の位置で登録しました。公開前に地図で直してください']
              : []),
          ],
        })
      } catch (e) {
        const errors =
          e instanceof z.ZodError
            ? e.issues.map((x) => x.path.join('.') + ': ' + x.message)
            : e instanceof HttpError
              ? [e.message]
              : ['数据格式、车站或图片归属有误']
        rows.push({ line, ok: false, errors, warnings: [] })
      }
    }
    return { rows }
  },
  'CsvResult',
)
route(
  'post',
  '/translations',
  'login',
  '按原文摘要缓存翻译',
  translationInput,
  async ({ user, input }) => {
    const { targetType, targetId, field, targetLocale } = input
    let source: string, preset: string | undefined
    if (targetType === 'property') {
      check(field === 'description' || field === 'title')
      const p = found(await db.property.findFirst({ where: { ...live, id: targetId } }))
      source = p[field]
      preset =
        p.sourceLocale === targetLocale
          ? source
          : field === 'description'
            ? (p.i18nJson as Record<string, string>)?.[targetLocale]
            : undefined
    } else if (targetType === 'message') {
      check(field === 'body')
      const m = found(await db.message.findFirst({ where: { id: targetId, type: 'text' } }))
      await threadFor(db, m.threadId, user)
      source = m.body!
    } else {
      check(field === 'body')
      const r = found(await db.review.findFirst({ where: { id: targetId, revealedAt: { not: null } } }))
      source = r.body
    }
    const key = { ...input, sourceHash: digest(source) }
    return transaction(async (tx) => {
      await lock(tx, 'translation:' + JSON.stringify(key))
      const cache = await tx.translation.findUnique({
        where: { targetType_targetId_field_targetLocale_sourceHash: key },
      })
      if (cache) return { text: cache.text, cached: true }
      const text = await adapters.translate(source, targetLocale, preset)
      await tx.translation.create({ data: { ...key, text } })
      return { text, cached: false }
    })
  },
  'Translation',
)
