import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { jstDate } from '@iesora/shared'
import { db, access, get, post, base, upload } from './helpers.js'
import { sendDue } from '../src/inquiries.js'
import { day } from '../src/core.js'
const slot = (n: number) => {
  const date = jstDate(new Date(Date.now() + day * n))
  return { startAt: date + 'T10:00:00+09:00', endAt: date + 'T11:00:00+09:00' }
}
let t: string, a: string, b: string, other: string, id: string, tid: string
before(async () => {
  ;[t, a, b, other] = (await Promise.all(['third', 'agent1', 'agent2', 'outsider'].map(access))) as [
    string,
    string,
    string,
    string,
  ]
  id = (await get('/properties')).items[0].id
  tid = (await get('/me', t)).user.id
})
test('2 · inquiry retry, agency ledger, voluntary contact and privacy', async () => {
  const path = '/properties/' + id + '/inquiries'
  const ask = () => post(path, { message: '能线上看房吗？' }, t, 200, { 'Idempotency-Key': 'ask-1' })
  const [one, two] = await Promise.all([ask(), ask()])
  assert.deepEqual(one, two)
  await post(path, { message: '内容已改' }, t, 409, { 'Idempotency-Key': 'ask-1' })
  assert.equal((await post(path, {}, t)).inquiry.id, one.inquiry.id)
  const q = (await get('/partner/inquiries?propertyId=' + id, a)).items.find(
    (row: any) => row.student.id === tid,
  )
  assert.equal(q.id, one.inquiry.id)
  assert.equal(q.contact, null)
  assert.equal(q.student.email, undefined)
  assert.ok(q.propertySnapshot.title)
  await get('/partner/inquiries?propertyId=' + id, b, 403)
  await get('/partner/inquiries/' + q.id, b, 403)
  assert.equal((await get('/partner/inquiries/' + q.id, a)).bypassReported, undefined)
  const again = () => post(path, { message: '第二条消息' }, t, 200, { 'Idempotency-Key': 'ask-2' })
  await Promise.all([again(), again()])
  assert.equal(
    (await get('/threads/' + one.threadId + '/messages', a)).items.filter(
      (m: any) => m.body === '第二条消息',
    ).length,
    1,
  )
  await post('/partner/inquiries/' + q.id + '/status', { status: 'viewing' }, a, 409)
  await post('/partner/inquiries/' + q.id + '/status', { status: 'contacted' }, b, 403)
  await get('/partner/inquiries', t, 403)
  await get('/threads/' + one.threadId + '/messages', b, 403)
  await post(
    '/me/inquiries/' + q.id + '/outcome',
    { outcome: 'looking', bypassReported: false },
    other,
    404,
  )
})
test(
  'message socket delivery, afterId, image ACL, read receipts and notifications',
  { timeout: 12000 },
  async () => {
    const path = '/properties/' + id + '/inquiries'
    const { threadId } = await post(path, {}, t)
    const socket = new WebSocket(base.replace(/^http/, 'ws') + '/ws')
    try {
      await once(socket, 'open')
      socket.send(JSON.stringify({ accessToken: t }))
      assert.equal(JSON.parse(String((await once(socket, 'message'))[0])).type, 'ready')
      const inbox = once(socket, 'message')
      const route = '/threads/' + threadId
      const before = await get(route + '/messages', t)
      const sent = await post(route + '/messages', { type: 'text', body: '可以线上看房。' }, a)
      assert.equal(JSON.parse(String((await inbox)[0])).threadId, threadId)
      const latest = await get(route + '/messages?afterId=' + before.items.at(-1).id, t)
      assert.equal(latest.items.length, 1)
      assert.equal(latest.items[0].id, sent.id)
      const media = await upload(t, 'chat')
      await post(route + '/messages', { type: 'image', fileKey: media.fileKey }, t)
      await get('/files/' + media.fileKey + '/url', a)
      await get('/files/' + media.fileKey + '/url', b, 403)
      const messages = await get('/threads', t)
      assert.equal(messages.items[0].unreadCount, 1)
      const notification = (await get('/notifications', t)).items[0]
      await post('/notifications/read', { ids: [notification.id] }, b, 403)
      await post(route + '/read', {}, t)
      assert.equal((await get('/notifications/unread-count', t)).count, 0)
      await post('/notifications/read', { all: true }, a)
    } finally {
      socket.terminate()
    }
  },
)
test('9 · WeChat, LINE, change request, confirmation and illegal steps', async () => {
  const url = '/properties/' + id + '/viewings'
  const data = {
    mode: 'online',
    candidateSlots: [slot(1), slot(2)],
    contact: { method: 'wechat', value: 'tokyo_sora' },
  }
  for (const n of [0, 15]) await post(url, { ...data, candidateSlots: [slot(n)] }, t, 422)
  const first = await post(url, data, t, 200, { 'Idempotency-Key': 'booking' })
  const v = first.viewing
  assert.equal((await post(url, data, t, 200, { 'Idempotency-Key': 'booking' })).viewing.id, v.id)
  assert.equal((await get('/partner/viewings', a)).items[0].contactMethod, 'wechat')
  const partner = '/partner/viewings/' + v.id
  await post(partner + '/confirm', { slotIndex: 0 }, b, 403)
  await post(partner + '/confirm', { slotIndex: 2 }, a, 422)
  await post(partner + '/propose', { slots: [slot(3)] }, a)
  await post(partner + '/confirm', { slotIndex: 0 }, a, 409)
  await post('/me/viewings/' + v.id + '/accept', { slotIndex: 0 }, other, 403)
  await post('/me/viewings/' + v.id + '/accept', { slotIndex: 0 }, t)
  assert.equal((await get('/me/inquiries', t)).items[0].status, 'viewing')
  await post(partner + '/complete', {}, a)
  await post('/viewings/' + v.id + '/cancel', { reason: '取消' }, t, 409)
  const next = await post(url, { ...data, contact: { method: 'line', value: 'sample_line' } }, t)
  await post('/viewings/' + next.viewing.id + '/cancel', { reason: '另有安排' }, t)
})
test('3 · advance 7 days, keep looking, follow-up cap, mismatch and bypass alerts with no automatic penalty', async () => {
  const path = '/properties/' + id + '/inquiries'
  const q = (await post(path, {}, other)).inquiry
  const userId = q.studentId
  const count = () => db.notification.count({ where: { userId, type: 'followup' } })
  const rating = (await db.agent.findUniqueOrThrow({ where: { id: q.agentId } })).creditScore
  await sendDue(new Date(Date.now() + day * 6))
  assert.equal(await count(), 0)
  const outcome = '/me/inquiries/' + q.id + '/outcome'
  for (let i = 1; i <= 3; i++) {
    const tick = new Date(Date.now() + day * 7 * i + 1000)
    await Promise.all([sendDue(tick), sendDue(tick)])
    assert.equal(await count(), i)
    const reply = await post(outcome, { outcome: 'looking', bypassReported: false }, other)
    if (i < 3) {
      assert.equal(Date.parse(reply.inquiry.followupDueAt), +tick + 7 * day)
      await sendDue(new Date(+tick + 7 * day - 1))
      assert.equal(await count(), i)
    }
  }
  await sendDue(new Date(Date.now() + day * 28))
  assert.equal(await count(), 3)
  await post(outcome, { outcome: 'signed', bypassReported: true }, other)
  assert.equal(await db.alert.count({ where: { inquiryId: q.id } }), 2)
  assert.equal((await db.agent.findUniqueOrThrow({ where: { id: q.agentId } })).creditScore, rating)
})
