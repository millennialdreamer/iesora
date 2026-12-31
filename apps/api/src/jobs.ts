import { publishReviews } from './leases.js'

import { db } from './db.js'
import { transaction, day, lock, notify } from './core.js'
import { sendDue } from './inquiries.js'
import { changeProperty } from './properties.js'
import { alertFavorites, alertSearches, alertViewings } from './plans.js'
import { refreshReplies } from './trust.js'
import { previousMonth } from './ledger.js'

export async function retireExpired(now = new Date()) {
  const cutoff = new Date(+now - 14 * day)
  const rows = await db.property.findMany({
    where: { status: 'published', availabilityConfirmedAt: { lte: cutoff } },
    select: { agentId: true, id: true },
  })
  let hidden = 0
  for (const row of rows)
    hidden += await transaction(async (tx) => {
      await lock(tx, 'agent:' + row.agentId)
      const p = await tx.property.findFirst({
        where: { id: row.id, status: 'published', availabilityConfirmedAt: { lte: cutoff } },
        include: { agent: true },
      })
      if (!p) return 0
      await changeProperty(tx, p, 'hidden', null, 'property.expire', {
        delistReason: 'other',
        delistNote: 'availability_expired',
      })
      await notify(tx, p.agent.userId, 'property.expired', { propertyId: p.id, title: p.title })
      return 1
    })
  return hidden
}
export async function tick(now = new Date()) {
  const { sent } = await sendDue(now)
  const hidden = await retireExpired(now)
  const statements = await previousMonth(now)
  const reviews = await publishReviews(now)
  await refreshReplies(now)
  const alerts = (await alertFavorites()) + (await alertSearches(now)) + (await alertViewings(now))
  return { sent, hidden, statements, reviews, alerts }
}
