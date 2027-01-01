import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import { jstDate, makeSlot } from '@iesora/shared'
import { access, db, get, post, upload } from './helpers.js'
import { day, monthOf } from '../src/core.js'
import { sendDue } from '../src/inquiries.js'

let student: string, agent: string, admin: string, other: string, stranger: string
let properties: Array<{ id: string; agentId: string; rent: number }>
before(async () => {
  ;[student, agent, admin, other, stranger] = (await Promise.all(
    ['manual', 'agent1', 'admin', 'agent2', 'stranger'].map(access),
  )) as [string, string, string, string, string]
  const published = (await get('/properties')).items
  properties = published.filter((p: { agentId: string }) => p.agentId === published[0].agentId)
})
const yes = { outcome: 'signed', bypassReported: false }
const feeCount = (inquiryId: string) => db.serviceFee.count({ where: { inquiryId } })
const declaration = (p: { rent: number }) => ({ signedAt: new Date().toISOString(), monthlyRent: p.rent })
async function prepareLease(propertyId: string, inquiryId: string, viewingId?: string) {
  const { application } = await post(
    '/properties/' + propertyId + '/applications',
    {
      desiredMoveInDate: jstDate(new Date(Date.now() + 30 * day)),
      occupants: 1,
      ...(viewingId ? { viewingId } : { skipViewingReason: 'overseas' }),
    },
    student,
  )
  assert.equal(application.inquiryId, inquiryId)
  await post('/partner/applications/' + application.id + '/review', {}, agent)
  const { contract } = await post('/partner/applications/' + application.id + '/approve', {}, agent)
  const { fileKey } = await upload(agent, 'contract')
  const path = '/contracts/' + contract.id
  await post(path + '/files', { fileKey }, agent)
  const version = { version: contract.version }
  await post('/partner' + path + '/confirm', version, agent)
  return { id: contract.id, complete: () => post('/me' + path + '/confirm', version, student) }
}

