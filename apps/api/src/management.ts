import { z } from 'zod'
import {
  agentInput,
  empty,
  enums,
  ledgerFilter,
  page,
  reasonInput,
  reportInput,
  settingsPatch,
  settingsInput,
  text,
  uuid,
} from '@iesora/shared'
import { db } from './db.js'
import { route } from './http.js'
import {
  allow,
  audit,
  cardAgent,
  change,
  conflict,
  found,
  json,
  lock,
  notify,
  settings,
  pageArgs,
  pageResult,
  transaction,
  type Tx,
  type Actor,
} from './core.js'
import { owned } from './files.js'
import { alertFor, ledger } from './inquiries.js'
import { reputation, reverse } from './ledger.js'
import { changeProperty, project, withListing } from './properties.js'
import { threadFor } from './chat.js'

route(
  'get',
  '/system/features',
  'public',
  '公开功能开关',
  empty,
  async () => (await settings()).features,
  'Features',
)
route('get', '/admin/settings', 'admin', '运营设置', empty, () => settings(), 'Settings')
route(
  'patch',
  '/admin/settings',
  'admin',
  '调整业务规则、费率和开关',
  settingsPatch,
  ({ user, input }) =>
    transaction(async (tx) => {
      await lock(tx, 'settings')
      const previous = await settings(tx)
      const updated = settingsInput.parse({
        ...previous,
        ...input,
        features: { ...previous.features, ...input.features },
        billing: { ...previous.billing, ...input.billing },
        credit: { ...previous.credit, ...input.credit },
      })
      for (const k of Object.keys(input) as (keyof typeof updated)[]) {
        const row = await tx.setting.update({
          where: { key: k },
          data: { value: json(updated[k]), updatedBy: user.id },
        })
        await audit(
          tx,
          user.id,
          'settings.' + k,
          'setting',
          row.id,
          { value: previous[k] },
          { value: updated[k] },
        )
      }
      if (input.credit)
        for (const a of await tx.agent.findMany({ orderBy: { id: 'asc' } })) {
          await lock(tx, 'agent:' + a.id)
          await reputation(tx, a.id, updated)
        }
      return updated
    }),
  'Settings',
)
route(
  'get',
  '/admin/overview',
  'admin',
  '审核队列与平台指标',
  empty,
  async () => {
    const [liveListings, inquiries, signed, agents, properties, reports, claims, alerts, disputes] =
      await Promise.all([
        db.property.count({ where: { status: 'published' } }),
        db.inquiry.count(),
        db.inquiry.count({ where: { status: 'signed' } }),
        db.agent.count({ where: { verifyStatus: 'pending' } }),
        db.property.count({ where: { status: 'in_review' } }),
        db.report.count({ where: { status: { in: ['open', 'investigating'] } } }),
        db.inquiryClaim.count({ where: { status: 'pending' } }),
        db.alert.count({ where: { status: 'open' } }),
        db.agentStatement.count({ where: { status: 'disputed' } }),
      ])
    return {
      liveListings,
      inquiries,
      signed,
      pending: { agents, properties, reports, claims, alerts, disputes },
    }
  },
  'AdminOverview',
)
route(
  'get',
  '/admin/audit-logs',
  'admin',
  '审计日志',
  page.extend({ targetId: uuid.optional(), targetType: text(80).optional(), action: text(90).optional() }),
  async ({ input }) =>
    pageResult(
      await db.auditLog.findMany({
        where: { targetId: input.targetId, targetType: input.targetType, action: input.action },
        ...pageArgs(input),
      }),
      input,
    ),
  'AuditLog[]',
)
route(
  'post',
  '/agents/apply',
  'login',
  '申请成为中介',
  agentInput,
  ({ input, user }) =>
    transaction(async (tx) => {
      allow(user.role === 'student')
      await lock(tx, 'user:' + user.id)
      const prior = await tx.agent.findUnique({ where: { userId: user.id } })
      conflict(!prior || ['none', 'rejected'].includes(prior.verifyStatus))
      await owned(tx, user.id, [input.licenseFileKey], 'license')
      const { consent, ...values } = input
      const agent = await tx.agent.upsert({
        where: { userId: user.id },
        create: { ...values, userId: user.id, verifyStatus: 'pending' },
        update: { ...values, verifyStatus: 'pending', rejectReason: null },
      })
      await audit(
        tx,
        user.id,
        'agent.apply',
        'agent',
        agent.id,
        { verifyStatus: prior?.verifyStatus ?? 'none' },
        { verifyStatus: 'pending', consent },
      )
      return agent
    }),
  'AgentPrivate',
)
route(
  'get',
  '/me/agent',
  'login',
  '查看中介审核进度',
  empty,
  ({ user }) => user.agent ?? { verifyStatus: 'none', rejectReason: null },
  'AgentPrivate',
)
route(
  'get',
  '/admin/agents',
  'admin',
  '审核中介列表',
  page.extend({ status: z.enum(enums.VerifyStatus).optional() }),
  async ({ input }) =>
    pageResult(
      await db.agent.findMany({ where: { verifyStatus: input.status }, ...pageArgs(input) }),
      input,
    ),
  'AgentPrivate[]',
)
for (const [act, status] of [
  ['approve', 'approved'],
  ['reject', 'rejected'],
  ['revoke', 'revoked'],
] as const)
  route(
    'post',
    '/admin/agents/:id/' + act,
    'admin',
    { approve: '批准中介', reject: '驳回中介', revoke: '撤销资质' }[act],
    reasonInput,
    ({ input, user, id }) =>
      transaction(async (tx) => {
        await lock(tx, 'agent:' + id)
        const agent = found(await tx.agent.findUnique({ where: { id } }))
        change(agent.verifyStatus, status, { pending: ['approved', 'rejected'], approved: ['revoked'] })
        const updated = await tx.agent.update({
          where: { id },
          data: { verifyStatus: status, rejectReason: status === 'approved' ? null : input.reason },
        })
        if (status === 'revoked') {
          const rows = await tx.property.findMany({ where: { agentId: id, status: 'published' } })
          for (const p of rows)
            await changeProperty(tx, p, 'hidden', user.id, 'property.agent-revoked', {
              delistReason: 'withdrawn',
            })
        }
        await tx.user.update({
          where: { id: agent.userId },
          data: { role: status === 'approved' ? 'agent' : 'student' },
        })
        await audit(
          tx,
          user.id,
          'agent.' + act,
          'agent',
          id,
          { verifyStatus: agent.verifyStatus },
          { verifyStatus: status, reason: input.reason },
        )
        await notify(tx, agent.userId, 'agent.' + status, { reason: input.reason })
        return updated
      }),
    'AgentPrivate',
  )
