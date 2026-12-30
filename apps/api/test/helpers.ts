import { after } from 'node:test'
import { once } from 'node:events'
import { type AddressInfo } from 'node:net'
import assert from 'node:assert/strict'
import { db } from './db.js'
import { development, currentOtp } from '../dev/local.js'
import { attachSockets } from '../src/chat.js'
import { createApp } from '../src/app.js'
import sharp from 'sharp'
export { db, currentOtp }
development()
const app = createApp()
const server = app.listen(0, '127.0.0.1')
attachSockets(server)
await once(server, 'listening')
export const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/v1'
after(async () => {
  if (server) await new Promise<void>((r) => server.close(() => r()))
})
type Headers = Record<string, string>
export async function call(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
  status = 200,
  headers: Headers = {},
) {
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = (await r.json()) as any
  assert.equal(r.status, status, method + ' ' + path + ' ' + JSON.stringify(data).slice(0, 360))
  if (status >= 400) assert.ok(data.error?.code && data.error.message)
  if (r.headers.get('set-cookie')) data._cookie = r.headers.get('set-cookie')
  return data
}
export const get = (p: string, t?: string, s?: number) => call('GET', p, undefined, t, s)
export const post = (p: string, b: unknown = {}, t?: string, s?: number, h?: Headers) =>
  call('POST', p, b, t, s, h)
export const patch = (p: string, b: unknown, t: string, s?: number) => call('PATCH', p, b, t, s)
export const target = (id: string) => ({ channel: 'email', destination: id + '@example.test' })
export async function login(id: string) {
  const d = target(id),
    code = (await post('/auth/codes', d)).previewCode
  return post('/auth/verify', {
    ...d,
    code,
    locale: 'zh',
    totp: id === 'admin' ? await currentOtp() : undefined,
  })
}
export const access = async (id: string): Promise<string> => (await login(id)).accessToken
export async function upload(token: string, purpose: string, buf?: Buffer, mime = 'image/png') {
  const data =
    buf ??
    (await sharp({ create: { width: 1600, height: 1000, channels: 3, background: '#18cc91' } })
      .withMetadata()
      .png()
      .toBuffer())
  const { fileKey, uploadUrl } = await post('/files/presign', { purpose, mime, size: data.length }, token)
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    body: new Uint8Array(data),
    headers: { 'Content-Type': mime },
  })
  assert.equal(res.status, 200)
  const file = await post('/files/' + fileKey + '/complete', {}, token)
  return { ...file, uploadUrl }
}
