import {
  channelInput,
  empty,
  filters,
  searchEditInput,
  searchSaveInput,
  sharedListInput,
  sharedNoteInput,
  rankHomes,
  readBudget,
  type Frequency,
} from '@iesora/shared'
import { z } from 'zod'
import { config } from './config.js'
import { db } from './db.js'
import { route } from './http.js'
import { check, conflict, day, digest, fail, found, hour, lock, notify, transaction } from './core.js'
import { cardCosts, listings, live, project, withListing } from './properties.js'
import { lineCode, lineReady, replyLine, signedByLine } from './outbound.js'
import { adapters } from './services.js'

const searchLimit = 10,
  listLimit = 10,
  noteLimit = 200

/** Unknown keys are dropped, so an address saved by an older version keeps working. */
async function run(query: string) {
  const values: Record<string, string> = {}
  for (const [k, v] of new URLSearchParams(query)) if (k in filters.shape) values[k] = v
  const parsed = filters.safeParse(values)
  if (!parsed.success) return []
  // The move-in budget and the map area are judged exactly as on the result page.
  return rankHomes(await listings(parsed.data), readBudget(new URLSearchParams(query))).fit
}
type Stored = { id: string; name: string; query: string; frequency: string; seen: string[] }
async function present(s: Stored) {
  const homes = await run(s.query)
  return {
    id: s.id,
    name: s.name,
    query: s.query,
    frequency: s.frequency,
    total: homes.length,
    fresh: homes.filter((p) => !s.seen.includes(p.id)).length,
  }
}
route(
  'get',
  '/me/searches',
  'student',
  '保存的找房条件和新房源数',
  empty,
  async ({ user }) => {
    const rows = await db.savedSearch.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    })
    return { items: await Promise.all(rows.map(present)) }
  },
  'SearchAlerts',
)
route(
  'post',
  '/me/searches',
  'student',
  '保存找房条件，有新房源时提醒',
  searchSaveInput,
  async ({ user, input }) => {
    const seen = (await run(input.query)).map((p) => p.id)
    const row = await transaction(async (tx) => {
      await lock(tx, 'searches:' + user.id)
      const where = { userId_query: { userId: user.id, query: input.query } }
      if (!(await tx.savedSearch.findUnique({ where })))
        conflict(
          (await tx.savedSearch.count({ where: { userId: user.id } })) < searchLimit,
          '最多保存 10 组条件',
        )
      return tx.savedSearch.upsert({
        where,
        create: { ...input, userId: user.id, seen },
        update: { name: input.name, frequency: input.frequency },
      })
    })
    return present(row)
  },
  'SearchAlert',
)
route(
  'patch',
  '/me/searches/:id',
  'student',
  '改名或改提醒频率',
  searchEditInput,
  async ({ user, input, id }) => {
    const { count } = await db.savedSearch.updateMany({ where: { id, userId: user.id }, data: input })
    found(count || null)
    return present(await db.savedSearch.findUniqueOrThrow({ where: { id } }))
  },
  'SearchAlert',
)
route('delete', '/me/searches/:id', 'student', '删除保存的条件', empty, async ({ user, id }) => {
  found((await db.savedSearch.deleteMany({ where: { id, userId: user.id } })).count || null)
})
type Way = { alertChannel: string; lineUserId: string | null; email: string | null }
const way = (u: Way, code?: string) => ({
  channel: u.alertChannel,
  available: adapters.channels(),
  hasEmail: !!u.email,
  line: { linked: !!u.lineUserId, addUrl: lineReady() ? config.LINE_ADD_URL! : null, code: code ?? null },
})
route(
  'get',
  '/me/alert-channel',
  'login',
  '提醒发到哪里，以及已接通的渠道',
  empty,
  ({ user }) => way(user),
  'AlertChannel',
)
route(
  'put',
  '/me/alert-channel',
  'login',
  '选择提醒渠道',
  channelInput,
  async ({ user, input }) => {
    check(adapters.channels().includes(input.channel), '这个渠道还没有接通')
    check(input.channel !== 'email' || !!user.email, '先在个人资料里填邮箱')
    check(input.channel !== 'line' || !!user.lineUserId, '先绑定 LINE')
    return way(await db.user.update({ where: { id: user.id }, data: { alertChannel: input.channel } }))
  },
  'AlertChannel',
)
route(
  'post',
  '/me/line',
  'login',
  '取一个 15 分钟内有效的绑定码，发给官方 LINE 账号即可绑定',
  empty,
  async ({ user }) => {
    check(lineReady(), '这个渠道还没有接通')
    const code = lineCode()
    return way(
      await db.user.update({
        where: { id: user.id },
        data: { lineCode: code, lineCodeUntil: new Date(Date.now() + 15 * 60000) },
      }),
      code,
    )
  },
  'AlertChannel',
)
/** Alerts fall back to the inbox, so nobody silently stops hearing from us. */
const unlinked = { lineUserId: null, lineCode: null, lineCodeUntil: null }
const forget = (where: { id: string } | { lineUserId: string }) =>
  transaction(async (tx) => {
    await tx.user.updateMany({ where: { ...where, alertChannel: 'line' }, data: { alertChannel: 'app' } })
    await tx.user.updateMany({ where, data: unlinked })
  })
