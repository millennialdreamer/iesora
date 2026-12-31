import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { get, patch, post, access, upload, db, base } from './helpers.js'
import { day, monthOf, period } from '../src/core.js'
import { previousMonth } from '../src/ledger.js'
import { retireExpired } from '../src/jobs.js'

let t: string, a: string, b: string, admin: string, applicant: string, id: string, agentId: string
before(async () => {
  ;[t, a, b, admin, applicant] = (await Promise.all(
    ['fourth', 'agent1', 'agent2', 'admin', 'applicant'].map(access),
  )) as [string, string, string, string, string]
  const p = (await get('/properties')).items[0]
  id = p.id
  agentId = p.agentId
})
test('public flags, administration isolation, locale ETag, audited settings', async () => {
  assert.deepEqual(await get('/system/features'), {
    community: false,
    stays: false,
    payment: false,
    cashback: false,
  })
  for (const p of [
    '/stays',
    '/stays/any',
    '/me/stay-orders',
    '/community',
    '/wallet',
    '/pay/result',
    '/host/overview',
  ])
    await get(p, undefined, 404)
  await get('/admin/overview', undefined, 401)
  await get('/admin/overview', t, 403)
  await get('/admin/settings', a, 403)
  await patch('/admin/settings', { serviceFeeRateBp: 10001 }, admin, 422)
  await patch('/admin/settings', { followupDays: 3 }, admin)
  assert.equal((await get('/admin/settings', admin)).followupDays, 3)
  assert.ok((await get('/admin/audit-logs?action=settings.followupDays', admin)).items.length)
  const r = await fetch(base + '/i18n/ja')
  assert.equal(((await r.json()) as any).school, '学校')
  assert.equal(
    (await fetch(base + '/i18n/ja', { headers: { 'If-None-Match': r.headers.get('ETag')! } })).status,
    304,
  )
  assert.equal((await get('/i18n/fr')).school, 'School')
})
test('conditional agent access, rejection, resubmission, approval, audit and revocation', async () => {
  const license = await upload(applicant, 'license')
  const data = {
    company: '空山事务所',
    licenseNo: 'LOCAL-EXAMPLE-A',
    representative: '田中',
    phone: '+81 00 0000 1234',
    licenseFileKey: license.fileKey,
    consent: true,
  }
  const { id: agent } = await post('/agents/apply', data, applicant)
  await get('/partner/overview', applicant, 403)
  const path = '/admin/agents/' + agent
  await post(path + '/reject', { reason: '补齐资料' }, admin)
  assert.equal((await get('/me/agent', applicant)).rejectReason, '补齐资料')
  await post('/agents/apply', data, applicant)
  await post(path + '/approve', { reason: '已核对' }, admin)
  await get('/partner/overview', applicant)
  const station = (await get('/stations')).items[0]
  const { id: p } = await post(
    '/properties',
    {
      title: '审核样例',
      prefecture: '東京都',
      city: '新宿区',
      addressPublic: '新宿区三丁目',
      addressFull: '示例完整地址',
      lat: 35.5,
      lng: 139.5,
      layout: '1K',
      sizeSqm: 23.4,
      floor: 2,
      totalFloors: 4,
      rent: 67000,
      mgmtFee: 3000,
      tags: ['studentOk', 'foreignerOk'],
      description: '测试',
      stations: [{ stationId: station.id, walkMin: 5, line: station.lines[0] }],
    },
    applicant,
  )
  await post('/properties/' + p + '/submit', {}, applicant)
  const review = '/admin/properties/' + p
  await post(review + '/reject', { reason: '标题不清楚' }, admin)
  await post('/properties/' + p + '/submit', {}, applicant)
  await post(review + '/approve', { reason: '信息完整' }, admin)
  await get('/properties/' + p)
  await post(path + '/revoke', { reason: '资质过期' }, admin)
  await get('/properties/' + p, undefined, 404)
  await get('/partner/overview', applicant, 403)
  assert.equal((await db.property.findUniqueOrThrow({ where: { id: p } })).status, 'hidden')
})
test('claim exclusion, report investigation, credit breakdown and alerts', async () => {
  const q = (await post('/properties/' + id + '/inquiries', { message: '可以看房吗' }, t)).inquiry
  assert.equal(Date.parse(q.followupDueAt) - Date.parse(q.createdAt), 3 * day)
  const path = '/partner/inquiries/' + q.id + '/claims'
  await post(path, { reason: '假' }, a, 422)
  await post(path, { reason: '测试申诉' }, b, 403)
  const claim = await post(path, { reason: '内容无效' }, a)
  await post('/admin/claims/' + claim.id + '/approve', { note: '已核实' }, admin)
  const score = (await get('/partner/overview', a)).creditScore
  const { id: r } = await post(
    '/reports',
    { targetType: 'inquiry', targetId: q.id, reason: 'bypass', note: '请核实', evidenceKeys: [] },
    t,
  )
  const report = '/admin/reports/' + r
  const detail = { result: '已核实', note: '管理员记录' }
  await post(report + '/resolve', detail, admin, 409)
  await post(report + '/investigate', detail, admin)
  assert.equal((await get('/partner/overview', a)).creditScore, score)
  await post(report + '/resolve', detail, admin)
  assert.equal((await get('/partner/overview', a)).creditScore, score - 30)
  assert.equal((await get('/me/reports', t)).items[0].adminNote, undefined)
  const alert = (await get('/admin/alerts', admin)).items[0]
  assert.equal(alert.type, 'bypass_reported')
  await post('/admin/alerts/' + alert.id + '/resolve', detail, admin)
  await post('/admin/alerts/' + alert.id + '/resolve', detail, admin, 409)
})
test('6 / 8 · ownership, monthly idempotence, dispute and zero-fee stop', async () => {
  const month = monthOf()
  const generate = () => post('/admin/statements/generate', { month }, admin)
  await Promise.all([generate(), generate()])
  const result = await get('/partner/statements?month=' + month, a)
  assert.equal(result.items.length, 1)
  const row = result.items[0]
  const count = await db.inquiry.count({ where: { agentId, createdAt: period(month), claimStatus: null } })
  assert.equal(row.inquiryCount, count)
  assert.equal(row.amount, 0)
  const path = '/partner/statements/' + row.id
  await get(path, b, 403)
  await post(path + '/confirm', {}, b, 403)
  const detail = await get(path, a)
  assert.equal(detail.lines.filter((l: any) => l.kind === 'inquiry').length, count)
  const adminPath = '/admin/statements/' + row.id
  await post(adminPath + '/send', {}, admin)
  await post(path + '/dispute', { note: '' }, a, 422)
  await post(path + '/dispute', { note: '需要核对咨询数量' }, a)
  await post(adminPath + '/regenerate', {}, admin)
  await post(adminPath + '/send', {}, admin)
  await post(path + '/confirm', {}, a)
  await post(adminPath + '/mark-invoiced', {}, admin, 409)
  await generate()
  assert.equal((await get(path, a)).statement.status, 'confirmed')
  assert.equal(await db.agentStatement.count({ where: { agentId, month } }), 1)
})

