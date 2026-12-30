import jwt from 'jsonwebtoken'
import { db } from './db.js'
import { config } from './config.js'
import { fail, allow, type Actor } from './core.js'
export type Principal = { user: Actor; sid: string; expiresAt: number }
export function token(userId: string, sid: string) {
  return jwt.sign({ sid }, config.JWT_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    expiresIn: '15m',
    issuer: 'iesora',
    audience: 'v1',
  })
}
export function unauthorized(message = '请重新登录'): never {
  return fail(401, 'unauthorized', message)
}
export async function authenticate(raw: string): Promise<Principal> {
  let payload: jwt.JwtPayload | string
  try {
    payload = jwt.verify(raw, config.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'iesora',
      audience: 'v1',
    })
  } catch {
    return unauthorized()
  }
  if (typeof payload === 'string' || !payload.sub || typeof payload.sid !== 'string' || !payload.exp)
    return unauthorized()
  const s = await db.session.findUnique({
    where: { id: payload.sid },
    include: { user: { include: { agent: true } } },
  })
  if (
    !s ||
    s.revokedAt ||
    s.expiresAt <= new Date() ||
    s.userId !== payload.sub ||
    s.user.status !== 'active'
  )
    return unauthorized()
  if (s.user.role === 'admin') allow(s.mfa && s.user.totpSecret)
  return { user: s.user, sid: s.id, expiresAt: payload.exp * 1000 }
}
