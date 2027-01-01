import { readFile } from 'node:fs/promises'
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { access, get, post, call, upload, db } from './helpers.js'
import { day } from '../src/core.js'
import { jstDate } from '@iesora/shared'
import { publishReviews } from '../src/leases.js'
let a: string, b: string, x: string, y: string
const data = {
  desiredMoveInDate: jstDate(new Date(Date.now() + day * 20)),
  occupants: 1,
  skipViewingReason: 'overseas',
}
before(async () => {
  ;[a, b, x, y] = (await Promise.all(['agent1', 'agent2', 'student-a', 'student-b'].map(access))) as [
    string,
    string,
    string,
    string,
  ]
})
test('4, 5 · simultaneous applications, stale lease, atomic signing, append-only files and review privacy', async () => {
  const p = (await get('/properties')).items[0]
  const url = '/properties/' + p.id + '/applications'
  await post(url, { ...data, skipViewingReason: undefined }, x, 422)
  const users = [x, y]
  const { base } = await import('./helpers.js')
  const requests = await Promise.all(
    users.map((t) =>
      fetch(base + url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + t,
          'Idempotency-Key': 'application-' + t.slice(-10),
        },
        body: JSON.stringify(data),
      }),
    ),
  )
  assert.deepEqual(requests.map((r) => r.status).sort(), [200, 200])
  const winner = requests.findIndex((r) => r.status === 200)
  const t = users[winner]!,
    other = users[1 - winner]!
  const { application: app } = (await requests[winner]!.json()) as any
  const repeat = await post(url, data, t, 200, { 'Idempotency-Key': 'application-' + t.slice(-10) })
  assert.equal(app.id, repeat.application.id)
  const approve = '/partner/applications/' + app.id + '/approve'
  await post(approve, {}, b, 403)
  await post(approve, {}, a, 409)
  await post('/partner/applications/' + app.id + '/review', {}, a)
  const { contract: c } = await post(approve, {}, a)
  const second = ((await requests[1 - winner]!.json()) as any).application
  assert.equal((await get('/me/applications/' + second.id, other)).status, 'rejected')
  const contract = '/contracts/' + c.id
  const confirm = '/partner' + contract + '/confirm'
  const sign = '/me' + contract + '/confirm'
  await get(contract, b, 403)
  await get(contract, other, 403)
  await post(confirm, { version: 1 }, a, 409)
  const doc = await upload(a, 'contract', Buffer.from('%PDF-1.4\nSAMPLE\n%%EOF'), 'application/pdf')
  await post(contract + '/files', { fileKey: doc.fileKey }, a)
  await get('/files/' + doc.fileKey + '/url', t)
  await get('/files/' + doc.fileKey + '/url', other, 403)
  await post(confirm, { version: 1 }, a)
  const draft = {
    costItems: [{ code: 'deposit', months: 1.5, refundable: true }],
    terms: [{ code: 'pets', value: false }],
    note: '修改条款',
    version: 1,
  }
  const updated = await call('PUT', '/partner' + contract, draft, a)
  assert.equal(updated.version, 2)
  assert.equal(updated.status, 'draft')
  assert.equal(updated.agentConfirmedAt, null)
  assert.equal(updated.tenantConfirmedAt, null)
  await post(sign, { version: 1 }, t, 409)
  await call('PUT', '/partner' + contract, draft, a, 409)
  await post(confirm, { version: 2 }, a)
  await post(sign, { version: 1 }, t, 409)
  assert.equal(await db.serviceFee.count({ where: { inquiryId: app.inquiryId } }), 0)
  await post(sign, { version: 2 }, t)
  await post(sign, { version: 2 }, t, 409)
  await call('PUT', '/partner' + contract, { ...draft, version: 2 }, a, 409)
  assert.equal((await db.property.findUniqueOrThrow({ where: { id: p.id } })).status, 'rented')
  assert.equal((await db.inquiry.findUniqueOrThrow({ where: { id: app.inquiryId } })).status, 'signed')
  assert.equal(
    (await db.contractApplication.findUniqueOrThrow({ where: { id: app.id } })).status,
    'completed',
  )
  assert.equal(await db.serviceFee.count({ where: { inquiryId: app.inquiryId, contractId: c.id } }), 1)
  const picture = await upload(t, 'evidence')
  await post(
    '/me' + contract + '/photos',
    { phase: 'move_in', items: [{ fileKey: picture.fileKey, caption: '门框' }] },
    t,
  )
  await post(
    '/me' + contract + '/photos',
    { phase: 'move_out', items: [{ fileKey: picture.fileKey }] },
    t,
    409,
  )
  await get('/files/' + picture.fileKey + '/url', a)
  assert.equal((await get(contract, a)).photos.length, 1)
  await post(contract + '/reviews', { stars: 5, body: '回复及时' }, t)
  assert.equal((await get(contract, a)).reviews.length, 0)
  assert.equal((await get('/agents/' + p.agent.id + '/reviews')).items.length, 0)
  await post(contract + '/reviews', { stars: 4, body: '沟通顺畅' }, a)
  assert.equal((await get(contract, t)).reviews.length, 2)
  assert.equal((await get('/agents/' + p.agent.id + '/reviews')).items.length, 1)
  assert.equal((await get('/agents/' + p.agent.id)).rating, 5)
  await post(contract + '/terminate', { reason: '租期已满' }, t)
})

