import { z } from 'zod'
import { type StatementStatus } from '@prisma/client'
import { empty, page, month, text, enums } from '@iesora/shared'
import { db } from './db.js'
import { route } from './http.js'
import {
  allow,
  audit,
  change,
  conflict,
  found,
  lock,
  notify,
  settings,
  pageArgs,
  pageResult,
  transaction,
  cardAgent,
  type Tx,
} from './core.js'
import { generateMonth, generateOne, reputation, statementEdges } from './ledger.js'

const listInput = page.extend({ month: month.optional(), status: z.enum(enums.StatementStatus).optional() })
for (const side of ['partner', 'admin'] as const) {
  const permission = side === 'admin' ? 'admin' : 'agent'
  route(
    'get',
    '/' + side + '/statements',
    permission,
    '按月查看对账单',
    listInput,
    async (c) => {
      const { input } = c
      const where = {
        agentId: side === 'partner' ? c.agentId : undefined,
        month: input.month,
        status: input.status,
      }
      const list = await db.agentStatement.findMany({
        where,
        include: { agent: { select: cardAgent } },
        ...pageArgs(input),
        orderBy: [{ month: 'desc' }, { id: 'asc' }],
      })
      const { billing } = await settings()
      return pageResult(
        list.map((r) => ({ ...r, amount: billing.enabled ? Number(r.amount) : 0 })),
        input,
      )
    },
    'AgentStatement[]',
  )
  route(
    'get',
    '/' + side + '/statements/:id',
    permission,
    '账单与明细',
    empty,
    async (c) => {
      const row = found(
        await db.agentStatement.findUnique({
          where: { id: c.id },
          include: { agent: { select: cardAgent } },
        }),
      )
      if (side === 'partner') allow(row.agentId === c.agentId)
      const lines = await db.statementLine.findMany({
        where: { statementId: c.id },
        include: {
          inquiry: {
            select: {
              no: true,
              propertySnapshot: true,
              signedAt: true,
              createdAt: true,
              fee: { select: { rateBp: true, monthlyRent: true, reversedAt: true } },
            },
          },
        },
        orderBy: [{ kind: 'asc' }, { id: 'asc' }],
      })
      const { billing } = await settings()
      return {
        statement: { ...row, amount: billing.enabled ? Number(row.amount) : 0 },
        lines: lines.map((l) => ({ ...l, amount: billing.enabled ? l.amount : 0 })),
      }
    },
    'StatementDetail',
  )
}
route(
  'get',
  '/partner/overview',
  'agent',
  '中介总览与信誉明细',
  empty,
  ({ agentId }) =>
    transaction(async (tx) => {
      await lock(tx, 'agent:' + agentId)
      const liveListings = await tx.property.count({ where: { agentId, status: 'published' } })
      const pendingStatements = await tx.agentStatement.count({ where: { agentId, status: 'sent' } })
      return { liveListings, pendingStatements, ...(await reputation(tx, agentId)) }
    }),
  'PartnerOverview',
)
route(
  'post',
  '/admin/statements/generate',
  'admin',
  '按东京月份汇总对账单',
  z.object({ month }).strict(),
  ({ input, user }) => generateMonth(input.month, user.id),
  'AgentStatement[]',
)
async function action(
  tx: Tx,
  actorId: string,
  id: string,
  op: string,
  to: StatementStatus,
  agentId?: string,
  note?: string,
) {
  const first = found(await tx.agentStatement.findUnique({ where: { id } }))
  if (agentId) allow(first.agentId === agentId)
  await lock(tx, 'agent:' + first.agentId)
  const row = await tx.agentStatement.findUniqueOrThrow({
    where: { id },
    include: { agent: { select: { userId: true } } },
  })
  change(row.status, to, statementEdges)
  if (to === 'generated') return generateOne(tx, row.agentId, row.month, actorId, true)
  const { billing } = await settings(tx)
  if (!billing.enabled) conflict(!['invoiced', 'paid', 'overdue'].includes(to), '计费已关闭，账单止于确认')
  const now = new Date()
  const statement = await tx.agentStatement.update({
    where: { id },
    data: {
      status: to,
      sentAt: to === 'sent' ? now : undefined,
      confirmedAt: to === 'confirmed' ? now : undefined,
      disputeNote: note,
      paidAt: to === 'paid' ? now : undefined,
    },
  })
  await audit(tx, actorId, 'statement.' + op, 'statement', id, { status: row.status }, { status: to })
  if (!agentId) await notify(tx, row.agent.userId, 'statement.' + to, { statementId: id, month: row.month })
  return { ...statement, amount: billing.enabled ? Number(statement.amount) : 0 }
}
route(
  'post',
  '/partner/statements/:id/confirm',
  'agent',
  '确认账单',
  empty,
  (c) => transaction((tx) => action(tx, c.user.id, c.id, 'confirm', 'confirmed', c.agentId)),
  'AgentStatement',
)
route(
  'post',
  '/partner/statements/:id/dispute',
  'agent',
  '提出对账异议',
  z.object({ note: text() }).strict(),
  (c) => transaction((tx) => action(tx, c.user.id, c.id, 'dispute', 'disputed', c.agentId, c.input.note)),
  'AgentStatement',
)
for (const [op, target, label] of [
  ['send', 'sent', '发送'],
  ['regenerate', 'generated', '重新计算'],
  ['mark-invoiced', 'invoiced', '标记开票'],
  ['mark-paid', 'paid', '标记到账'],
  ['mark-overdue', 'overdue', '标记逾期'],
] as const)
  route(
    'post',
    '/admin/statements/:id/' + op,
    'admin',
    label + '账单',
    empty,
    (c) => transaction((tx) => action(tx, c.user.id, c.id, op, target)),
    'AgentStatement',
  )
