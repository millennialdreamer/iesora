import { createHash, createHmac } from 'node:crypto'
import { Prisma, type User, type Agent } from '@prisma/client'
import { settingsInput, jstDate } from '@iesora/shared'
import { config } from './config.js'
import { db } from './db.js'
export type Tx = Prisma.TransactionClient
export type Actor = User & { agent: Agent | null }
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message)
  }
}
export function fail(status: number, code: string, message: string, details?: unknown): never {
  throw new HttpError(status, code, message, details)
}
export function check(ok: unknown, message = '请求参数有误'): asserts ok {
  if (!ok) fail(422, 'validation', message)
}
export function allow(ok: unknown): asserts ok {
  if (!ok) fail(403, 'forbidden', '没有操作此资源的权限')
}
export function conflict(ok: unknown, message = '当前状态不允许此操作'): asserts ok {
  if (!ok) fail(409, 'conflict', message)
}
export function found<T>(row: T | null | undefined): T {
  if (row == null) fail(404, 'not_found', '记录不存在')
  return row
}
export const unavailable = () => fail(503, 'unavailable', '服务尚未配置')
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export const mac = (s: string) => createHmac('sha256', config.JWT_SECRET).update(s).digest('hex')
export const json = (v: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(v))
export const hour = 3600000,
  day = 24 * hour
export const monthOf = (date = new Date()) => jstDate(date).slice(0, 7)
export function period(month: string) {
  const gte = new Date(month + '-01T00:00:00+09:00')
  const lt = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 1, -9))
  return { gte, lt }
}
export const cardUser = { id: true, nickname: true } as const
export const cardAgent = {
  id: true,
  company: true,
  licenseNo: true,
  rating: true,
  reviewCount: true,
  creditScore: true,
  replyMinutes: true,
  dealCount: true,
} as const
export const brief = {
  id: true,
  title: true,
  art: true,
  rent: true,
  mgmtFee: true,
  layout: true,
  status: true,
} as const
export const parties = {
  property: { select: brief },
  student: { select: cardUser },
  agent: { select: cardAgent },
} as const
// A failed transaction must never signal a message or send a push.
type Delivery = () => Promise<void>
const deliveries = new WeakMap<Tx, Delivery[]>()
export function afterCommit(tx: Tx, send: Delivery) {
  deliveries.get(tx)?.push(send)
}
export async function transaction<T>(fn: (tx: Tx) => Promise<T>) {
  const queue: Delivery[] = []
  const result = await db.$transaction(
    async (tx) => {
      deliveries.set(tx, queue)
      try {
        return await fn(tx)
      } finally {
        deliveries.delete(tx)
      }
    },
    { maxWait: 8000, timeout: 30000 },
  )
  for (const send of queue)
    void send().catch(() => console.warn('Device delivery failed. In-app notification remains available.'))
  return result
}
export async function lock(tx: Tx, key: string) {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`
}
export async function audit(
  tx: Tx,
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string,
  before?: unknown,
  after?: unknown,
) {
  // Deliberately use only status, amounts or field names here. Never log codes, tokens or personal documents.
  await tx.auditLog.create({
    data: {
      actorId,
      action,
      targetType,
      targetId,
      before: before == null ? undefined : json(before),
      after: after == null ? undefined : json(after),
    },
  })
}
export async function settings(tx: Tx = db) {
  const list = await tx.setting.findMany({ where: { key: { in: Object.keys(settingsInput.shape) } } })
  return settingsInput.parse(Object.fromEntries(list.map((a) => [a.key, a.value])))
}
export function change(from: string, to: string, edges: Record<string, readonly string[]>) {
  conflict(edges[from]?.includes(to), '不允许从 ' + from + ' 变为 ' + to)
}
export function paginate<T extends { id: string }>(items: T[], opts: { cursor?: string; limit: number }) {
  const start = opts.cursor ? items.findIndex((x) => x.id === opts.cursor) + 1 : 0
  check(!opts.cursor || start > 0, '无效的分页位置')
  const part = items.slice(start, start + opts.limit)
  return {
    items: part,
    total: items.length,
    nextCursor: start + part.length < items.length ? part.at(-1)!.id : null,
  }
}
export const newest = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.UserOrderByWithRelationInput[]
export function pageArgs(opts: { cursor?: string; limit: number }) {
  return {
    take: opts.limit + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    orderBy: newest,
  }
}
export function pageResult<T extends { id: string }>(items: T[], opts: { limit: number }) {
  return {
    items: items.slice(0, opts.limit),
    nextCursor: items.length > opts.limit ? items[opts.limit - 1]!.id : null,
  }
}
export async function notify(tx: Tx, userId: string, type: string, params: unknown) {
  const n = await tx.notification.create({ data: { userId, type, params: json(params) } })
  // Preferences control external delivery only. The in-app inbox is durable.
  const recipient = await tx.user.findUnique({
    where: { id: userId },
    select: { notify: true, status: true, alertChannel: true },
  })
  if (recipient?.notify && recipient.status === 'active')
    afterCommit(tx, async () => {
      const { adapters } = await import('./services.js')
      await adapters.push(userId, type, recipient.alertChannel, params)
    })
  return n
}
export async function idempotent<T>(
  userId: string,
  key: string | undefined,
  request: unknown,
  action: (t: Tx) => Promise<T>,
) {
  return transaction(async (tx) => {
    if (!key) return action(tx)
    check(/^[\x21-\x7e]{1,160}$/.test(key), 'Idempotency-Key 长度应为 1–160')
    const requestHash = digest(JSON.stringify(request))
    await lock(tx, 'idem:' + userId + ':' + key)
    const old = await tx.idempotency.findUnique({ where: { userId_key: { userId, key } } })
    if (old) {
      conflict(old.requestHash === requestHash, '请求键已用于其他请求')
      return old.response as T
    }
    const result = await action(tx)
    await tx.idempotency.create({ data: { userId, key, requestHash, response: json(result) } })
    return result
  })
}