test('application withdrawal, contract cancellation and 14-day unilateral review publication', async () => {
  const p = (await get('/partner/properties', b)).items[0]
  const create = () => post('/properties/' + p.id + '/applications', data, x)
  const a1 = (await create()).application
  await post('/me/applications/' + a1.id + '/withdraw', {}, x)
  const a2 = (await create()).application
  const approve = async (id: string) => {
    await post('/partner/applications/' + id + '/review', {}, b)
    return post('/partner/applications/' + id + '/approve', {}, b)
  }
  const old = (await approve(a2.id)).contract
  await post('/contracts/' + old.id + '/cancel', { reason: '变更计划' }, b)
  const next = (await approve((await create()).application.id)).contract
  const { fileKey } = await upload(b, 'contract')
  await post('/contracts/' + next.id + '/files', { fileKey }, b)
  await post('/partner/contracts/' + next.id + '/confirm', { version: 1 }, b)
  await post('/me/contracts/' + next.id + '/confirm', { version: 1 }, x)
  await post('/contracts/' + next.id + '/reviews', { stars: 4, body: '好' }, x)
  assert.equal(await publishReviews(new Date(Date.now() + 13 * day)), 0)
  assert.equal(await publishReviews(new Date(Date.now() + 14 * day + 100)), 1)
  assert.equal((await get('/agents/' + p.agent.id + '/reviews')).items.length, 1)
})
test('CSV validation, duplicate draft, extraction, ranking, agreement and source-aware translation cache', async () => {
  const p = (await get('/partner/properties', a)).items.find((p: any) => p.status === 'published')
  const station = p.stations[0].stationId
  const duplicate = await post('/properties/' + p.id + '/duplicate', {}, a)
  assert.equal(duplicate.draft.floor, null)
  assert.equal(duplicate.draft.rent, null)
  const header =
    'title,prefecture,city,addressPublic,addressFull,lat,lng,layout,sizeSqm,floor,totalFloors,rent,mgmtFee,tags,description,stationId,line,walkMin'
  const line =
    '秋叶公寓,東京都,新宿区,早稻田三丁目,示例3-2-1,35,139,1K,20,2,4,70000,4000,studentOk|freeInternet,书桌,' +
    station +
    ',东西线,6'
  const file = async (s: string) => ({
    fileKey: (await upload(a, 'property', Buffer.from(s), 'text/csv')).fileKey,
  })
  const csv = await file([header, line, line.replace('1K', '4K')].join('\n'))
  await post('/partner/properties/import', csv, b, 403)
  const result = await post('/partner/properties/import', csv, a)
  assert.deepEqual(
    result.rows.map((r: any) => r.ok),
    [true, false],
  )
  assert.equal(
    (await db.property.findUniqueOrThrow({ where: { id: result.rows[0].propertyId } })).status,
    'draft',
  )
  await post(
    '/partner/properties/import',
    await file([header, ...Array(201).fill(line)].join('\n')),
    a,
    422,
  )
  // The Japanese sheet needs no IDs. Excel's Shift_JIS files work too.
  const head = [
    '物件名,都道府県,市区町村,公開住所（町丁目まで）,詳細住所（非公開）,間取り,専有面積（㎡）,階,総階数',
    '賃料（円）,管理費（円）,物件説明,最寄駅,路線,駅徒歩（分）,外国籍可,留学生可,敷金（ヶ月）,クリーニング費（円）',
  ].join(',')
  const row = (open: string, stop = '早稲田駅') =>
    '見本ハイツ,東京都,新宿区,早稲田町,早稲田町3-4,１Ｋ,23.6,2,5,"76,000",4000,見本,' +
    stop +
    ',東西線,5,' +
    open +
    ',可,1,22000'
  const sheet = [head, row('可'), row('不可'), row('可', '存在しない')].join('\r\n')
  const checked = await post('/partner/properties/import', await file('\uFEFF' + sheet), a)
  assert.deepEqual(
    checked.rows.map((r: any) => r.ok),
    [true, false, false],
  )
  assert.match(checked.rows[0].warnings.join(), /駅の位置/)
  assert.match(checked.rows[1].errors.join(), /外国籍可/)
  assert.match(checked.rows[2].errors.join(), /最寄駅/)
  const made = await db.property.findUniqueOrThrow({ where: { id: checked.rows[0].propertyId } })
  assert.deepEqual([made.rent, made.layout, made.status], [76000, '1K', 'draft'])
  assert.deepEqual([...made.tags].sort(), ['foreignerOk', 'studentOk'])
  // The template handed to agents imports as it is.
  const sample = await upload(
    a,
    'property',
    await readFile(new URL('../../../docs/partner/iesora-listing-sample.csv', import.meta.url)),
    'text/csv',
  )
  const template = await post('/partner/properties/import', { fileKey: sample.fileKey }, a)
  assert.deepEqual([template.rows.length, template.rows[0].errors], [1, []])
  const { csvText } = await import('../src/listingSheet.js')
  assert.equal(csvText(Buffer.from([0x95, 0xa8, 0x8c, 0x8f, 0x96, 0xbc])), '物件名')
  // Homes that turn tenants from abroad away cannot be submitted.
  await post('/properties/' + result.rows[0].propertyId + '/submit', {}, a, 422)
  const plan = await upload(a, 'property')
  const extracted = await post(
    '/partner/properties/extract',
    { type: 'image', fileKeys: [plan.fileKey] },
    a,
  )
  assert.equal(extracted.source, 'ai')
  assert.ok(extracted.missingFields.length)
  const fileKey = (await upload(a, 'contract')).fileKey
  await post('/partner/agreements', { startsOn: jstDate(), fileKey }, a)
  assert.equal((await get('/partner/agreements', a)).items.length, 1)
  const translate = () =>
    post(
      '/translations',
      { targetType: 'property', targetId: p.id, field: 'description', targetLocale: 'zh' },
      x,
    )
  assert.equal((await translate()).cached, false)
  assert.equal((await translate()).cached, true)
  await call('PATCH', '/properties/' + p.id, { description: '内容有变化' }, a)
  assert.equal((await translate()).cached, false)
  assert.ok((await get('/agents')).items.every((v: any) => v.dealCount > 0))
})