test('2, 6, 8, 9 · WeChat viewing → agency declaration → tenant confirmation → single deal and statement → later contract', async () => {
  const p = properties[0]!
  const prop = '/properties/' + p.id
  const { inquiry: q } = await post(prop + '/inquiries', { message: '希望在线上看房' }, student)
  const path = '/partner/inquiries/' + q.id
  const mark = path + '/mark-signed'
  const outcome = '/me/inquiries/' + q.id + '/outcome'
  const list = await get('/partner/inquiries?propertyId=' + p.id, agent)
  assert.ok(list.items.some((row: { id: string }) => row.id === q.id))
  const slot = makeSlot(jstDate(new Date(Date.now() + 3 * day)) + 'T11:00')
  const { viewing } = await post(
    prop + '/viewings',
    {
      mode: 'online',
      contact: { method: 'wechat', value: 'tenant_overseas' },
      candidateSlots: [slot],
    },
    student,
  )
  await post('/partner/viewings/' + viewing.id + '/confirm', { slotIndex: 0 }, agent)
  assert.equal((await get(path, agent)).status, 'viewing')
  const before = await get('/partner/overview', agent)
  const terms = declaration(p)
  const month = monthOf()
  const generate = async () => {
    const data = await post('/admin/statements/generate', { month }, admin)
    return data.items.find((item: { agentId: string }) => item.agentId === p.agentId)
  }
  const baseline = await generate()
  await post(mark, terms, other, 403)
  await post(mark, terms, student, 403)
  await post(mark, { ...terms, monthlyRent: 999 }, agent, 422)
  await post(path + '/status', { status: 'signed' }, agent, 422)
  const [first, second] = await Promise.all([post(mark, terms, agent), post(mark, terms, agent)])
  assert.deepEqual(first.inquiry, second.inquiry)
  assert.equal(first.inquiry.status, 'viewing')
  assert.equal(first.inquiry.awaitingTenant, true)
  assert.equal(first.inquiry.signedAt, null)
  assert.equal(first.inquiry.signedRent, null)
  assert.equal(first.inquiry.markedRent, p.rent)
  assert.equal(first.inquiry.markedSignedAt, terms.signedAt)
  assert.equal(first.inquiry.bypassReported, undefined)
  assert.equal(
    await db.notification.count({ where: { userId: q.studentId, type: 'inquiry.awaitingTenant' } }),
    1,
  )
  assert.equal(await db.auditLog.count({ where: { targetId: q.id, action: 'inquiry.mark-signed' } }), 1)
  await post(mark, { ...terms, monthlyRent: terms.monthlyRent + 100 }, agent, 409)
  await post(outcome, yes, stranger, 404)
  await post(outcome, yes, agent, 403)
  const waiting = await get('/partner/overview', agent)
  assert.equal(waiting.signed, before.signed)
  assert.equal(waiting.creditScore, before.creditScore)
  assert.equal((await generate()).dealCount, baseline.dealCount)
  assert.equal(await feeCount(q.id), 0)

  const [done, retry] = await Promise.all([post(outcome, yes, student), post(outcome, yes, student)])
  assert.deepEqual(done.inquiry, retry.inquiry)
  assert.equal(done.inquiry.status, 'signed')
  assert.equal(done.inquiry.awaitingTenant, false)
  assert.equal(done.inquiry.signedRent, p.rent)
  assert.equal(done.inquiry.userOutcomeAt, done.inquiry.signedAt)
  await post(outcome, { ...yes, outcome: 'none' }, student, 409)
  await post(mark, terms, agent, 409)
  assert.equal(await feeCount(q.id), 1)
  const fee = await db.serviceFee.findUniqueOrThrow({ where: { inquiryId: q.id } })
  assert.equal(fee.amount, 0)
  assert.equal(fee.rateBp, 0)
  assert.equal(fee.month, month)
  assert.equal(fee.contractId, null)
  const after = await get('/partner/overview', agent)
  assert.equal(after.signed, before.signed + 1)
  assert.equal(after.creditScore, before.creditScore + 2)
  assert.equal(await db.auditLog.count({ where: { targetId: q.id, action: 'inquiry.signed' } }), 1)
  const bills = await Promise.all([generate(), generate()])
  for (const bill of bills) {
    assert.equal(bill.id, baseline.id)
    assert.equal(bill.dealCount, baseline.dealCount + 1)
    assert.equal(bill.amount, 0)
  }
  const bill = '/partner/statements/' + baseline.id
  const { lines } = await get(bill, agent)
  assert.equal(
    lines.filter((l: { inquiryId: string; kind: string }) => l.inquiryId === q.id && l.kind === 'deal')
      .length,
    1,
  )
  await post('/admin/statements/' + baseline.id + '/send', {}, admin)
  assert.equal((await post(bill + '/confirm', {}, agent)).status, 'confirmed')
  const lease = await prepareLease(p.id, q.id, viewing.id)
  assert.equal((await lease.complete()).status, 'signed')
  assert.equal(await feeCount(q.id), 1)
  const attached = await db.serviceFee.findUniqueOrThrow({ where: { id: fee.id } })
  assert.equal(attached.contractId, lease.id)
  assert.equal(attached.month, fee.month)
  const linked = await get(path, agent)
  assert.equal(linked.signedAt, done.inquiry.signedAt)
  assert.equal(linked.userOutcomeAt, done.inquiry.userOutcomeAt)
  assert.equal((await get('/partner/overview', agent)).creditScore, after.creditScore)
  assert.equal((await generate()).dealCount, baseline.dealCount + 1)
})

