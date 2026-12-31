import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import type { Request, Response } from 'express'
import { parse as cookies } from 'cookie'
import { TOTP } from 'otpauth'
import type { User } from '@prisma/client'
import {
  codeTarget,
  destination,
  empty,
  googleInput,
  preferences,
  profileInput,
  verifyInput,
  jstDate,
} from '@iesora/shared'
import { db } from './db.js'
import { route } from './http.js'
import { production } from './config.js'
import { adapters } from './services.js'
import { token, unauthorized } from './security.js'
import { audit, allow, check, conflict, day, fail, found, lock, mac, transaction, type Tx } from './core.js'

const cookie = 'iesora_refresh'
const cookieOptions = {
  httpOnly: true,
  secure: production,
  sameSite: 'strict',
  path: '/api/v1/auth',
} as const
const refreshValue = () => randomBytes(40).toString('base64url')
function setCredentials(res: Response, userId: string, sid: string, value: string) {
  res.cookie(cookie, value, { ...cookieOptions, maxAge: 30 * day })
  return { accessToken: token(userId, sid) }
}
function readRefresh(req: Request) {
  const value = cookies(req.headers.cookie ?? '')[cookie]
  if (!value) return unauthorized()
  return mac('refresh:' + value)
}
function publicUser(u: User) {
  return {
    id: u.id,
    nickname: u.nickname,
    joinedAt: u.createdAt,
    avatarUrl: u.avatarKey ? '/api/v1/media/' + u.avatarKey + '/400' : null,
  }
}
export function self(u: User) {
  return {
    ...publicUser(u),
    role: u.role,
    email: u.email,
    phone: u.phone,
    avatarKey: u.avatarKey,
    nationality: u.nationality,
    birthDate: u.birthDate?.toISOString().slice(0, 10) ?? null,
    locale: u.locale,
    schoolId: u.schoolId,
    status: u.status,
    lastActiveAt: u.lastActiveAt,
    onboarded: u.onboarded,
  }
}
async function session(tx: Tx, u: User, totp: string | undefined, isNewUser: boolean) {
  allow(u.status === 'active')
  if (u.role === 'admin') {
    if (!u.totpSecret || !totp) return { error: 'mfa_required' } as const
    const timestamp = Date.now()
    const delta = new TOTP({ secret: u.totpSecret, period: 30 }).validate({
      token: totp,
      timestamp,
      window: 1,
    })
    if (delta === null) return { error: 'mfa_invalid' } as const
    const step = Math.floor(timestamp / 30000) + delta
    const updated = await tx.user.updateMany({
      where: { id: u.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step },
    })
    if (!updated.count) return { error: 'mfa_invalid' } as const
  }
  const fresh = refreshValue()
  const s = await tx.session.create({
    data: {
      userId: u.id,
      refreshHash: mac('refresh:' + fresh),
      expiresAt: new Date(Date.now() + 30 * day),
      mfa: u.role === 'admin',
    },
  })
  await tx.user.update({ where: { id: u.id }, data: { lastActiveAt: new Date() } })
  await audit(tx, u.id, isNewUser ? 'user.register' : 'auth.login', 'user', u.id)
  return { user: self(u), isNewUser, sid: s.id, fresh } as const
}
type SessionResult = Awaited<ReturnType<typeof session>> | { error: 'code_invalid' }
function finish(res: Response, result: SessionResult) {
  if (result.error)
    fail(
      401,
      result.error,
      result.error === 'code_invalid'
        ? '验证码错误、已用或已过期'
        : result.error === 'mfa_required'
          ? '需要管理员动态口令'
          : '动态口令错误或已用，请使用下一个口令',
    )
  const { user, sid, fresh, isNewUser } = result
  return { ...setCredentials(res, user.id, sid, fresh), user, isNewUser }
}
route(
  'post',
  '/auth/codes',
  'public',
  '发送邮箱或短信验证码',
  codeTarget,
  async ({ input }) => {
    const target = destination(input)
    const destinationHash = mac(input.channel + ':' + target)
    const code = String(randomInt(0, 1000000)).padStart(6, '0')
    return transaction(async (tx) => {
      await lock(tx, destinationHash)
      const today = new Date(jstDate() + 'T00:00:00+09:00')
      const recent = await tx.code.findFirst({ where: { destinationHash }, orderBy: { createdAt: 'desc' } })
      if (
        (recent && Date.now() - Number(recent.createdAt) < 60000) ||
        (await tx.code.count({ where: { destinationHash, createdAt: { gte: today } } })) >= 10
      )
        fail(429, 'rate_limited', '每 60 秒一次，每日最多 10 次')
      await tx.code.updateMany({ where: { destinationHash, usedAt: null }, data: { usedAt: new Date() } })
      await tx.code.create({
        data: {
          destinationHash,
          digest: mac(destinationHash + ':' + code),
          expiresAt: new Date(Date.now() + 300000),
        },
      })
      const receipt: unknown = await adapters.sendCode(input.channel, target, code)
      return { expiresInSec: 300, ...(receipt && typeof receipt === 'object' ? receipt : {}) }
    })
  },
  'CodeReceipt',
)
route(
  'post',
  '/auth/verify',
  'public',
  '验证后登录或注册',
  verifyInput,
  async ({ input, res }) => {
    const target = destination(input),
      destinationHash = mac(input.channel + ':' + target)
    const result = await transaction<SessionResult>(async (tx) => {
      await lock(tx, destinationHash)
      const code = await tx.code.findFirst({
        where: { destinationHash, usedAt: null },
        orderBy: { createdAt: 'desc' },
      })
      if (!code || code.expiresAt <= new Date() || code.failCount >= 5) return { error: 'code_invalid' }
      const bad = async () => {
        await tx.code.update({
          where: { id: code.id },
          data: { failCount: { increment: 1 }, usedAt: code.failCount >= 4 ? new Date() : null },
        })
      }
      if (
        !timingSafeEqual(Buffer.from(code.digest), Buffer.from(mac(destinationHash + ':' + input.code)))
      ) {
        await bad()
        return { error: 'code_invalid' }
      }
      const where = input.channel === 'email' ? { email: target } : { phone: target }
      const prior = await tx.user.findUnique({ where })
      const user =
        prior ?? (await tx.user.create({ data: { ...where, locale: input.locale, nickname: '新同学' } }))
      const issued = await session(tx, user, input.totp, !prior)
      if ('error' in issued) {
        if (issued.error === 'mfa_invalid') await bad()
        return issued
      }
      await tx.code.update({ where: { id: code.id }, data: { usedAt: new Date() } })
      return issued
    })
    return finish(res, result)
  },
  'Login',
)
route(
  'post',
  '/auth/google',
  'public',
  '服务端验证 Google ID token',
  googleInput,
  async ({ input, res }) => {
    const { sub, email } = await adapters.google(input.idToken)
    const result = await transaction(async (tx) => {
      await lock(tx, 'google:' + sub)
      const prior = await tx.user.findUnique({ where: { googleSub: sub } })
      const byEmail = !prior && email ? await tx.user.findUnique({ where: { email } }) : null
      conflict(!byEmail?.googleSub || byEmail.googleSub === sub, '邮箱已绑定其他账号')
      const user =
        prior ??
        (byEmail
          ? await tx.user.update({ where: { id: byEmail.id }, data: { googleSub: sub } })
          : await tx.user.create({
              data: { googleSub: sub, email, locale: input.locale, nickname: '新同学' },
            }))
      return session(tx, user, input.totp, !prior && !byEmail)
    })
    return finish(res, result)
  },
  'Login',
)
route(
  'post',
  '/auth/refresh',
  'refresh',
  '轮换刷新凭证',
  empty,
  async ({ req, res }) => {
    const refreshHash = readRefresh(req),
      fresh = refreshValue()
    const s = await transaction(async (tx) => {
      const row = await tx.session.findUnique({ where: { refreshHash }, include: { user: true } })
      if (
        !row ||
        row.revokedAt ||
        row.expiresAt <= new Date() ||
        row.user.status !== 'active' ||
        (row.user.role === 'admin' && (!row.mfa || !row.user.totpSecret))
      )
        return unauthorized()
      const hit = await tx.session.updateMany({
        where: { id: row.id, refreshHash, revokedAt: null },
        data: { refreshHash: mac('refresh:' + fresh), expiresAt: new Date(Date.now() + 30 * day) },
      })
      if (!hit.count) return unauthorized()
      return row
    })
    return setCredentials(res, s.userId, s.id, fresh)
  },
  'Token',
)
for (const action of ['logout', 'logout-all'])
  route(
    'post',
    '/auth/' + action,
    'login',
    action === 'logout' ? '退出本设备' : '退出所有设备',
    empty,
    async ({ user, sid, res }) => {
      await transaction(async (tx) => {
        await tx.session.updateMany({
          where: { userId: user.id, id: action === 'logout' ? sid : undefined, revokedAt: null },
          data: { revokedAt: new Date() },
        })
        await audit(tx, user.id, 'auth.' + action, 'user', user.id)
      })
      res.clearCookie(cookie, cookieOptions)
    },
  )