test('fee snapshots round integer yen at signing and reversals preserve the original fee', async () => {
  await patch('/admin/settings', { billing: { enabled: true }, serviceFeeRateBp: 3000 }, admin)
  const prop = (await get('/partner/properties', b)).items[0]
  const q = (await post('/properties/' + prop.id + '/inquiries', {}, t)).inquiry
  const declare = '/partner/inquiries/' + q.id + '/mark-signed'
  const body = { signedAt: new Date(+period(monthOf()).gte - 1000).toISOString(), monthlyRent: 70005 }
  const marked = await post(declare, body, b)
  assert.equal(marked.inquiry.awaitingTenant, true)
  assert.equal(marked.inquiry.signedAt, null)
  assert.equal(await db.serviceFee.count({ where: { inquiryId: q.id } }), 0)
  const sign = () =>
    post('/me/inquiries/' + q.id + '/outcome', { outcome: 'signed', bypassReported: false }, t)
  const [first, retry] = await Promise.all([sign(), sign()])
  assert.equal(first.inquiry.status, 'signed')
  assert.equal(retry.inquiry.signedAt, first.inquiry.signedAt)
  assert.equal(retry.inquiry.userOutcomeAt, first.inquiry.signedAt)
  assert.equal(retry.inquiry.awaitingTenant, false)
  assert.equal(monthOf(new Date(first.inquiry.signedAt)), monthOf())
  assert.equal(await db.serviceFee.count({ where: { inquiryId: q.id } }), 1)
  const fee = await db.serviceFee.findUniqueOrThrow({ where: { inquiryId: q.id } })
  assert.equal(fee.rateBp, 3000)
  assert.equal(fee.amount, 21002)
  const generate = () => post('/admin/statements/generate', { month: monthOf() }, admin)
  await generate()
  const current = (await get('/partner/statements?month=' + monthOf(), b)).items[0]
  assert.equal(current.amount, 21002)
  await patch('/admin/settings', { billing: { enabled: false } }, admin)
  assert.equal((await get('/partner/statements/' + current.id, b)).statement.amount, 0)
  assert.equal(
    (await get('/partner/statements/' + current.id, b)).lines.find(
      (line: any) => line.inquiryId === q.id && line.kind === 'deal',
    ).amount,
    0,
  )
  await patch('/admin/settings', { billing: { enabled: true } }, admin)
  const revoked = await post('/admin/inquiries/' + q.id + '/revoke-signed', { reason: '核实未成交' }, admin)
  assert.equal(revoked.status, 'closed')
  assert.equal(revoked.awaitingTenant, false)
  await post('/admin/inquiries/' + q.id + '/revoke-signed', { reason: '重复撤销' }, admin, 409)
  await post(declare, body, b, 409)
  await post('/me/inquiries/' + q.id + '/outcome', { outcome: 'signed', bypassReported: false }, t, 409)
  await generate()
  await generate()
  const { statement, lines } = await get('/partner/statements/' + current.id, b)
  assert.equal(statement.amount, 0)
  assert.deepEqual(
    lines
      .filter((l: any) => l.inquiryId === q.id && l.kind !== 'inquiry')
      .map((l: any) => l.amount)
      .sort((a: number, b: number) => a - b),
    [-21002, 21002],
  )
  assert.equal((await db.serviceFee.findUniqueOrThrow({ where: { id: fee.id } })).amount, 21002)
  const prefix = '/admin/statements/' + current.id
  await post(prefix + '/send', {}, admin)
  await post('/partner/statements/' + current.id + '/confirm', {}, b)
  for (const action of ['mark-invoiced', 'mark-overdue', 'mark-paid'])
    await post(prefix + '/' + action, {}, admin)
})
test('closed period reversal carries into the first open Tokyo month and never rewrites a paid bill', async () => {
  await patch('/admin/settings', { billing: { enabled: true }, serviceFeeRateBp: 3000 }, admin)
  const agency = await access('agent3')
  const prop = (await get('/partner/properties', agency)).items[0]
  const q = (await post('/properties/' + prop.id + '/inquiries', {}, t)).inquiry
  const signedAt = new Date()
  const month = monthOf(signedAt)
  await post(
    '/partner/inquiries/' + q.id + '/mark-signed',
    { signedAt: signedAt.toISOString(), monthlyRent: 81000 },
    agency,
  )
  await post('/me/inquiries/' + q.id + '/outcome', { outcome: 'signed', bypassReported: false }, t)
  const generate = (month: string) => post('/admin/statements/generate', { month }, admin)
  await generate(month)
  const bill = (await get('/partner/statements?month=' + month, agency)).items[0]
  assert.equal(bill.amount, 24300)
  const adminPath = '/admin/statements/' + bill.id
  const path = '/partner/statements/' + bill.id
  await post(adminPath + '/send', {}, admin)
  await post(path + '/confirm', {}, agency)
  await post(adminPath + '/mark-invoiced', {}, admin)
  await post(adminPath + '/mark-paid', {}, admin)
  await patch('/admin/settings', { billing: { enabled: false } }, admin)
  assert.equal((await generate(month)).items.find((v: any) => v.id === bill.id).amount, 0)
  assert.equal((await get(path, agency)).statement.amount, 0)
  await patch('/admin/settings', { billing: { enabled: true } }, admin)
  await post('/admin/inquiries/' + q.id + '/revoke-signed', { reason: '原账单已结清' }, admin)
  const next = monthOf(period(month).lt)
  await generate(month)
  await Promise.all([generate(next), generate(next)])
  const original = (await get(path, agency)).statement
  assert.equal(original.amount, 24300)
  assert.equal(original.status, 'paid')
  const adjustment = (await get('/partner/statements?month=' + next, agency)).items[0]
  assert.equal(adjustment.amount, -24300)
  const lines = (await get('/partner/statements/' + adjustment.id, agency)).lines
  assert.equal(lines.filter((l: any) => l.inquiryId === q.id && l.kind === 'reversal').length, 1)
  assert.equal(await db.serviceFee.count({ where: { inquiryId: q.id } }), 1)
})

test('Tokyo boundary, scheduled last-month generation once and 14-day availability', async () => {
  assert.equal(monthOf(new Date('2027-01-31T15:00Z')), '2027-02')
  assert.equal(period('2027-02').lt.toISOString(), '2027-02-28T15:00:00.000Z')
  const next = period(monthOf()).lt
  assert.ok(await previousMonth(next))
  assert.equal(await previousMonth(next), 0)
  // Demo listings were confirmed on different days. Start the 14-day clock together.
  await db.property.updateMany({ data: { availabilityConfirmedAt: new Date() } })
  assert.equal(await retireExpired(new Date(Date.now() + 13 * day)), 0)
  await post('/properties/' + id + '/confirm-available', {}, a)
  assert.equal(await retireExpired(new Date(Date.now() + 14 * day + 1000)), 20)
  assert.equal(await retireExpired(new Date(Date.now() + 15 * day)), 0)
})