route('delete', '/me/line', 'login', '解除 LINE 绑定，提醒改回站内', empty, ({ user }) =>
  forget({ id: user.id }),
)
const lineEvents = z.object({
  events: z.array(
    z.object({
      type: z.string(),
      replyToken: z.string().optional(),
      source: z.object({ type: z.string(), userId: z.string().max(64).optional() }).optional(),
      message: z.object({ type: z.string(), text: z.string().optional() }).optional(),
    }),
  ),
})
route(
  'post',
  '/webhooks/line',
  'public',
  'LINE 官方账号的回调，校验签名后绑定或解绑',
  lineEvents,
  async ({ req, input }) => {
    if (!signedByLine((req as typeof req & { raw?: Buffer }).raw, req.get('x-line-signature')))
      fail(401, 'signature', '签名无效')
    for (const e of input.events) {
      const from = e.source?.type === 'user' ? e.source.userId : undefined
      if (!from) continue
      if (e.type === 'unfollow') {
        await forget({ lineUserId: from })
        continue
      }
      const code = e.type === 'message' && e.message?.text?.trim().toUpperCase()
      if (!code || !/^[A-Z2-9]{8}$/.test(code)) continue
      const linked = await transaction(async (tx) => {
        const user = await tx.user.findFirst({
          where: { lineCode: code, lineCodeUntil: { gt: new Date() }, status: 'active' },
        })
        if (!user) return
        // One LINE account belongs to one person. Linking it again moves it.
        await tx.user.updateMany({
          where: { lineUserId: from, id: { not: user.id }, alertChannel: 'line' },
          data: { alertChannel: 'app' },
        })
        await tx.user.updateMany({
          where: { lineUserId: from, id: { not: user.id } },
          data: { lineUserId: null },
        })
        return tx.user.update({
          where: { id: user.id },
          data: { lineUserId: from, lineCode: null, lineCodeUntil: null, alertChannel: 'line' },
        })
      })
      const words = linked
        ? {
            zh: '绑定好了，新房提醒会发到这里。',
            ja: '連携しました。新着はここに届きます。',
            en: 'Linked. Alerts will arrive here.',
          }
        : {
            zh: '这串字不对或过期了，请回网站重新取一个。',
            ja: 'コードが無効か期限切れです。サイトで再発行してください。',
            en: 'That code is wrong or expired. Get a new one on the site.',
          }
      const text = linked ? (words[linked.locale as 'zh'] ?? words.zh) : Object.values(words).join('\n')
      // The link is already saved. A lost reply must not make LINE resend the event.
      if (e.replyToken) await replyLine(e.replyToken, text).catch(() => undefined)
    }
  },
)

