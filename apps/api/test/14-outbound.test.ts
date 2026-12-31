import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { access, base, call, db, get, post } from './helpers.js'
import { config } from '../src/config.js'
import { notify, transaction } from '../src/core.js'

const real = globalThis.fetch
type Sent = { url: string; token: string | null; body: Record<string, any> }
const sent: Sent[] = []
let status = 200
// Only the two delivery hosts are intercepted. Nothing leaves this machine.
mock.method(globalThis, 'fetch', async (url: string | URL, init?: RequestInit) => {
  const to = String(url)
  if (!/^https:\/\/api\.(line\.me|resend\.com)\//.test(to)) return real(url, init)
  sent.push({
    url: to,
    token: new Headers(init?.headers).get('authorization'),
    body: JSON.parse(String(init?.body)),
  })
  return new Response('{}', { status })
})
const put = (path: string, body: unknown, token: string, code?: number) =>
  call('PUT', path, body, token, code)
const settle = () => new Promise((r) => setTimeout(r, 150))
const hook = async (events: unknown[], secret = 'line-secret') => {
  const body = JSON.stringify({ destination: 'U0', events })
  const res = await real(base + '/webhooks/line', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-line-signature': createHmac('sha256', secret).update(body).digest('base64'),
    },
    body,
  })
  await res.text()
  return res.status
}
const say = (userId: string, text: string) => ({
  type: 'message',
  replyToken: 'r-' + userId,
  source: { type: 'user', userId },
  message: { type: 'text', text },
})
const alert = (userId: string) =>
  transaction((tx) =>
    notify(tx, userId, 'favorite.price', {
      title: '朝凪公寓',
      from: '80000',
      to: '75000',
      propertyId: 'p1',
    }),
  )

test('Email alerts · off without keys, then a readable message with a link goes to the account address only', async () => {
  const token = await access('student')
  const { user } = await get('/me', token)
  await put('/me/alert-channel', { channel: 'email' }, token, 422)
  Object.assign(config, {
    RESEND_API_KEY: 'mail-key',
    MAIL_FROM: 'Iesora <a@b.test>',
    WEB_URL: 'https://iesora.test/',
  })
  assert.equal((await put('/me/alert-channel', { channel: 'email' }, token)).channel, 'email')
  await alert(user.id)
  await settle()
  assert.equal(sent.length, 1)
  assert.equal(sent[0]!.token, 'Bearer mail-key')
  assert.deepEqual(sent[0]!.body.to, ['student@example.test'])
  assert.match(sent[0]!.body.text, /朝凪公寓.*¥80,000 → ¥75,000[^]*https:\/\/iesora\.test\/rent\/p1/)
  // Chat text never travels by email.
  await transaction((tx) => notify(tx, user.id, 'message.new', { body: '我的护照号' }))
  await settle()
  assert.doesNotMatch(JSON.stringify(sent[1]!.body), /护照/)
  // A broken mail service must not break the action that caused the alert.
  status = 500
  await alert(user.id)
  await settle()
  status = 200
})
test('LINE alerts · a signed code links one account, wrong or forged codes do nothing, leaving returns to the inbox', async () => {
  Object.assign(config, {
    LINE_CHANNEL_TOKEN: 'line-token',
    LINE_CHANNEL_SECRET: 'line-secret',
    LINE_ADD_URL: 'https://line.me/R/ti/p/@iesora',
  })
  const token = await access('lin'),
    { user } = await get('/me', token)
  await put('/me/alert-channel', { channel: 'line' }, token, 422)
  const { line } = await post('/me/line', {}, token)
  assert.match(line.code, /^[A-Z2-9]{8}$/)
  assert.equal((await get('/me/alert-channel', token)).line.code, null)
  assert.equal(await hook([say('U1', line.code)], 'forged'), 401)
  assert.equal((await get('/me/alert-channel', token)).line.linked, false)
  sent.length = 0
  assert.equal(await hook([say('U1', 'AAAA2222')]), 200)
  assert.match(sent[0]!.body.messages[0].text, /过期/)
  assert.equal(await hook([say('U1', ' ' + line.code.toLowerCase())]), 200)
  const now = await get('/me/alert-channel', token)
  assert.deepEqual([now.channel, now.line.linked], ['line', true])
  // The code works once.
  await hook([say('U2', line.code)])
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: user.id } })).lineUserId, 'U1')
  sent.length = 0
  await alert(user.id)
  await settle()
  assert.match(sent[0]!.url, /\/message\/push$/)
  assert.equal(sent[0]!.body.to, 'U1')
  assert.equal(await hook([{ type: 'unfollow', source: { type: 'user', userId: 'U1' } }]), 200)
  const left = await get('/me/alert-channel', token)
  assert.deepEqual([left.channel, left.line.linked], ['app', false])
  const late = await post('/me/line', {}, token)
  await db.user.update({ where: { id: user.id }, data: { lineCodeUntil: new Date(Date.now() - 1000) } })
  await hook([say('U1', late.line.code)])
  assert.equal((await get('/me/alert-channel', token)).line.linked, false)
})
