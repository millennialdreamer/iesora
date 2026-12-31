import express, { type Request, type Response, type ErrorRequestHandler } from 'express'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { uuid } from '@iesora/shared'
import { authenticate, unauthorized, type Principal } from './security.js'
import { HttpError, fail, allow, type Actor } from './core.js'
import { config } from './config.js'
export const router = express.Router()
export type Permission = 'public' | 'login' | 'student' | 'agent' | 'admin' | 'refresh'
export interface Context<T> {
  req: Request
  res: Response
  input: T
  id: string
  user: Actor
  agentId: string
  viewer?: Actor
  sid: string
  key?: string
}
export type Definition = {
  method: string
  path: string
  permission: Permission
  summary: string
  schema: z.ZodTypeAny
  response: string
}
export const registry: Definition[] = []
export function route<S extends z.ZodTypeAny>(
  method: 'get' | 'post' | 'patch' | 'put' | 'delete',
  path: string,
  permission: Permission,
  summary: string,
  schema: S,
  fn: (c: Context<z.output<S>>) => unknown,
  response = 'Success',
) {
  registry.push({ method, path, permission, summary, schema, response })
  router[method](path, async (req, res) => {
    let principal: Principal | undefined
    const header = req.get('authorization')
    if (permission !== 'refresh' && header) {
      if (!header.startsWith('Bearer ')) unauthorized()
      principal = await authenticate(header.slice(7))
    }
    if (permission !== 'public' && permission !== 'refresh') {
      if (!principal) unauthorized()
      if (permission === 'agent')
        allow(principal.user.role === 'agent' && principal.user.agent?.verifyStatus === 'approved')
      else if (permission !== 'login') allow(principal.user.role === permission)
    }
    const key = Object.values(req.params)[0]
    const id = key ? (path.includes(':locale') ? String(key) : uuid.parse(key)) : ''
    const query: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(req.query)) query[k.replace(/\[\]$/, '')] = v
    const input = schema.parse(method === 'get' ? query : (req.body ?? {}))
    const result = await fn({
      req,
      res,
      input,
      id,
      viewer: principal?.user,
      get user() {
        return principal?.user ?? unauthorized()
      },
      get sid() {
        return principal?.sid ?? unauthorized()
      },
      get agentId() {
        const a = principal?.user.agent
        allow(a?.verifyStatus === 'approved' && principal?.user.role === 'agent')
        return a!.id
      },
      key: req.get('idempotency-key'),
    })
    if (!res.headersSent) res.json(result ?? { ok: true })
  })
}
export const errors: ErrorRequestHandler = (e, _req, res, _next) => {
  let error: HttpError
  if (e instanceof HttpError) error = e
  else if (e instanceof z.ZodError)
    error = new HttpError(
      422,
      'validation',
      '请检查输入内容',
      e.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    )
  else if (e instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(e.code))
    error = new HttpError(409, 'conflict', '已有进行中的记录或当前状态已变更')
  else if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025')
    error = new HttpError(404, 'not_found', '记录不存在')
  else if (
    (e instanceof Prisma.PrismaClientKnownRequestError && ['P2003', 'P2004', 'P2020'].includes(e.code)) ||
    [400, 413, 415].includes(e.status)
  )
    error = new HttpError(422, 'validation', '请求内容或关联资源不正确')
  else {
    console.error(
      'Unhandled request error',
      e.name,
      e.code,
      process.env.NODE_ENV === 'test' ? e.message : '',
    )
    error = new HttpError(500, 'server', '服务暂时不可用')
  }
  res
    .status(error.status)
    .json({ error: { code: error.code, message: error.message, details: error.details } })
}
export function baseApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    })
    const origin = req.get('origin')
    if (origin && !config.origins.includes(origin)) fail(403, 'origin', '不支持此来源')
    if (origin)
      res.vary('Origin').set({
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Headers':
          'Content-Type,Authorization,Idempotency-Key,If-None-Match,X-Inquiry-Version',
        'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
        'Access-Control-Expose-Headers': 'ETag',
      })
    if (req.method === 'OPTIONS') {
      res.sendStatus(204)
      return
    }
    next()
  })
  app.use(
    express.json({
      limit: '512kb',
      // Webhook signatures cover the original bytes, not the parsed object.
      verify: (req, _res, buf) => {
        if (req.url?.startsWith('/api/v1/webhooks/')) (req as Request & { raw?: Buffer }).raw = buf
      },
    }),
  )
  app.set('json replacer', function (this: Record<string, unknown>, key: string, value: unknown) {
    return this[key] instanceof Prisma.Decimal ? Number(value) : value
  })
  return app
}