route(
  'get',
  '/me/lists',
  'student',
  '我分享出去的清单',
  empty,
  async ({ user }) => {
    const rows = await db.sharedList.findMany({
      where: { ownerId: user.id },
      include: {
        items: { orderBy: { sort: 'asc' }, select: { propertyId: true } },
        notes: { select: { authorKey: true } },
      },
      orderBy: { updatedAt: 'desc' },
    })
    return {
      items: rows.map((r) => ({
        id: r.id,
        title: r.title,
        updatedAt: r.updatedAt,
        homes: r.items.length,
        people: new Set(r.notes.map((n) => n.authorKey)).size,
        propertyIds: r.items.map((i) => i.propertyId),
      })),
    }
  },
  'SharedBriefs',
)
for (const method of ['post', 'put'] as const)
  route(
    method,
    '/me/lists' + (method === 'put' ? '/:id' : ''),
    'student',
    method === 'put' ? '改清单名称和房源' : '建一份可分享的清单',
    sharedListInput,
    ({ user, input, id }) =>
      transaction(async (tx) => {
        await lock(tx, 'lists:' + user.id)
        const wanted = [...new Set(input.propertyIds)]
        const prior = id
          ? found(
              await tx.sharedList.findFirst({ where: { id, ownerId: user.id }, include: { items: true } }),
            )
          : undefined
        const kept = prior?.items.map((i) => i.propertyId) ?? []
        // A home that has since been taken down may stay on the list; only new ones must be open.
        const added = wanted.filter((p) => !kept.includes(p))
        check(
          (await tx.property.count({ where: { ...live, id: { in: added } } })) === added.length,
          '有房源已下架',
        )
        if (!prior)
          conflict(
            (await tx.sharedList.count({ where: { ownerId: user.id } })) < listLimit,
            '最多分享 10 份清单',
          )
        const list = prior
          ? await tx.sharedList.update({
              where: { id },
              data: { title: input.title, updatedAt: new Date() },
            })
          : await tx.sharedList.create({ data: { title: input.title, ownerId: user.id } })
        await tx.sharedItem.deleteMany({ where: { listId: list.id } })
        await tx.sharedItem.createMany({
          data: wanted.map((propertyId, sort) => ({ listId: list.id, propertyId, sort })),
        })
        await tx.sharedNote.deleteMany({ where: { listId: list.id, propertyId: { notIn: wanted } } })
        return { id: list.id }
      }),
    'SharedRef',
  )
route('delete', '/me/lists/:id', 'student', '停止分享，链接立即失效', empty, async ({ user, id }) => {
  found((await db.sharedList.deleteMany({ where: { id, ownerId: user.id } })).count || null)
})
/** The random id is the key to the list. Contact details and rater keys never leave the server. */
async function sharedView(id: string) {
  const list = found(
    await db.sharedList.findFirst({
      where: { id, owner: { status: 'active' } },
      include: {
        owner: { select: { nickname: true } },
        items: { orderBy: { sort: 'asc' }, include: { property: { select: { title: true } } } },
        notes: { orderBy: { updatedAt: 'desc' } },
      },
    }),
  )
  const open = await cardCosts(
    (
      await db.property.findMany({
        where: { ...live, id: { in: list.items.map((i) => i.propertyId) } },
        include: withListing,
      })
    ).map((p) => project(p)),
  )
  return {
    id: list.id,
    title: list.title,
    owner: list.owner.nickname,
    updatedAt: list.updatedAt,
    items: list.items.map((i) => ({
      id: i.propertyId,
      title: i.property.title,
      property: open.find((p) => p.id === i.propertyId) ?? null,
    })),
    notes: list.notes.map(({ id, propertyId, author, stars, text, updatedAt }) => ({
      id,
      propertyId,
      author,
      stars,
      text,
      updatedAt,
    })),
  }
}
route(
  'get',
  '/shared/:id',
  'public',
  '凭链接打开清单，不需要登录',
  empty,
  ({ id }) => sharedView(id),
  'SharedList',
)
route(
  'post',
  '/shared/:id/notes',
  'public',
  '凭链接给清单里的房源打分留言；同一人再次提交会覆盖自己的',
  sharedNoteInput,
  async ({ id, input }) => {
    await transaction(async (tx) => {
      await lock(tx, 'shared:' + id)
      const list = found(
        await tx.sharedList.findFirst({
          where: { id, items: { some: { propertyId: input.propertyId } } },
          include: { items: { where: { propertyId: input.propertyId }, include: { property: true } } },
        }),
      )
      const authorKey = digest(id + input.authorKey)
      const where = {
        listId_propertyId_authorKey: { listId: id, propertyId: input.propertyId, authorKey },
      }
      const values = { author: input.author, stars: input.stars, text: input.text || null }
      const prior = await tx.sharedNote.findUnique({ where })
      if (!prior)
        conflict((await tx.sharedNote.count({ where: { listId: id } })) < noteLimit, '这份清单的留言已满')
      await tx.sharedNote.upsert({
        where,
        update: values,
        create: { ...values, listId: id, propertyId: input.propertyId, authorKey },
      })
      await tx.sharedList.update({ where: { id }, data: { updatedAt: new Date() } })
      if (!prior)
        await notify(tx, list.ownerId, 'list.note', {
          listId: id,
          title: list.items[0]!.property.title,
          author: input.author,
        })
    })
    return sharedView(id)
  },
  'SharedList',
)

