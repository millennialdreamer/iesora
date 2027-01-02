import sharp from 'sharp'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { access, call, db, get, post, upload } from './helpers.js'
import { refreshReplies } from '../src/trust.js'
import { day } from '../src/core.js'
import { mergeSame, suspicionText } from '@iesora/shared'

const agent = await access('agent1'),
  admin = await access('admin'),
  one = await access('student'),
  two = await access('lin'),
  outsider = await access('he')
const put = (path: string, body: unknown, token: string, status?: number) =>
  call('PUT', path, body, token, status)

test('Costs use JPY only, and no exchange-rate endpoint remains', async () => {
  await get('/rates/cny', undefined, 404)
})

test('Reply speed · the median is shown only after five questions, and silence counts against it', async () => {
  const p = await db.property.findFirstOrThrow({
    where: { status: 'published', agent: { user: { email: 'agent2@example.test' } } },
    include: { agent: true },
  })
  const students = await db.user.findMany({ where: { role: 'student' } })
  await db.inquiry.deleteMany({
    where: {
      agentId: p.agentId,
      viewings: { none: {} },
      applications: { none: {} },
      fee: null,
      lines: { none: {} },
      alerts: { none: {} },
      claim: null,
    },
  })
  const kept = await db.inquiry.count({ where: { agentId: p.agentId } })
  const add = async (i: number, wait?: number) => {
    const at = new Date(Date.now() - 3 * day - i * 60000)
    const thread = await db.thread.create({ data: {} })
    await db.inquiry.create({
      data: {
        no: 'Q-SPEED' + i,
        propertyId: p.id,
        studentId: students[i % students.length]!.id,
        agentId: p.agentId,
        threadId: thread.id,
        status: 'closed',
        createdAt: at,
        followupDueAt: at,
        propertySnapshot: {},
      },
    })
    if (wait)
      await db.message.create({
        data: {
          threadId: thread.id,
          senderId: p.agent.userId,
          type: 'text',
          body: '好',
          createdAt: new Date(+at + wait * 60000),
        },
      })
  }
  const speed = async () => (await db.agent.findUniqueOrThrow({ where: { id: p.agentId } })).replyMinutes
  for (let i = 0; i < 4 - kept; i++) await add(i, 30)
  await refreshReplies()
  assert.equal(await speed(), null)
  for (let i = 4; i < 13; i++) await add(i, 90)
  await refreshReplies()
  assert.equal(await speed(), 90)
  assert.equal((await get('/properties/' + p.id)).property.agent.replyMinutes, 90)
  for (let i = 13; i < 40; i++) await add(i)
  await refreshReplies()
  assert.ok((await speed())! >= 2 * 24 * 60)
})

test('Suspicious listings · too cheap or a copied photo is held for a person, with the reason', async () => {
  const rows = await db.property.findMany({
    where: { status: 'published', agent: { user: { email: 'agent1@example.test' } } },
  })
  const [p, base] = rows as [(typeof rows)[0], (typeof rows)[0]]
  const other = await db.property.findFirstOrThrow({
    where: { status: 'published', agentId: { not: p.agentId } },
  })
  // Five ordinary homes next door make a fair comparison.
  const ids = (
    await db.property.findMany({ where: { status: 'published', id: { notIn: [p.id, base.id] } }, take: 6 })
  ).map((x) => x.id)
  await db.property.updateMany({
    where: { id: { in: ids } },
    data: { layout: p.layout, lat: p.lat, lng: p.lng, sizeSqm: p.sizeSqm, rent: 80000, mgmtFee: 0 },
  })
  await db.property.update({ where: { id: p.id }, data: { rent: 30000, mgmtFee: 0, status: 'hidden' } })
  await post('/properties/' + p.id + '/republish', {}, agent)
  assert.equal((await db.property.findUniqueOrThrow({ where: { id: p.id } })).status, 'in_review')
  const row = (await get('/admin/properties?status=in_review&limit=50', admin)).items.find(
    (x: { id: string }) => x.id === p.id,
  )
  assert.match(row.suspicion, /^price:3\d$/)
  assert.match(suspicionText(row.suspicion, 'zh')[0]!, /只有附近同户型的 3\d%/)

  const file = await upload(agent, 'property')
  const asset = await db.asset.findUniqueOrThrow({ where: { id: file.fileKey ?? file } })
  assert.match(asset.sha256!, /^[0-9a-f]{64}$/)
  const twin = await db.asset.create({
    data: {
      ownerId: asset.ownerId,
      purpose: 'property',
      mime: 'image/png',
      size: 9,
      complete: true,
      uploaded: true,
      sha256: asset.sha256,
      expiresAt: new Date(),
    },
  })
  await db.propertyPhoto.create({
    data: { propertyId: base.id, fileKey: asset.id, kind: 'photo', sort: 90 },
  })
  await db.propertyPhoto.create({
    data: { propertyId: other.id, fileKey: twin.id, kind: 'photo', sort: 90 },
  })
  await db.property.update({ where: { id: base.id }, data: { status: 'hidden' } })
  await post('/properties/' + base.id + '/republish', {}, agent)
  const alert = await db.alert.findFirstOrThrow({
    where: { propertyId: base.id, type: 'suspicious_listing' },
  })
  assert.ok(alert.note!.includes('photo:' + other.title))
  assert.equal((await get('/properties/' + base.id, undefined, 404)).error.code, 'not_found')
})

