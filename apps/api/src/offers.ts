import { Prisma } from '@prisma/client'
import {
  calculateItems,
  empty,
  jstDate,
  quoteFields,
  quoteInput,
  sumCosts,
  type AgentQuote,
  type ReviewedOffer,
} from '@iesora/shared'
import { db } from './db.js'
import {
  audit,
  allow,
  check,
  conflict,
  digest,
  found,
  json,
  lock,
  newest,
  notify,
  parties,
  transaction,
  type Tx,
} from './core.js'
import { route } from './http.js'
import { threadFor, broadcast } from './chat.js'
import { costs, live } from './properties.js'
import { moveInquiry } from './inquiries.js'

/** Only the student for this inquiry may read its private quote. No draft is ever shared through a listing link. */
export async function currentOffer(tx: Tx, propertyId: string, studentId: string): Promise<ReviewedOffer> {
  const p = found(
    await tx.property.findFirst({
      where: { id: propertyId, ...live },
      select: { rent: true, mgmtFee: true },
    }),
  )
  const inquiry = await tx.inquiry.findFirst({
    where: { propertyId, studentId, status: { in: ['new', 'contacted', 'viewing', 'signed'] } },
    orderBy: newest,
  })
  const last =
    inquiry &&
    (await tx.message.findFirst({
      where: { threadId: inquiry.threadId, quote: { not: Prisma.DbNull } },
      orderBy: newest,
    }))
  const offer: AgentQuote = last
    ? { ...(last.quote as unknown as AgentQuote), quoteId: last.id }
    : { ...p, costs: await costs(tx, propertyId) }
  return { ...offer, version: digest(JSON.stringify(offer)) }
}
route(
  'get',
  '/me/properties/:id/offer',
  'student',
  '我的申请费用和版本',
  empty,
  ({ user, id }) => currentOffer(db, id, user.id),
  'ReviewedOffer',
)

route(
  'get',
  '/threads/:id/activity',
  'login',
  '会话关联的最近预约与申请',
  empty,
  async ({ user, id }) => {
    const inquiry = await threadFor(db, id, user)
    const where = { inquiryId: inquiry.id }
    const [party, lastRead, viewing, application] = await Promise.all([
      db.inquiry.findUniqueOrThrow({ where: { id: inquiry.id }, select: { id: true, ...parties } }),
      db.message.findFirst({
        where: { threadId: id, senderId: user.id, readAt: { not: null } },
        orderBy: newest,
        select: { createdAt: true },
      }),
      db.viewing.findFirst({ where, include: parties, orderBy: newest }),
      db.contractApplication.findFirst({
        where,
        include: {
          ...parties,
          contract: { select: { id: true, status: true, version: true, signedAt: true } },
        },
        orderBy: newest,
      }),
    ])
    return { inquiry: party, readThrough: lastRead?.createdAt ?? null, viewing, application }
  },
  'ThreadActivity',
)

route(
  'post',
  '/partner/threads/:id/quote',
  'agent',
  '发送本次咨询的逐项报价',
  quoteInput,
  async ({ user, agentId, id, input }) => {
    const result = await transaction(async (tx) => {
      await lock(tx, 'agent:' + agentId)
      const q = await threadFor(tx, id, user)
      allow(q.agentId === agentId)
      conflict(['new', 'contacted', 'viewing'].includes(q.status))
      found(await tx.property.findFirst({ where: { id: q.propertyId, ...live } }))
      check(input.startDate >= jstDate(), '起租日不能早于今天')
      for (const code of quoteFields)
        check(input.items.filter((i) => i.code === code).length === 1, '费用项目必须齐全且不能重复')
      check(
        input.items.every(
          (i) =>
            i.amount != null && i.months == null && i.confirmed !== false && (i.amount ?? 0) <= 100000000,
        ),
        '请按日元填写各项费用',
      )
      const rent = input.items.find((i) => i.code === 'firstRent')!.amount!,
        mgmtFee = input.items.find((i) => i.code === 'mgmtFee')!.amount!
      check(rent >= 1000, '请填写有效月租')
      const fees = sumCosts(calculateItems(rent, input.items))
      check(fees.total <= 1000000000, '总额超出范围')
      const quote: AgentQuote = {
        rent,
        mgmtFee,
        costs: fees,
        overseas: input.overseas,
        startDate: input.startDate,
        note: input.note,
      }
      const message = await tx.message.create({
        data: {
          threadId: id,
          senderId: user.id,
          type: 'text',
          body: '¥' + fees.total.toLocaleString('en-US') + ' · ' + input.startDate,
          quote: json(quote),
        },
      })
      await tx.thread.update({ where: { id }, data: { lastMessageAt: message.createdAt } })
      if (q.status === 'new') await moveInquiry(tx, q, 'contacted', user.id)
      await audit(tx, user.id, 'quote.sent', 'message', message.id, undefined, { total: fees.total })
      await notify(tx, q.studentId, 'message', { threadId: id, messageId: message.id })
      return { message, peer: q.studentId }
    })
    void broadcast(id, [user.id, result.peer])
    return result.message
  },
  'Message',
)
