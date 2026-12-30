import type { Inquiry } from '@prisma/client'
import { type PlatformSettings } from '@iesora/shared'
import {
  audit,
  conflict,
  day,
  found,
  lock,
  monthOf,
  notify,
  period,
  settings,
  transaction,
  type Tx,
} from './core.js'

export async function reputation(tx: Tx, agentId: string, cfg?: PlatformSettings) {
  const { credit } = cfg ?? (await settings(tx))
  const agency = await tx.agent.findUniqueOrThrow({ where: { id: agentId } })
  const [deals, reviews, reports, qs] = await Promise.all([
    tx.inquiry.count({ where: { agentId, status: 'signed' } }),
    tx.review.findMany({
      where: { revieweeId: agency.userId, revealedAt: { not: null } },
      select: { stars: true },
    }),
    tx.report.findMany({ where: { agentId, status: 'resolved' }, select: { reason: true } }),
    tx.inquiry.findMany({
      where: { agentId, OR: [{ claimStatus: null }, { claimStatus: { not: 'approved' } }] },
      select: { createdAt: true, contactedAt: true },
    }),
  ])
  const fast = qs.filter((x) => x.contactedAt && +x.contactedAt - Number(x.createdAt) <= day).length
  const count = reviews.length
  const rating = count
    ? Math.round((reviews.reduce((total, r) => total + r.stars, 0) * 100) / count) / 100
    : 0
  const signed = deals
  const qty = {
    base: 1,
    deal: deals,
    fiveStar: reviews.filter((r) => r.stars === 5).length,
    fastReply: fast * 10 > qs.length * 9 ? 1 : 0,
    report: reports.filter((r) => r.reason !== 'bypass').length,
    bypass: reports.filter((r) => r.reason === 'bypass').length,
  }
  const creditBreakdown = (Object.keys(qty) as Array<keyof typeof qty>).map((code) => ({
    code,
    count: qty[code],
    points: credit[code],
    delta: qty[code] * credit[code],
  }))
  const creditScore = Math.max(
    0,
    Math.min(
      100,
      creditBreakdown.reduce((total, x) => total + x.delta, 0),
    ),
  )
  if (
    agency.creditScore !== creditScore ||
    Number(agency.rating) !== rating ||
    agency.dealCount !== signed ||
    agency.reviewCount !== count
  )
    await tx.agent.update({
      where: { id: agentId },
      data: { creditScore, rating, dealCount: signed, reviewCount: count },
    })
  return {
    inquiries: qs.length,
    signed,
    conversionRate: qs.length ? Math.round((signed * 10000) / qs.length) : 0,
    creditScore,
    creditBreakdown,
  }
}