test('One room, one card · agencies are compared inside it, while two units of one agency stay apart', async () => {
  const [a, b] = (await get('/properties?limit=2')).items
  const same = {
    ...b,
    id: '1',
    lat: a.lat,
    lng: a.lng,
    buildingName: a.buildingName,
    floor: a.floor,
    layout: a.layout,
    sizeSqm: a.sizeSqm,
    monthly: a.monthly - 1000,
    agent: { ...a.agent, id: 'x' },
  }
  const merged = mergeSame([a, same])
  assert.equal(merged.length, 1)
  assert.equal(merged[0]!.id, '1')
  assert.deepEqual(
    merged[0]!.offers!.map((o: { id: string }) => o.id),
    ['1', a.id],
  )
  assert.equal(mergeSame([a, { ...same, agent: a.agent }]).length, 2)
})

test('Roommates · same school with a school address only; contact appears after both agree', async () => {
  const [s1, s2] = await db.school.findMany({ take: 2 })
  const card = {
    budgetMax: 60000,
    moveIn: '2027-04-01',
    area: '高田马场',
    habits: ['quiet'],
    about: '',
    contact: 'wechat: abc',
    active: true,
  }
  await put('/roommates/me', card, one, 403)
  const set = (name: string, email: string, schoolId: string) =>
    db.user.update({ where: { email: name + '@example.test' }, data: { email, schoolId } })
  await set('student', 'a@waseda.ac.jp', s1!.id)
  await set('lin', 'b@waseda.ac.jp', s1!.id)
  await set('he', 'c@u-tokyo.ac.jp', s2!.id)
  await put('/roommates/me', card, one)
  assert.deepEqual((await get('/roommates', two)).items, [])
  const seen = (await put('/roommates/me', { ...card, contact: 'line: xyz' }, two)).items
  assert.equal(seen.length, 1)
  assert.equal(seen[0].contact, null)
  await put('/roommates/me', card, outsider)
  assert.deepEqual((await get('/roommates', outsider)).items, [])
  await post('/roommates/' + seen[0].id + '/hello', { text: '一起找？' }, outsider, 404)
  await post('/roommates/' + seen[0].id + '/hello', { text: '一起找？' }, two)
  await post('/roommates/' + seen[0].id + '/hello', { text: '再问一次' }, two, 409)
  const received = (await get('/roommates', one)).items[0]
  assert.deepEqual([received.hello, received.text, received.contact], ['received', '一起找？', null])
  await post('/roommates/' + received.id + '/answer', { accept: true }, one)
  assert.equal((await get('/roommates', two)).items[0].contact, 'wechat: abc')
  assert.equal((await get('/roommates', one)).items[0].contact, 'line: xyz')
})

