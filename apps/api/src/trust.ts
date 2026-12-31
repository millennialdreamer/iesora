import {
  empty,
  helloInput,
  helloReply,
  median,
  roommateInput,
  schoolMail,
  type Rate,
  type RoommateCard,
} from '@iesora/shared'
import type { Property } from '@prisma/client'
import { db } from './db.js'
import { route } from './http.js'
import {
  allow,
  audit,
  check,
  conflict,
  day,
  fail,
  found,
  hour,
  lock,
  notify,
  transaction,
  type Tx,
} from './core.js'
import { adapters } from './services.js'

/* ---------- exchange rate ---------- */
let rate: { value: Rate; at: number } | undefined
route(
  'get',
  '/rates/cny',
  'public',
  '日元兑人民币的参考汇率（欧洲央行）',
  empty,
  async () => {
    if (!rate || Date.now() - rate.at > 6 * hour) {
      const value = await adapters.cnyRate().catch(() => undefined)
      // An old rate still carries its own date, so it is better than none.
      if (value) rate = { value, at: Date.now() }
      else if (rate) rate.at = Date.now() - 5 * hour
    }
    return rate?.value ?? fail(503, 'rate', '暂时取不到汇率')
  },
  'Rate',
)

/* ---------- how fast an agency answers ---------- */
const enoughReplies = 5
/** Median wait for the first answer over 90 days. Unanswered questions count as at least two days. */
export async function refreshReplies(now = new Date()) {
  const rows = await db.inquiry.findMany({
    where: { createdAt: { gte: new Date(+now - 90 * day), lte: now } },
    select: {
      agentId: true,
      createdAt: true,
      agent: { select: { userId: true } },
      thread: {
        select: {
          messages: { orderBy: { createdAt: 'asc' }, select: { senderId: true, createdAt: true } },
        },
      },
    },
  })
  const waits = new Map<string, number[]>()
  for (const q of rows) {
    const first = q.thread.messages.find((m) => m.senderId === q.agent.userId && m.createdAt > q.createdAt)
    const waited = +(first?.createdAt ?? now) - +q.createdAt
    if (!first && waited < 2 * day) continue
    waits.set(q.agentId, [...(waits.get(q.agentId) ?? []), waited / 60000])
  }
  const agents = await db.agent.findMany({ select: { id: true, replyMinutes: true } })
  for (const a of agents) {
    const list = waits.get(a.id) ?? []
    const next = list.length >= enoughReplies ? Math.max(1, Math.round(median(list)!)) : null
    if (next !== a.replyMinutes)
      await db.agent.update({ where: { id: a.id }, data: { replyMinutes: next } })
  }
}

/* ---------- suspicious listings ---------- */
/** Returns `code:value` marks. Nothing here decides alone: a person at the platform does. */
export async function suspicions(tx: Tx, p: Property) {
  const marks: string[] = []
  const near = 0.03
  const similar = await tx.property.findMany({
    where: {
      id: { not: p.id },
      status: 'published',
      layout: p.layout,
      lat: { gte: p.lat - near, lte: p.lat + near },
      lng: { gte: p.lng - near, lte: p.lng + near },
    },
    select: { rent: true, mgmtFee: true, sizeSqm: true },
    take: 200,
  })
  const usual = median(similar.map((x) => (x.rent + x.mgmtFee) / Number(x.sizeSqm)))
  const share = usual && Math.round(((p.rent + p.mgmtFee) / Number(p.sizeSqm) / usual) * 100)
  if (similar.length >= 5 && share && share < 60) marks.push('price:' + share)
  const hashes = (
    await tx.propertyPhoto.findMany({
      where: { propertyId: p.id },
      select: { asset: { select: { sha256: true } } },
    })
  ).flatMap((x) => (x.asset.sha256 ? [x.asset.sha256] : []))
  if (hashes.length) {
    const twin = await tx.propertyPhoto.findFirst({
      where: {
        asset: { sha256: { in: hashes } },
        property: {
          agentId: { not: p.agentId },
          status: { in: ['published', 'rented', 'hidden'] },
          addressFull: { not: p.addressFull },
        },
      },
      select: { property: { select: { title: true } } },
    })
    if (twin) marks.push('photo:' + twin.property.title.replace(/[:;]/g, ' '))
  }
  const let_ = await tx.property.findFirst({
    where: {
      id: { not: p.id },
      status: 'rented',
      addressFull: p.addressFull,
      floor: p.floor,
      sizeSqm: p.sizeSqm,
      updatedAt: { gte: new Date(Date.now() - 60 * day) },
    },
    select: { id: true },
  })
  if (let_) marks.push('leased:' + let_.id)
  return marks
}
export async function raise(tx: Tx, p: Property, marks: string[]) {
  const note = marks.join(';')
  const open = await tx.alert.findFirst({
    where: { propertyId: p.id, type: 'suspicious_listing', status: 'open' },
  })
  if (open) {
    await tx.alert.update({ where: { id: open.id }, data: { note } })
    return
  }
  const alert = await tx.alert.create({
    data: { type: 'suspicious_listing', propertyId: p.id, agentId: p.agentId, note },
  })
  await audit(tx, null, 'alert.open', 'alert', alert.id, undefined, { type: alert.type })
}