test('3 · an unmatched follow-up is only an alert. An agent cannot capitalize on a previous answer', async () => {
  const p = properties[1]!
  const { inquiry: q } = await post('/properties/' + p.id + '/inquiries', {}, student)
  const mark = '/partner/inquiries/' + q.id + '/mark-signed'
  const answer = '/me/inquiries/' + q.id + '/outcome'
  const terms = declaration(p)
  await sendDue(new Date(Date.now() + 7 * day + 1000))
  assert.ok(
    (await get('/notifications', student)).items.some(
      (n: { type: string; params: { inquiryId: string } }) =>
        n.type === 'followup' && n.params.inquiryId === q.id,
    ),
  )
  await post(answer, yes, student)
  assert.equal(await db.alert.count({ where: { inquiryId: q.id, type: 'outcome_mismatch' } }), 1)
  assert.equal(await feeCount(q.id), 0)
  const marked = await post(mark, terms, agent)
  assert.equal(marked.inquiry.awaitingTenant, true)
  assert.equal(await feeCount(q.id), 0)
  const declined = await post(answer, { outcome: 'none', bypassReported: false }, student)
  assert.equal(declined.inquiry.awaitingTenant, false)
  assert.equal(declined.inquiry.markedRent, null)
  assert.equal(await feeCount(q.id), 0)
  await post(mark, { ...terms, monthlyRent: p.rent + 500 }, agent)
  const signed = await post(answer, { ...yes, bypassReported: true, note: '请核实沟通记录' }, student)
  assert.equal(signed.inquiry.signedRent, p.rent + 500)
  assert.equal(await feeCount(q.id), 1)
  assert.equal(await db.alert.count({ where: { inquiryId: q.id, type: 'bypass_reported' } }), 1)
  const partner = await get('/partner/inquiries/' + q.id, agent)
  assert.equal(partner.bypassReported, undefined)
  assert.equal(partner.outcomeNote, undefined)
})

test('pending declaration is cleared on loss. A follow-up racing final contract confirmation counts one deal', async () => {
  const p = properties[2]!
  const { inquiry: q } = await post('/properties/' + p.id + '/inquiries', {}, student)
  const path = '/partner/inquiries/' + q.id
  const answer = '/me/inquiries/' + q.id + '/outcome'
  const terms = declaration(p)
  await post(path + '/mark-signed', terms, agent)
  await post(path + '/status', { status: 'lost' }, agent)
  await post(path + '/mark-signed', terms, agent, 409)
  const reopened = await post(path + '/status', { status: 'contacted' }, agent)
  assert.equal(reopened.inquiry.awaitingTenant, false)
  assert.equal(reopened.inquiry.markedRent, null)
  const lease = await prepareLease(p.id, q.id)
  await post(path + '/mark-signed', terms, agent)
  await sendDue(new Date(Date.now() + 7 * day + 1000))
  assert.ok((await get(path, agent)).followupSentAt)
  const stats = await get('/partner/overview', agent)
  await Promise.all([post(answer, yes, student), lease.complete()])
  const final = await get(path, agent)
  assert.equal(final.status, 'signed')
  assert.equal(final.awaitingTenant, false)
  assert.equal(await feeCount(q.id), 1)
  assert.equal((await db.serviceFee.findUniqueOrThrow({ where: { inquiryId: q.id } })).contractId, lease.id)
  assert.equal((await get('/partner/overview', agent)).signed, stats.signed + 1)
  assert.equal(await db.auditLog.count({ where: { targetId: q.id, action: 'inquiry.signed' } }), 1)
  assert.equal(await db.alert.count({ where: { inquiryId: q.id, type: 'outcome_mismatch' } }), 0)
})

test('stale feedback cannot confirm an offer that was created or repriced after the tenant opened the page', async () => {
  const p = properties[3]!
  const { inquiry: q } = await post('/properties/' + p.id + '/inquiries', {}, student)
  const mark = '/partner/inquiries/' + q.id + '/mark-signed'
  const answer = '/me/inquiries/' + q.id + '/outcome'
  const respond = (version: string, status = 200) =>
    post(answer, yes, student, status, { 'X-Inquiry-Version': version })
  const initial = declaration(p)
  const original = (await post(mark, initial, agent)).inquiry
  await respond(q.updatedAt, 409)
  await post(answer, { ...yes, outcome: 'looking' }, student)
  const changed = (await post(mark, { ...initial, monthlyRent: p.rent + 5000 }, agent)).inquiry
  const conflict = await respond(original.updatedAt, 409)
  assert.equal(conflict.error.code, 'inquiryUpdated')
  assert.equal(await feeCount(q.id), 0)
  const { inquiry } = await respond(changed.updatedAt)
  assert.equal(inquiry.signedRent, changed.markedRent)
  await respond(changed.updatedAt)
  assert.equal(await feeCount(q.id), 1)
})