route(
  'get',
  '/me',
  'login',
  '个人资料和记录数',
  empty,
  async ({ user }) => {
    const userId = user.id,
      studentId = user.id
    const [contacts, favorites, inquiries, viewings, applications, unread] = await Promise.all([
      db.userContact.findMany({ where: { userId }, select: { method: true, value: true } }),
      db.favorite.count({ where: { userId } }),
      db.inquiry.count({ where: { studentId } }),
      db.viewing.count({ where: { studentId } }),
      db.contractApplication.count({ where: { studentId } }),
      db.notification.count({ where: { userId, readAt: null } }),
    ])
    return {
      user: { ...self(user), contacts },
      agent: user.agent,
      counts: { favorites, inquiries, viewings, applications, unread },
    }
  },
  'Me',
)
route(
  'patch',
  '/me',
  'login',
  '更新资料和联系方式',
  profileInput,
  ({ input, user }) =>
    transaction(async (tx) => {
      const { birthDate, contacts, ...patch } = input
      if (input.avatarKey)
        allow(
          await tx.asset.findFirst({
            where: { id: input.avatarKey, ownerId: user.id, purpose: 'avatar', complete: true },
          }),
        )
      if (input.schoolId) check(await tx.school.findUnique({ where: { id: input.schoolId } }), '学校不存在')
      if (contacts) {
        await tx.userContact.deleteMany({ where: { userId: user.id } })
        await tx.userContact.createMany({ data: contacts.map((c) => ({ ...c, userId: user.id })) })
      }
      const updated = await tx.user.update({
        where: { id: user.id },
        data: {
          ...patch,
          birthDate: birthDate ? new Date(birthDate) : birthDate,
          onboarded: input.nickname ? true : undefined,
        },
        include: { contacts: { select: { method: true, value: true } } },
      })
      await audit(tx, user.id, 'profile.edit', 'user', user.id, undefined, { fields: Object.keys(input) })
      return { user: { ...self(updated), contacts: updated.contacts } }
    }),
  'UserResult',
)
route(
  'get',
  '/me/preferences',
  'login',
  '通知和隐私偏好',
  empty,
  ({ user }) => ({ notify: user.notify, privacy: user.privacy }),
  'Preferences',
)
route(
  'patch',
  '/me/preferences',
  'login',
  '修改偏好',
  preferences,
  ({ user, input }) =>
    db.user.update({ where: { id: user.id }, data: input, select: { notify: true, privacy: true } }),
  'Preferences',
)
route(
  'get',
  '/users/:id',
  'public',
  '公开个人资料',
  empty,
  async ({ id }) => {
    const u = found(await db.user.findFirst({ where: { id, status: 'active', privacy: true } }))
    const { nickname, avatarUrl, joinedAt } = publicUser(u)
    return { nickname, avatarUrl, joinedAt }
  },
  'PublicUser',
)
route('delete', '/me', 'login', '注销并匿名化，保留必要对账记录', empty, async ({ user, res }) => {
  const userId = user.id
  await transaction(async (tx) => {
    await lock(tx, 'user:' + userId)
    await tx.userContact.deleteMany({ where: { userId } })
    await tx.favorite.deleteMany({ where: { userId } })
    await tx.savedSearch.deleteMany({ where: { userId } })
    await tx.sharedList.deleteMany({ where: { ownerId: userId } })
    await tx.roommateCard.deleteMany({ where: { userId } })
    await tx.roommateHello.deleteMany({ where: { OR: [{ fromId: userId }, { toId: userId }] } })
    await tx.idempotency.deleteMany({ where: { userId } })
    await tx.notification.deleteMany({ where: { userId } })
    await tx.session.deleteMany({ where: { userId } })
    await tx.viewing.updateMany({
      where: { studentId: userId },
      data: { contactValue: '[deleted]', note: null },
    })
    await tx.inquiry.updateMany({
      where: { studentId: userId },
      data: { contactMethod: null, contactValue: null, outcomeNote: null },
    })
    await tx.contractApplication.updateMany({ where: { studentId: userId }, data: { message: null } })
    await tx.message.updateMany({
      where: { senderId: userId },
      data: { body: '[deleted]', fileKey: null, type: 'text' },
    })
    await tx.review.updateMany({ where: { reviewerId: userId }, data: { body: '[deleted]' } })
    await tx.report.updateMany({ where: { reporterId: userId }, data: { note: null, evidenceKeys: [] } })
    await tx.asset.updateMany({
      where: { ownerId: userId, purpose: { not: 'contract' } },
      data: { complete: false },
    })
    if (user.agent) {
      await tx.agent.update({
        where: { userId },
        data: { phone: '[deleted]', representative: '[deleted]', verifyStatus: 'revoked' },
      })
      await tx.property.updateMany({
        where: { agentId: user.agent.id, status: 'published' },
        data: { status: 'hidden', delistReason: 'withdrawn' },
      })
    }
    await tx.user.update({
      where: { id: userId },
      data: {
        nickname: '已注销',
        lineUserId: null,
        lineCode: null,
        lineCodeUntil: null,
        alertChannel: 'app',
        email: null,
        phone: null,
        googleSub: null,
        avatarKey: null,
        birthDate: null,
        nationality: null,
        schoolId: null,
        privacy: false,
        notify: false,
        status: 'deleted',
        totpSecret: null,
      },
    })
    await audit(tx, userId, 'user.anonymize', 'user', userId, { status: 'active' }, { status: 'deleted' })
  })
  res.clearCookie(cookie, cookieOptions)
})
