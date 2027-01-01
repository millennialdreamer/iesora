import { test } from 'node:test'
import assert from 'node:assert/strict'
import { jstDate, makeSlot } from '@iesora/shared'
import { access, db, get, post, upload, patch } from './helpers.js'
import { day, monthOf } from '../src/core.js'

test('2, 6, 8, 9 · inquiry → chat → viewing → signed contract → monthly statement → confirmation', async () => {
  const [student, agent, admin, other] = (await Promise.all(
    ['journey', 'agent1', 'admin', 'agent2'].map(access),
  )) as [string, string, string, string]
  const p = (await get('/properties')).items[0]
  const prop = '/properties/' + p.id
  const before = await get('/partner/overview', agent)
  const message = '我在国内，可以视频看房吗？'
  const { inquiry, threadId } = await post(prop + '/inquiries', { message }, student, 200, {
    'Idempotency-Key': 'journey',
  })
  const path = '/partner/inquiries/' + inquiry.id
  assert.equal((await get(path, agent)).thread.messages[0].body, message)
  assert.equal((await get(path, agent)).contact, null)
  await get(path, other, 403)
  await post(path + '/status', { status: 'contacted' }, other, 403)
  await get(prop, other, 403)
  await patch(prop, { rent: 80000 }, other, 403)
  await post('/threads/' + threadId + '/messages', { type: 'text', body: '可以，选一个时间吧。' }, agent)
  assert.equal((await get(path, agent)).status, 'contacted')
  const slot = makeSlot(jstDate(new Date(Date.now() + 3 * day)) + 'T11:00')
  const { viewing } = await post(
    prop + '/viewings',
    { mode: 'online', contact: { method: 'email', value: 'tenant@example.test' }, candidateSlots: [slot] },
    student,
  )
  assert.equal(viewing.inquiryId, inquiry.id)
  await post(
    '/partner/viewings/' + viewing.id + '/confirm',
    { slotIndex: 0, meetingPlace: '视频连线' },
    agent,
  )
  assert.equal((await get('/me/viewings', student)).items[0].confirmedSlot.startAt, slot.startAt)
  assert.equal((await get(path, agent)).status, 'viewing')
  const { application } = await post(
    prop + '/applications',
    { desiredMoveInDate: jstDate(new Date(Date.now() + 30 * day)), occupants: 1, viewingId: viewing.id },
    student,
  )
  assert.equal(application.inquiryId, inquiry.id)
  await post('/partner/applications/' + application.id + '/review', {}, agent)
  const { contract } = await post('/partner/applications/' + application.id + '/approve', {}, agent)
  const file = await upload(agent, 'contract')
  const lease = '/contracts/' + contract.id
  await post(lease + '/files', { fileKey: file.fileKey }, agent)
  const version = { version: contract.version }
  await post('/partner' + lease + '/confirm', version, agent)
  assert.equal(await db.serviceFee.count({ where: { inquiryId: inquiry.id } }), 0)
  await post('/me' + lease + '/confirm', version, student)
  const signed = await get(path, agent)
  assert.equal(signed.status, 'signed')
  const month = monthOf(new Date(signed.signedAt))
  const generate = () => post('/admin/statements/generate', { month }, admin)
  await Promise.all([generate(), generate()])
  const statements = await get('/partner/statements?month=' + month, agent)
  assert.equal(statements.items.length, 1)
  const statement = statements.items[0]
  assert.equal(statement.amount, 0)
  const bill = '/partner/statements/' + statement.id
  const { lines } = await get(bill, agent)
  const matching = lines.filter((l: { inquiryId: string }) => l.inquiryId === inquiry.id)
  assert.equal(matching.filter((l: { kind: string }) => l.kind === 'deal').length, 1)
  assert.equal(await db.serviceFee.count({ where: { inquiryId: inquiry.id } }), 1)
  assert.equal((await get('/partner/overview', agent)).signed, before.signed + 1)
  await get(bill, other, 403)
  await post(bill + '/confirm', {}, other, 403)
  await post('/admin/statements/' + statement.id + '/send', {}, admin)
  assert.equal((await post(bill + '/confirm', {}, agent)).status, 'confirmed')
  await generate()
  assert.equal((await get(bill, agent)).statement.status, 'confirmed')
  await post('/admin/statements/' + statement.id + '/mark-invoiced', {}, admin, 409)
})
test('OpenAPI exposes the versioned implementation, input constraints and authorization only', async () => {
  const spec = await get('/openapi.json')
  assert.equal(spec.openapi, '3.0.3')
  assert.equal(spec.servers[0].url, '/api/v1')
  const paths = spec.paths
  for (const kind of ['inquiries', 'viewings', 'applications']) {
    const operation = paths['/properties/{id}/' + kind].post
    assert.ok(operation.parameters.some((p: { name: string }) => p.name === 'Idempotency-Key'))
  }
  assert.equal(paths['/admin/audit-logs'].get['x-role'], 'admin')
  assert.ok(
    paths['/properties'].get.parameters.some(
      (p: { name: string; schema: { maximum: number } }) => p.name === 'limit' && p.schema.maximum === 50,
    ),
  )
  assert.deepEqual(paths['/auth/refresh'].post.security, [{ refreshCookie: [] }])
  assert.doesNotMatch(JSON.stringify(spec), /totpSecret|@example\.test|googleSub|previewCode|refreshHash/)
})