test('Fake listings · once a report is confirmed the home comes down and cannot simply be put back', async () => {
  const p = await db.property.findFirstOrThrow({
    where: { status: 'published', agent: { user: { email: 'agent1@example.test' } } },
  })
  const report = await post(
    '/reports',
    {
      targetType: 'property',
      targetId: p.id,
      reason: 'fake_listing',
      note: '没有这套房',
      evidenceKeys: [],
    },
    outsider,
  )
  await post('/admin/reports/' + report.id + '/investigate', { result: '核实中' }, admin)
  await post('/admin/reports/' + report.id + '/resolve', { result: '属实' }, admin)
  assert.equal((await db.property.findUniqueOrThrow({ where: { id: p.id } })).status, 'hidden')
  await post('/properties/' + p.id + '/republish', {}, agent, 409)
})

test('Photo rooms · the agent names the room and adds a furnished twin from their own uploads', async () => {
  const p = await db.property.findFirstOrThrow({
    where: { status: 'published', agent: { user: { email: 'agent1@example.test' } } },
  })
  const [photo, staged, foreign] = [
    await upload(agent, 'property'),
    await upload(agent, 'property'),
    await upload(await access('agent2'), 'property'),
  ].map((f) => f.fileKey ?? f)
  const edit = (photo: object, status?: number) =>
    call('PATCH', '/properties/' + p.id, { photos: [photo] }, agent, status)
  await edit({ fileKey: photo, kind: 'photo', room: 'attic' }, 422)
  await edit({ fileKey: photo, kind: 'photo', stagedKey: foreign }, 403)
  await edit({ fileKey: photo, kind: 'photo', room: 'main', stagedKey: staged })
  await db.property.update({ where: { id: p.id }, data: { status: 'published' } })
  const seen = (await get('/properties/' + p.id)).property.photos[0]
  assert.equal(seen.room, 'main')
  assert.ok(seen.stagedUrl.includes(staged))
})

test('Photo refresh reads the owned plan and room thumbnails and forgets removed media', async () => {
  const p = await db.property.findFirstOrThrow({
    where: { status: 'published', agent: { user: { email: 'agent1@example.test' } } },
  })
  const png = async (content: string) =>
    sharp(
      Buffer.from('<svg width="400" height="320" xmlns="http://www.w3.org/2000/svg">' + content + '</svg>'),
    )
      .png()
      .toBuffer()
  const sheet = await png(
    '<rect width="400" height="320" fill="white"/><path d="M 25 25 H 375 V 295 H 25 Z M 184 24 V 294 M 26 152 H 375" stroke="black" stroke-width="5" fill="none"/>',
  )
  const scene = await png(
    '<rect width="400" height="320" fill="#cfb79f"/><rect x="42" y="24" width="155" height="176" fill="white"/><rect y="240" width="400" height="80" fill="#894639"/>',
  )
  const plan = await upload(agent, 'property', sheet)
  const bed = await upload(agent, 'property', scene)
  const balcony = await upload(agent, 'property', scene)
  const url = '/properties/' + p.id
  const refresh = async (photos: object[]) => {
    await call('PATCH', url, { photos }, agent)
    await db.property.update({ where: { id: p.id }, data: { status: 'published' } })
    return (await get(url)).property
  }
  const read = await refresh([
    { fileKey: plan.fileKey, kind: 'floorplan' },
    { fileKey: bed.fileKey, kind: 'photo', room: 'bed' },
    { fileKey: balcony.fileKey, kind: 'photo', room: 'balcony' },
  ])
  assert.equal(read.roomEvidence.plan.cuts.length, 2)
  assert.equal(read.roomEvidence.bed.zone, 'bed')
  assert.ok(read.roomEvidence.bed.width > 0.3)
  assert.notEqual(read.roomEvidence.bed.wall, read.roomEvidence.bed.floor)
  assert.ok(read.roomEvidence.balcony.rail)
  assert.ok(!JSON.stringify(read.roomEvidence).includes('base64'))
  const changed = await refresh([{ fileKey: bed.fileKey, kind: 'photo', room: 'living' }])
  assert.equal(changed.roomEvidence.bed, undefined)
  assert.equal(changed.roomEvidence.plan, undefined)
  assert.equal(changed.roomEvidence.living.zone, 'living')
})