/* ---------- roommates at the same school ---------- */
type Me = { id: string }
async function member(tx: Tx, user: Me) {
  const u = await tx.user.findUniqueOrThrow({
    where: { id: user.id },
    include: { school: true, roommate: true },
  })
  return { ...u, verified: schoolMail(u.email) && !!u.schoolId }
}
async function board(user: Me) {
  const me = await member(db, user)
  type Row = NonNullable<typeof me.roommate>
  const card = (c: Row, nickname: string, extra: Partial<RoommateCard>) => ({
    id: c.id,
    nickname,
    budgetMax: c.budgetMax,
    moveIn: c.moveIn?.toISOString().slice(0, 10) ?? null,
    area: c.area,
    habits: c.habits,
    about: c.about,
    active: c.active,
    contact: null as string | null,
    hello: null,
    text: null,
    ...extra,
  })
  const mine = me.roommate && card(me.roommate, me.nickname, { contact: me.roommate.contact })
  const base = { school: me.school?.nameZh ?? null, verified: me.verified, mine }
  // Others are visible only to someone who has a live card too.
  if (!me.verified || !me.roommate?.active) return { ...base, items: [] }
  const rows = await db.roommateCard.findMany({
    where: { schoolId: me.schoolId!, active: true, userId: { not: me.id }, user: { status: 'active' } },
    include: { user: { select: { nickname: true, email: true } } },
    orderBy: { updatedAt: 'desc' },
    take: 60,
  })
  const hellos = await db.roommateHello.findMany({ where: { OR: [{ fromId: me.id }, { toId: me.id }] } })
  return {
    ...base,
    items: rows
      .filter((c) => schoolMail(c.user.email))
      .map((c) => {
        const h =
          hellos.find((x) => x.state === 'accepted' && [x.fromId, x.toId].includes(c.userId)) ??
          hellos.find((x) => [x.fromId, x.toId].includes(c.userId))
        const state = !h ? null : h.state !== 'sent' ? h.state : h.fromId === me.id ? 'sent' : 'received'
        // A refusal is not announced to the person who asked.
        return card(c, c.user.nickname, {
          hello: (state === 'declined' && h!.fromId === me.id ? 'sent' : state) as RoommateCard['hello'],
          text: h?.toId === me.id ? h.text : null,
          contact: state === 'accepted' ? c.contact : null,
        })
      }),
  }
}
route('get', '/roommates', 'student', '同校找室友', empty, ({ user }) => board(user), 'Roommates')
route(
  'put',
  '/roommates/me',
  'student',
  '填写或收起自己的找室友卡',
  roommateInput,
  async ({ user, input }) => {
    await transaction(async (tx) => {
      const me = await member(tx, user)
      allow(me.verified)
      const data = {
        ...input,
        moveIn: input.moveIn ? new Date(input.moveIn) : null,
        schoolId: me.schoolId!,
      }
      await tx.roommateCard.upsert({
        where: { userId: me.id },
        create: { ...data, userId: me.id },
        update: data,
      })
    })
    return board(user)
  },
  'Roommates',
)
async function peer(tx: Tx, user: Me, id: string) {
  const me = await member(tx, user)
  allow(me.verified && me.roommate?.active)
  const card = found(
    await tx.roommateCard.findFirst({
      where: { id, active: true, schoolId: me.schoolId!, userId: { not: me.id } },
    }),
  )
  await lock(tx, 'roommate:' + [me.id, card.userId].sort().join(':'))
  return { me, card }
}
route(
  'post',
  '/roommates/:id/hello',
  'student',
  '打招呼',
  helloInput,
  async ({ user, id, input }) => {
    await transaction(async (tx) => {
      const { me, card } = await peer(tx, user, id)
      const today = await tx.roommateHello.count({
        where: { fromId: me.id, createdAt: { gte: new Date(Date.now() - day) } },
      })
      check(today < 10, '今天打的招呼够多了，明天再来')
      const known = await tx.roommateHello.findFirst({
        where: {
          OR: [
            { fromId: me.id, toId: card.userId },
            { fromId: card.userId, toId: me.id },
          ],
        },
      })
      conflict(!known)
      await tx.roommateHello.create({ data: { fromId: me.id, toId: card.userId, text: input.text } })
      await notify(tx, card.userId, 'roommate.hello', { title: me.nickname })
    })
    return board(user)
  },
  'Roommates',
)
route(
  'post',
  '/roommates/:id/answer',
  'student',
  '同意后双方才看得到联系方式',
  helloReply,
  async ({ user, id, input }) => {
    await transaction(async (tx) => {
      const { me, card } = await peer(tx, user, id)
      const done = await tx.roommateHello.updateMany({
        where: { fromId: card.userId, toId: me.id, state: 'sent' },
        data: { state: input.accept ? 'accepted' : 'declined' },
      })
      conflict(done.count)
      if (input.accept) await notify(tx, card.userId, 'roommate.accepted', { title: me.nickname })
    })
    return board(user)
  },
  'Roommates',
)
