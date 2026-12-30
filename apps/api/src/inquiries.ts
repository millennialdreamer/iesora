import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Inquiry, InquiryStatus, Prisma } from '@prisma/client'
import { inquiryInput, ledgerFilter, outcomeInput, page, signedInput, statusInput } from '@iesora/shared'
import { db } from './db.js'
import { route } from './http.js'
import {
  afterCommit,
  allow,
  audit,
  change,
  conflict,
  day,
  fail,
  found,
  idempotent,
  lock,
  newest,
  notify,
  pageArgs,
  pageResult,
  parties,
  period,
  settings,
  transaction,
  type Tx,
} from './core.js'
import { recordDeal, reputation } from './ledger.js'
import { live } from './properties.js'

export const inquiryEdges = {
  new: ['contacted', 'signed', 'closed', 'lost'],
  contacted: ['viewing', 'signed', 'closed', 'lost'],
  viewing: ['signed', 'closed', 'lost'],
  lost: ['contacted'],
}
export async function moveInquiry(
  tx: Tx,
  q: Inquiry,
  status: InquiryStatus,
  actorId: string,
  extra: Prisma.InquiryUncheckedUpdateManyInput = {},
) {
  change(q.status, status, inquiryEdges)
  const updated = await tx.inquiry.updateMany({
    where: { id: q.id, status: q.status },
    data: {
      ...extra,
      ...(status === 'lost' || status === 'closed' ? { markedSignedAt: null, markedRent: null } : {}),
      status,
      contactedAt: status === 'contacted' && !q.contactedAt ? new Date() : undefined,
    },
  })
  conflict(updated.count)
  if (status === 'contacted' && !q.contactedAt) await reputation(tx, q.agentId)
  await audit(tx, actorId, 'inquiry.' + status, 'inquiry', q.id, { status: q.status }, { status })
  return tx.inquiry.findUniqueOrThrow({ where: { id: q.id } })
}
export async function partnerInquiry(tx: Tx, id: string, agentId: string) {
  await lock(tx, 'agent:' + agentId)
  const q = found(await tx.inquiry.findUnique({ where: { id } }))
  allow(q.agentId === agentId)
  return q
}
export async function openInquiry(
  tx: Tx,
  propertyId: string,
  studentId: string,
  data: z.output<typeof inquiryInput> = {},
) {
  const listing = found(
    await tx.property.findFirst({ where: { id: propertyId, ...live }, include: { agent: true } }),
  )
  const { agentId, title, rent, mgmtFee } = listing
  allow(listing.agent.userId !== studentId)
  await lock(tx, 'agent:' + agentId)
  found(await tx.property.findFirst({ where: { id: propertyId, ...live } }))
  const existing = await tx.inquiry.findFirst({
    where: { propertyId, studentId, status: { in: ['new', 'contacted', 'viewing', 'signed'] } },
    orderBy: newest,
  })
  if (existing) {
    if (data.message) {
      const msg = await tx.message.create({
        data: { senderId: studentId, threadId: existing.threadId, type: 'text', body: data.message },
      })
      await tx.thread.update({ where: { id: existing.threadId }, data: { lastMessageAt: msg.createdAt } })
      await notify(tx, listing.agent.userId, 'message', { threadId: existing.threadId, messageId: msg.id })
      afterCommit(tx, async () => {
        const { broadcast } = await import('./chat.js')
        await broadcast(existing.threadId, [studentId, listing.agent.userId])
      })
    }
    if (data.contact && existing.status !== 'signed')
      return tx.inquiry.update({
        where: { id: existing.id },
        data: { contactMethod: data.contact.method, contactValue: data.contact.value },
      })
    return existing
  }
  const { followupDays } = await settings(tx)
  const thread = await tx.thread.create({
    data: {
      messages: data.message
        ? { create: { senderId: studentId, type: 'text', body: data.message } }
        : undefined,
    },
  })
  const createdAt = new Date()
  const q = await tx.inquiry.create({
    data: {
      studentId,
      agentId,
      propertyId,
      threadId: thread.id,
      no: 'Q-' + randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase(),
      createdAt,
      followupDueAt: new Date(+createdAt + followupDays * day),
      contactMethod: data.contact?.method,
      contactValue: data.contact?.value,
      propertySnapshot: { title, rent, mgmtFee },
    },
  })
  await audit(tx, studentId, 'inquiry.create', 'inquiry', q.id, undefined, { status: q.status, propertyId })
  await reputation(tx, q.agentId)
  await notify(tx, listing.agent.userId, 'inquiry', { inquiryId: q.id, threadId: thread.id, title })
  return q
}
export async function alertFor(tx: Tx, q: Inquiry, type: 'outcome_mismatch' | 'bypass_reported') {
  const prior = await tx.alert.findFirst({ where: { inquiryId: q.id, type, status: 'open' } })
  if (prior) return prior
  const alert = await tx.alert.create({
    data: { type, inquiryId: q.id, propertyId: q.propertyId, agentId: q.agentId },
  })
  await audit(tx, null, 'alert.open', 'alert', alert.id, undefined, { type })
  return alert
}
const inquiryInclude = {
  ...parties,
  thread: { include: { messages: { orderBy: newest, take: 1 } } },
} satisfies Prisma.InquiryInclude
function subject(q: Pick<Inquiry, 'id' | 'no' | 'propertySnapshot'>) {
  const snapshot = q.propertySnapshot as { title: string }
  return { inquiryId: q.id, title: snapshot.title + ' · ' + q.no }
}
function awaitingTenant(q: Inquiry) {
  return !!q.markedSignedAt && q.markedRent !== null && ['new', 'contacted', 'viewing'].includes(q.status)
}
function present<T extends Inquiry>(q: T, role: 'agent' | 'student' | 'admin') {
  const { outcomeNote, bypassReported, note, ...rest } = q
  return {
    ...rest,
    awaitingTenant: awaitingTenant(q),
    ...(role !== 'agent' ? { outcomeNote, bypassReported } : {}),
    ...(role !== 'student' ? { note } : {}),
    contact: q.contactMethod ? { method: q.contactMethod, value: q.contactValue } : null,
  }
}
export async function ledger(input: z.output<typeof ledgerFilter>, agentId?: string, studentId?: string) {
  if (agentId && input.propertyId)
    allow(
      found(await db.property.findUnique({ where: { id: input.propertyId }, select: { agentId: true } }))
        .agentId === agentId,
    )
  const rows = await db.inquiry.findMany({
    where: {
      studentId,
      agentId,
      status: input.status,
      propertyId: input.propertyId,
      createdAt: input.month ? period(input.month) : undefined,
    },
    include: inquiryInclude,
    ...pageArgs(input),
  })
  return pageResult(
    rows.map((x) => present(x, agentId ? 'agent' : studentId ? 'student' : 'admin')),
    input,
  )
}
route(
  'post',
  '/properties/:id/inquiries',
  'login',
  '发起或复用咨询',
  inquiryInput,
  ({ user, id, key, input }) =>
    idempotent(user.id, key, ['inquiry', id, input], async (tx) => {
      const inquiry = await openInquiry(tx, id, user.id, input)
      return { inquiry: present(inquiry, 'student'), threadId: inquiry.threadId }
    }),
  'InquiryReceipt',
)
route(
  'get',
  '/me/inquiries',
  'student',
  '自己的咨询和回访',
  ledgerFilter,
  ({ user, input }) => ledger(input, undefined, user.id),
  'Inquiry[]',
)
route(
  'get',
  '/partner/inquiries',
  'agent',
  '中介咨询台账',
  ledgerFilter,
  ({ agentId, input }) => ledger(input, agentId),
  'Inquiry[]',
)
route(
  'get',
  '/partner/inquiries/:id',
  'agent',
  '本中介单条咨询',
  page.pick({}),
  async ({ id, agentId }) => {
    const q = found(await db.inquiry.findUnique({ where: { id }, include: inquiryInclude }))
    allow(q.agentId === agentId)
    return present(q, 'agent')
  },
  'Inquiry',
)
route(
  'post',
  '/partner/inquiries/:id/status',
  'agent',
  '记录咨询跟进进度',
  statusInput,
  ({ id, user, agentId, input }) =>
    transaction(async (tx) => {
      const inquiry = await moveInquiry(tx, await partnerInquiry(tx, id, agentId), input.status, user.id, {
        note: input.note,
      })
      return { inquiry: present(inquiry, 'agent') }
    }),
  'InquiryResult',
)
route(
  'post',
  '/partner/inquiries/:id/mark-signed',
  'agent',
  '登记签约时间和月租，等待租客确认，暂不计成交或费用',
  signedInput,
  ({ id, user, agentId, input }) =>
    transaction(async (tx) => {
      const q = await partnerInquiry(tx, id, agentId)
      conflict(['new', 'contacted', 'viewing'].includes(q.status), '这条咨询不能再登记成约')
      const markedSignedAt = new Date(input.signedAt)
      const markedRent = input.monthlyRent
      if (awaitingTenant(q)) {
        conflict(
          Number(q.markedSignedAt) === +markedSignedAt && q.markedRent === markedRent,
          '已发送确认请求，等待租客核对原记录',
        )
        return { inquiry: present(q, 'agent') }
      }
      const updated = await tx.inquiry.update({ where: { id }, data: { markedSignedAt, markedRent } })
      await audit(
        tx,
        user.id,
        'inquiry.mark-signed',
        'inquiry',
        id,
        { status: q.status },
        {
          markedSignedAt: markedSignedAt.toISOString(),
          markedRent,
        },
      )
      await notify(tx, q.studentId, 'inquiry.awaitingTenant', { ...subject(q), propertyId: q.propertyId })
      return { inquiry: present(updated, 'agent') }
    }),
  'InquiryResult',
)
route(
  'post',
  '/partner/inquiries/:id/claims',
  'agent',
  '申诉虚假咨询',
  z.object({ reason: z.string().trim().min(2).max(1000) }).strict(),
  ({ id, user, agentId, input }) =>
    transaction(async (tx) => {
      const q = await partnerInquiry(tx, id, agentId)
      conflict(!q.claimStatus, '该咨询已提交申诉')
      const claim = await tx.inquiryClaim.create({ data: { inquiryId: id, reason: input.reason } })
      await tx.inquiry.update({ where: { id }, data: { claimStatus: 'pending' } })
      await audit(tx, user.id, 'claim.submit', 'claim', claim.id, undefined, {
        status: 'pending',
        inquiryId: id,
      })
      return claim
    }),
  'InquiryClaim',
)
route(
  'post',
  '/me/inquiries/:id/outcome',
  'student',
  '提交回访或确认中介登记的成交，未登记的签约只触发核实预警',
  outcomeInput,
  ({ id, user, input, req }) =>
    transaction(async (tx) => {
      const prior = found(await tx.inquiry.findFirst({ where: { id, studentId: user.id } }))
      const q = await partnerInquiry(tx, id, prior.agentId)
      const { outcome, bypassReported, note } = input
      const pending = awaitingTenant(q)
      const confirmed = outcome === 'signed'
      // A response is never a reversal. A retry must leave the original confirmation time intact.
      if (q.status === 'signed') {
        conflict(confirmed, '已成交的咨询需要由平台核实后冲销')
        if ((!bypassReported || q.bypassReported) && (!note || q.outcomeNote === note))
          return { inquiry: present(q, 'student') }
      }
      const version = req.get('X-Inquiry-Version')
      if (version !== undefined && version !== q.updatedAt.toISOString())
        fail(409, 'inquiryUpdated', '咨询信息已更新，请重新核对签约时间和月租')
      if (confirmed && q.status !== 'signed') {
        conflict(!q.signedAt, '成交已冲销')
        if (!pending) await alertFor(tx, q, 'outcome_mismatch')
      }
      if (bypassReported) await alertFor(tx, q, 'bypass_reported')
      const now = new Date()
      const reschedule = outcome === 'looking' && q.followupCount < 3 && !!q.followupSentAt
      const declined = pending && !confirmed
      const updated = await tx.inquiry.update({
        where: { id },
        data: {
          userOutcome: outcome,
          userOutcomeAt: q.status === 'signed' ? q.userOutcomeAt : now,
          outcomeNote: note,
          bypassReported: bypassReported || q.bypassReported,
          ...(declined ? { markedSignedAt: null, markedRent: null } : {}),
          ...(reschedule
            ? {
                followupDueAt: new Date(Math.max(+now, Number(q.followupSentAt)) + 7 * day),
                followupSentAt: null,
              }
            : {}),
        },
      })
      await audit(
        tx,
        user.id,
        'inquiry.outcome',
        'inquiry',
        id,
        { userOutcome: q.userOutcome },
        { userOutcome: outcome, bypassReported, wasAwaitingTenant: pending },
      )
      // Only the tenant's new confirmation counts. An earlier declaration cannot backdate a bill.
      const inquiry =
        pending && confirmed ? await recordDeal(tx, updated, now, q.markedRent!, user.id) : updated
      if (pending) {
        const partner = await tx.agent.findUniqueOrThrow({
          where: { id: q.agentId },
          select: { userId: true },
        })
        await notify(tx, partner.userId, confirmed ? 'inquiry.signed' : 'inquiry.dealDeclined', subject(q))
      }
      return { inquiry: present(inquiry, 'student') }
    }),
  'InquiryResult',
)