// This primitive only runs when the caller has established a confirmed deal.
// Acquiring the agency lock before this call also serializes month-end bookkeeping.
export async function recordDeal(
  tx: Tx,
  q: Inquiry,
  signedAt: Date,
  monthlyRent: number,
  actorId: string,
  contractId?: string,
) {
  const existing = await tx.serviceFee.findUnique({ where: { inquiryId: q.id } })
  if (existing) {
    conflict(q.status === 'signed' && !existing.reversedAt, '成交已冲销')
    if (contractId && !existing.contractId)
      await tx.serviceFee.update({ where: { id: existing.id }, data: { contractId } })
    return q
  }
  conflict(['new', 'contacted', 'viewing'].includes(q.status))
  const cfg = await settings(tx)
  const updated = await tx.inquiry.update({
    where: { id: q.id },
    data: { status: 'signed', signedAt, signedRent: monthlyRent },
  })
  const rateBp = cfg.billing.enabled ? cfg.serviceFeeRateBp : 0
  const amount = Math.floor((monthlyRent * rateBp + 5000) / 10000)
  const fee = await tx.serviceFee.create({
    data: {
      inquiryId: q.id,
      agentId: q.agentId,
      contractId,
      monthlyRent,
      rateBp,
      amount,
      month: monthOf(signedAt),
    },
  })
  await audit(
    tx,
    actorId,
    'inquiry.signed',
    'inquiry',
    q.id,
    { status: q.status },
    { status: 'signed', monthlyRent, feeId: fee.id, amount, rateBp },
  )
  await notify(tx, q.studentId, 'inquiry.signed', { inquiryId: q.id })
  await reputation(tx, q.agentId, cfg)
  return updated
}
export function nextMonth(m: string) {
  return monthOf(period(m).lt)
}
export async function reverse(tx: Tx, id: string, actorId: string, reason: string) {
  const prior = found(await tx.inquiry.findUnique({ where: { id } }))
  await lock(tx, 'agent:' + prior.agentId)
  const q = found(await tx.inquiry.findUnique({ where: { id }, include: { fee: true } }))
  conflict(q.status === 'signed' && q.fee && !q.fee.reversedAt)
  const fee = q.fee!
  let reversalMonth = monthOf()
  for (;;) {
    const row = await tx.agentStatement.findUnique({
      where: { agentId_month: { agentId: q.agentId, month: reversalMonth } },
    })
    if (!row || ['generated', 'disputed'].includes(row.status)) break
    reversalMonth = nextMonth(reversalMonth)
  }
  await tx.serviceFee.update({ where: { id: fee.id }, data: { reversedAt: new Date(), reversalMonth } })
  const result = await tx.inquiry.update({ where: { id }, data: { status: 'closed' } })
  await audit(
    tx,
    actorId,
    'inquiry.revoke-signed',
    'inquiry',
    id,
    { status: q.status, amount: fee.amount },
    { status: 'closed', reason, reversalMonth },
  )
  await reputation(tx, q.agentId)
  await notify(tx, q.studentId, 'inquiry.revoked', { inquiryId: id })
  return { ...result, awaitingTenant: false }
}
export async function generateOne(
  tx: Tx,
  agentId: string,
  month: string,
  actorId: string | null,
  regenerate = false,
) {
  await lock(tx, 'agent:' + agentId)
  const row = await tx.agentStatement.findUnique({ where: { agentId_month: { agentId, month } } })
  if (regenerate) conflict(row?.status === 'disputed', '只有有异议的账单可重新生成')
  else if (row && row.status !== 'generated') return row
  const { billing } = await settings(tx)
  const [events, fees, reversals] = await Promise.all([
    tx.inquiry.findMany({
      where: {
        agentId,
        createdAt: period(month),
        OR: [{ claimStatus: null }, { claimStatus: { not: 'approved' } }],
      },
      select: { id: true },
    }),
    tx.serviceFee.findMany({ where: { agentId, month } }),
    tx.serviceFee.findMany({ where: { agentId, reversalMonth: month, reversedAt: { not: null } } }),
  ])
  const lines = [
    ...events.map((q) => ({ inquiryId: q.id, kind: 'inquiry' as const, amount: 0 })),
    ...fees.map((f) => ({
      inquiryId: f.inquiryId,
      kind: 'deal' as const,
      amount: billing.enabled ? f.amount : 0,
    })),
    ...reversals.map((f) => ({
      inquiryId: f.inquiryId,
      kind: 'reversal' as const,
      amount: billing.enabled ? -f.amount : 0,
    })),
  ]
  const data = {
    status: 'generated' as const,
    inquiryCount: events.length,
    dealCount: fees.length - reversals.length,
    amount: lines.reduce((s, l) => s + l.amount, 0),
    sentAt: null,
  }
  const statement = row
    ? await tx.agentStatement.update({ where: { id: row.id }, data })
    : await tx.agentStatement.create({ data: { agentId, month, ...data } })
  const current = await tx.statementLine.findMany({ where: { statementId: statement.id } })
  const needed = new Map(lines.map((l) => [l.kind + l.inquiryId, l]))
  const obsolete = current.filter((l) => !needed.has(l.kind + l.inquiryId))
  if (obsolete.length)
    await tx.statementLine.deleteMany({ where: { id: { in: obsolete.map((l) => l.id) } } })
  for (const l of current) {
    const next = needed.get(l.kind + l.inquiryId)
    if (next && next.amount !== l.amount)
      await tx.statementLine.update({ where: { id: l.id }, data: { amount: next.amount } })
    needed.delete(l.kind + l.inquiryId)
  }
  if (needed.size)
    await tx.statementLine.createMany({
      data: [...needed.values()].map((l) => ({ ...l, statementId: statement.id })),
    })
  await audit(
    tx,
    actorId,
    regenerate ? 'statement.regenerate' : 'statement.generate',
    'statement',
    statement.id,
    row ? { status: row.status, amount: row.amount } : undefined,
    data,
  )
  return statement
}
export async function generateMonth(month: string, actorId: string | null) {
  return transaction(async (tx) => {
    await lock(tx, 'statements:' + month)
    const agents = await tx.agent.findMany({
      where: {
        OR: [
          { verifyStatus: 'approved' },
          { fees: { some: { OR: [{ month }, { reversalMonth: month }] } } },
          { inquiries: { some: { createdAt: period(month) } } },
        ],
      },
      orderBy: { id: 'asc' },
    })
    const statements = []
    const { billing } = await settings(tx)
    for (const a of agents) {
      const row = await generateOne(tx, a.id, month, actorId)
      statements.push({ ...row, amount: billing.enabled ? Number(row.amount) : 0 })
    }
    return { items: statements, nextCursor: null, total: statements.length }
  })
}
export async function previousMonth(now: Date) {
  const month = monthOf(new Date(+period(monthOf(now)).gte - 1))
  const key = 'monthly:' + month
  return transaction(async (tx) => {
    await lock(tx, 'statements:' + month)
    if (await tx.setting.findUnique({ where: { key } })) return 0
    const list = await tx.agent.findMany({
      where: {
        OR: [
          { verifyStatus: 'approved' },
          { fees: { some: { OR: [{ month }, { reversalMonth: month }] } } },
          { inquiries: { some: { createdAt: period(month) } } },
        ],
      },
      orderBy: { id: 'asc' },
    })
    for (const a of list) await generateOne(tx, a.id, month, null)
    await tx.setting.create({ data: { key, value: { completedAt: now.toISOString() } } })
    return list.length
  })
}
export const statementEdges = {
  generated: ['sent'],
  sent: ['confirmed', 'disputed'],
  disputed: ['generated', 'sent'],
  confirmed: ['invoiced'],
  invoiced: ['paid', 'overdue'],
  overdue: ['paid'],
}