route(
  'get',
  '/admin/properties',
  'admin',
  '房源审核列表',
  page.extend({
    q: z.string().trim().max(120).optional(),
    status: z.enum(enums.PropertyStatus).optional(),
  }),
  async ({ input }) => {
    const rows = await db.property.findMany({
      where: {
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
    const open = await db.alert.findMany({
      where: { type: 'suspicious_listing', status: 'open', propertyId: { in: rows.map((r) => r.id) } },
    })
    return pageResult(
      rows.map((r) => ({
        ...project(r, true),
        suspicion: open.find((a) => a.propertyId === r.id)?.note ?? null,
      })),
      input,
    )
  },
  'Property[]',
)
for (const act of ['approve', 'reject'])
  route(
    'post',
    '/admin/properties/:id/' + act,
    'admin',
    act === 'approve' ? '通过审核' : '驳回房源',
    reasonInput,
    ({ user, id, input }) =>
      transaction(async (tx) => {
        const prior = found(await tx.property.findUnique({ where: { id } }))
        await lock(tx, 'agent:' + prior.agentId)
        const p = await tx.property.findUniqueOrThrow({ where: { id }, include: { agent: true } })
        conflict(p.status === 'in_review')
        const approve = act === 'approve'
        if (approve) conflict(p.agent.verifyStatus === 'approved')
        await changeProperty(
          tx,
          p,
          approve ? 'published' : 'rejected',
          user.id,
          'property.' + act,
          approve
            ? {
                needsReview: false,
                publishedAt: new Date(),
                availabilityConfirmedAt: new Date(),
                rejectReason: null,
              }
            : { rejectReason: input.reason },
        )
        await audit(tx, user.id, 'property.decision', 'property', id, undefined, { reason: input.reason })
        await notify(tx, p.agent.userId, 'property.' + act, { propertyId: id, reason: input.reason })
        return tx.property.findUniqueOrThrow({ where: { id } })
      }),
    'Property',
  )
route(
  'get',
  '/admin/inquiries',
  'admin',
  '全部咨询台账',
  ledgerFilter,
  ({ input }) => ledger(input),
  'Inquiry[]',
)
route(
  'post',
  '/admin/inquiries/:id/revoke-signed',
  'admin',
  '撤销成交并保留冲销记录',
  reasonInput,
  ({ id, input, user }) => transaction((tx) => reverse(tx, id, user.id, input.reason)),
  'Inquiry',
)
route(
  'get',
  '/admin/claims',
  'admin',
  '虚假咨询申诉',
  page.extend({ status: z.enum(enums.ClaimStatus).optional() }),
  async ({ input }) =>
    pageResult(
      await db.inquiryClaim.findMany({
        where: { status: input.status },
        include: { inquiry: true },
        ...pageArgs(input),
      }),
      input,
    ),
  'InquiryClaim[]',
)
for (const act of ['approve', 'reject'])
  route(
    'post',
    '/admin/claims/:id/' + act,
    'admin',
    act === 'approve' ? '通过申诉' : '驳回申诉',
    z.object({ note: text() }).strict(),
    ({ id, user, input }) =>
      transaction(async (tx) => {
        const c = found(await tx.inquiryClaim.findUnique({ where: { id }, include: { inquiry: true } }))
        await lock(tx, 'agent:' + c.inquiry.agentId)
        const status = act === 'approve' ? 'approved' : 'rejected'
        const result = await tx.inquiryClaim.updateMany({
          where: { id, status: 'pending' },
          data: { status, adminNote: input.note },
        })
        conflict(result.count)
        await tx.inquiry.update({ where: { id: c.inquiryId }, data: { claimStatus: status } })
        await audit(tx, user.id, 'claim.' + act, 'claim', id, { status: 'pending' }, { status })
        const a = await tx.agent.findUniqueOrThrow({ where: { id: c.inquiry.agentId } })
        await reputation(tx, a.id)
        await notify(tx, a.userId, 'claim.' + status, { inquiryId: c.inquiryId })
        return tx.inquiryClaim.findUniqueOrThrow({ where: { id } })
      }),
    'InquiryClaim',
  )

const decision = z.object({ result: text(200), note: z.string().trim().max(2000).default('') }).strict()
route(
  'get',
  '/admin/alerts',
  'admin',
  '跳单预警队列',
  page.extend({ status: z.enum(enums.AlertStatus).optional() }),
  async ({ input }) =>
    pageResult(
      await db.alert.findMany({
        where: { status: input.status },
        include: { agent: { select: cardAgent }, inquiry: true },
        ...pageArgs(input),
      }),
      input,
    ),
  'Alert[]',
)
route(
  'post',
  '/admin/alerts/:id/resolve',
  'admin',
  '记录预警调查结论',
  decision,
  ({ user, id, input }) =>
    transaction(async (tx) => {
      const a = found(await tx.alert.findUnique({ where: { id } }))
      const hit = await tx.alert.updateMany({
        where: { id, status: 'open' },
        data: { status: 'resolved', ...input },
      })
      conflict(hit.count)
      await audit(
        tx,
        user.id,
        'alert.resolve',
        'alert',
        id,
        { status: a.status },
        { status: 'resolved', result: input.result },
      )
      return tx.alert.findUniqueOrThrow({ where: { id } })
    }),
  'Alert',
)

async function reportTarget(tx: Tx, user: Actor, input: z.output<typeof reportInput>) {
  const { targetType: type, targetId: id, reason } = input
  if (type === 'agent')
    return found(await tx.agent.findFirst({ where: { id, verifyStatus: 'approved' } })).id
  if (type === 'property')
    return found(await tx.property.findFirst({ where: { id, status: 'published' } })).agentId
  if (type === 'user') {
    const target = found(
      await tx.user.findFirst({ where: { id, status: 'active' }, include: { agent: true } }),
    )
    allow(target.id !== user.id)
    return target.agent?.id
  }
  if (type === 'inquiry') {
    const q = found(await tx.inquiry.findUnique({ where: { id } }))
    allow(q.studentId === user.id)
    if (reason === 'bypass') {
      await lock(tx, 'agent:' + q.agentId)
      await alertFor(tx, q, 'bypass_reported')
      await tx.inquiry.update({ where: { id }, data: { bypassReported: true } })
    }
    return q.agentId
  }
  const message = found(await tx.message.findUnique({ where: { id } }))
  const q = await threadFor(tx, message.threadId, user)
  allow(message.senderId !== user.id)
  if (message.senderId === q.agent.userId) {
    if (reason === 'bypass') {
      await lock(tx, 'agent:' + q.agentId)
      await alertFor(tx, q, 'bypass_reported')
    }
    return q.agentId
  }
  return undefined
}
route(
  'post',
  '/reports',
  'login',
  '提交举报及私有证据',
  reportInput,
  ({ user, input }) =>
    transaction(async (tx) => {
      await owned(tx, user.id, input.evidenceKeys, 'evidence')
      const agentId = await reportTarget(tx, user, input)
      const report = await tx.report.create({ data: { ...input, reporterId: user.id, agentId } })
      if (agentId && input.reason === 'bypass' && !['inquiry', 'message'].includes(input.targetType)) {
        await lock(tx, 'agent:' + agentId)
        const propertyId = input.targetType === 'property' ? input.targetId : undefined
        const prior = await tx.alert.findFirst({
          where: {
            agentId,
            propertyId: propertyId ?? null,
            status: 'open',
            type: 'bypass_reported',
            inquiryId: null,
          },
        })
        if (!prior) {
          const alert = await tx.alert.create({
            data: { agentId, propertyId, type: 'bypass_reported', note: 'Report ' + report.id },
          })
          await audit(tx, null, 'alert.open', 'alert', alert.id)
        }
      }
      await audit(tx, user.id, 'report.open', 'report', report.id, undefined, {
        status: 'open',
        targetType: input.targetType,
        targetId: input.targetId,
      })
      return report
    }),
  'Report',
)
route(
  'get',
  '/me/reports',
  'login',
  '我的举报进度',
  page,
  async ({ user, input }) => {
    const rows = await db.report.findMany({ where: { reporterId: user.id }, ...pageArgs(input) })
    return pageResult(
      rows.map(({ adminNote, ...publicPart }) => publicPart),
      input,
    )
  },
  'Report[]',
)
route(
  'get',
  '/admin/reports',
  'admin',
  '举报列表',
  page.extend({ status: z.enum(enums.ReportStatus).optional() }),
  async ({ input }) =>
    pageResult(await db.report.findMany({ where: { status: input.status }, ...pageArgs(input) }), input),
  'Report[]',
)
for (const [act, status, label] of [
  ['investigate', 'investigating', '开始调查'],
  ['resolve', 'resolved', '查实举报'],
  ['dismiss', 'dismissed', '驳回举报'],
] as const)
  route(
    'post',
    '/admin/reports/:id/' + act,
    'admin',
    label,
    decision,
    ({ id, input, user }) =>
      transaction(async (tx) => {
        const r = found(await tx.report.findUnique({ where: { id } }))
        change(r.status, status, { open: ['investigating'], investigating: ['resolved', 'dismissed'] })
        if (r.agentId) await lock(tx, 'agent:' + r.agentId)
        const hit = await tx.report.updateMany({
          where: { id, status: r.status },
          data: { status, result: input.result, adminNote: input.note },
        })
        conflict(hit.count)
        if (r.agentId && status === 'resolved') await reputation(tx, r.agentId)
        // A listing confirmed as fake comes down at once and cannot return without a review.
        if (status === 'resolved' && r.reason === 'fake_listing' && r.targetType === 'property') {
          const p = await tx.property.findUnique({ where: { id: r.targetId } })
          if (p?.status === 'published')
            await changeProperty(tx, p, 'hidden', user.id, 'property.fake', {
              delistReason: 'other',
              delistNote: 'fake_listing',
              needsReview: true,
            })
        }
        await audit(
          tx,
          user.id,
          'report.' + act,
          'report',
          id,
          { status: r.status },
          { status, result: input.result },
        )
        await notify(tx, r.reporterId, 'report.' + status, { reportId: id, result: input.result })
        return tx.report.findUniqueOrThrow({ where: { id } })
      }),
    'Report',
  )
const profile = {
  ...cardAgent,
  _count: { select: { properties: { where: { status: 'published' as const } } } },
}
route(
  'get',
  '/agents/:id',
  'public',
  '中介公开主页和在架数',
  empty,
  async ({ id }) => {
    const { _count, ...a } = found(
      await db.agent.findFirst({ where: { id, verifyStatus: 'approved' }, select: profile }),
    )
    return { ...a, activeListings: _count.properties, verified: true }
  },
  'Agent',
)