export async function sendDue(now = new Date()) {
  const due = await db.inquiry.findMany({
    where: {
      status: { in: ['new', 'contacted', 'viewing'] },
      student: { status: 'active' },
      followupDueAt: { lte: now },
      followupCount: { lt: 3 },
      followupSentAt: null,
      userOutcome: { in: ['pending', 'looking'] },
    },
    select: {
      id: true,
      no: true,
      propertySnapshot: true,
      studentId: true,
      propertyId: true,
      agentId: true,
    },
  })
  let sent = 0
  for (const q of due)
    sent += await transaction(async (tx) => {
      await lock(tx, 'agent:' + q.agentId)
      const hit = await tx.inquiry.updateMany({
        where: {
          id: q.id,
          status: { in: ['new', 'contacted', 'viewing'] },
          followupDueAt: { lte: now },
          followupSentAt: null,
          followupCount: { lt: 3 },
          userOutcome: { in: ['pending', 'looking'] },
        },
        data: { followupSentAt: now, followupCount: { increment: 1 } },
      })
      if (!hit.count) return 0
      await notify(tx, q.studentId, 'followup', { ...subject(q), propertyId: q.propertyId })
      await audit(tx, null, 'inquiry.followup', 'inquiry', q.id)
      return 1
    })
  return { sent }
}