const gap: Record<Frequency, number> = { instant: 0, daily: day, weekly: 7 * day, off: Infinity }
/** One message per search however many homes appeared, at the pace the renter chose. */
export async function alertSearches(now = new Date()) {
  const rows = await db.savedSearch.findMany({
    where: { frequency: { not: 'off' }, user: { status: 'active' } },
  })
  let sent = 0
  for (const s of rows) {
    // Ticks land slightly early or late, so a day counts as done after 23 and a half hours.
    if (+now - +s.sentAt < gap[s.frequency as Frequency] - (s.frequency === 'instant' ? 0 : hour / 2))
      continue
    const homes = await run(s.query)
    const fresh = homes.filter((p) => !s.seen.includes(p.id))
    if (!fresh.length) continue
    await transaction(async (tx) => {
      const { count } = await tx.savedSearch.updateMany({
        where: { id: s.id, sentAt: s.sentAt },
        data: { sentAt: now, seen: homes.map((p) => p.id) },
      })
      if (!count) return
      sent++
      await notify(tx, s.userId, 'search.new', {
        searchId: s.id,
        query: s.query,
        title: s.name,
        count: String(fresh.length),
        homes: fresh
          .slice(0, 3)
          .map((p) => p.title)
          .join(' · '),
      })
    })
  }
  return sent
}
/** Tells people who saved a home when it gets cheaper, is applied for, goes away or comes back. */
export async function alertFavorites() {
  const rows = await db.favorite.findMany({
    where: { user: { status: 'active' } },
    include: {
      property: {
        include: {
          agent: { include: { user: { select: { status: true } } } },
          applications: {
            where: { status: { in: ['pending', 'approved', 'reviewing', 'needs_info'] } },
            select: { studentId: true },
          },
        },
      },
    },
  })
  let sent = 0
  for (const f of rows) {
    const p = f.property
    // A listing under a routine re-check is neither open nor gone; wait for the outcome.
    if (p.status === 'in_review') continue
    const open =
      p.status === 'published' && p.agent.verifyStatus === 'approved' && p.agent.user.status === 'active'
    const others = p.applications.some((a) => a.studentId !== f.userId)
    const state = !open ? 'gone' : others ? 'applied' : 'open'
    const monthly = p.rent + p.mgmtFee
    const before = f.monthly ?? monthly
    if (state === f.state && monthly === f.monthly) continue
    await transaction(async (tx) => {
      const { count } = await tx.favorite.updateMany({
        where: { id: f.id, state: f.state, monthly: f.monthly },
        data: { state, monthly },
      })
      if (!count) return
      const info = { propertyId: p.id, title: p.title }
      if (state !== f.state) {
        sent++
        const type = state === 'open' || (state === 'applied' && f.state === 'gone') ? 'back' : state
        await notify(tx, f.userId, 'favorite.' + type, info)
      }
      if (state !== 'gone' && monthly < before) {
        sent++
        await notify(tx, f.userId, 'favorite.price', { ...info, from: String(before), to: String(monthly) })
      }
    })
  }
  return sent
}
/** A few hours after a confirmed viewing, asks for the impressions while they are fresh. */
export async function alertViewings(now = new Date()) {
  const rows = await db.viewing.findMany({
    where: { status: { in: ['confirmed', 'completed'] }, updatedAt: { gte: new Date(+now - 90 * day) } },
    include: { property: { select: { id: true, title: true } } },
  })
  let sent = 0
  for (const v of rows) {
    const end = Date.parse((v.confirmedSlot as { endAt?: string } | null)?.endAt ?? '')
    if (!(end < +now) || +now - end > 2 * day) continue
    sent += await transaction(async (tx) => {
      await lock(tx, 'viewing-note:' + v.id)
      const told = await tx.notification.count({
        where: { userId: v.studentId, type: 'viewing.note', params: { path: ['visitId'], equals: v.id } },
      })
      if (told) return 0
      await notify(tx, v.studentId, 'viewing.note', {
        visitId: v.id,
        propertyId: v.property.id,
        title: v.property.title,
      })
      return 1
    })
  }
  return sent
}
