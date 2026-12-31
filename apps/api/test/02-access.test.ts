import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { decode } from 'jsonwebtoken'
import { get, post, call, patch, upload, access, target, db, currentOtp, base } from './helpers.js'

test('account lifecycle, rotating HttpOnly cookie, OTP frequency and hashed storage', async () => {
  const d = target('new-student')
  const receipt = await post('/auth/codes', d)
  assert.equal(receipt.expiresInSec, 300)
  await post('/auth/codes', d, undefined, 429)
  const c = await db.code.findFirstOrThrow()
  assert.notEqual(c.digest, receipt.previewCode)
  assert.equal(c.digest.length, 64)
  const info = await post('/auth/verify', { ...d, code: receipt.previewCode, locale: 'en' })
  const t = info.accessToken
  const token = decode(t) as { exp: number; iat: number }
  assert.equal(token.exp - token.iat, 900)
  assert.equal(info.isNewUser, true)
  assert.equal(info.user.nationality, null)
  assert.match(info._cookie, /HttpOnly/)
  assert.match(info._cookie, /Max-Age=2592000/)
  await post('/auth/verify', { ...d, code: receipt.previewCode }, undefined, 401)
  const cookie = info._cookie.split(';')[0]
  const r = await post('/auth/refresh', {}, undefined, 200, { cookie })
  assert.notEqual(cookie, r._cookie.split(';')[0])
  await post('/auth/refresh', {}, undefined, 401, { cookie })
  await patch('/me', { birthDate: '2099-01-01' }, t, 422)
  await patch('/me', { role: 'admin' }, t, 422)
  await patch('/me', { nationality: 'ZZ' }, t, 422)
  await patch('/me', { nationality: 'JP' }, t)
  await patch(
    '/me',
    {
      nickname: '岚',
      contacts: [{ method: 'wechat', value: 'snow_123' }],
      birthDate: '2000-02-02',
      nationality: 'CN',
      locale: 'zh',
    },
    t,
  )
  const pub = await get('/users/' + info.user.id)
  assert.deepEqual(Object.keys(pub).sort(), ['avatarUrl', 'joinedAt', 'nickname'])
  assert.equal((await get('/me', t)).user.contacts.length, 1)
  await patch('/me/preferences', { privacy: false }, t)
  await get('/users/' + info.user.id, undefined, 404)
  await call('DELETE', '/me', undefined, t)
  await get('/me', t, 401)
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: info.user.id } })).email, null)
  const sms = { channel: 'sms', destination: '+86 130 0000 0123' }
  const code = (await post('/auth/codes', sms)).previewCode
  const smsLogin = await post('/auth/verify', { ...sms, code })
  assert.equal(smsLogin.user.phone, sms.destination.replaceAll(' ', ''))
  await post('/auth/logout-all', {}, smsLogin.accessToken)
  await get('/me', smsLogin.accessToken, 401)
  const google = await post('/auth/google', { idToken: 'local-browser' })
  assert.ok(google.accessToken)
  await post('/auth/logout', {}, google.accessToken)
  await get('/me', google.accessToken, 401)
})
test('five wrong codes expire the challenge and an admin needs a second factor', async () => {
  const d = target('mistyped'),
    { previewCode } = await post('/auth/codes', d)
  for (let i = 0; i < 5; i++)
    await post(
      '/auth/verify',
      { ...d, code: previewCode === '000000' ? '111111' : '000000' },
      undefined,
      401,
    )
  await post('/auth/verify', { ...d, code: previewCode }, undefined, 401)
  const a = target('admin'),
    code = (await post('/auth/codes', a)).previewCode
  const res = await post('/auth/verify', { ...a, code }, undefined, 401)
  assert.equal(res.error.code, 'mfa_required')
  const { accessToken } = await post('/auth/verify', { ...a, code, totp: await currentOtp() })
  assert.equal((await get('/me', accessToken)).user.role, 'admin')
})
test('expiry after five minutes, daily destination cap, and serialized refresh rotation', async () => {
  const user = target('expired')
  const { previewCode } = await post('/auth/codes', user)
  const { mac } = await import('../src/core.js')
  const destinationHash = mac('email:' + user.destination)
  const challenge = await db.code.findFirstOrThrow({ where: { destinationHash } })
  assert.ok(Math.abs(+challenge.expiresAt - Date.now() - 300000) < 5000)
  await db.code.update({ where: { id: challenge.id }, data: { expiresAt: new Date(0) } })
  await post('/auth/verify', { ...user, code: previewCode }, undefined, 401)
  const now = new Date()
  const currentDate = new Date(+now + 9 * 3600000).toISOString().slice(0, 10)
  const midnight = new Date(currentDate + 'T00:00:00+09:00')
  const flood = target('limit-day')
  const floodHash = mac('email:' + flood.destination)
  const rows = Array.from({ length: 10 }, (_, n) => ({
    createdAt: midnight,
    expiresAt: midnight,
    digest: mac('fixture' + n),
    destinationHash: floodHash,
  }))
  await db.code.createMany({ data: rows })
  await post('/auth/codes', flood, undefined, 429)
  const d = target('rotate-twice')
  const challenge2 = await post('/auth/codes', d)
  const result = await post('/auth/verify', { ...d, code: challenge2.previewCode })
  const doRefresh = () =>
    fetch(base + '/auth/refresh', { method: 'POST', headers: { cookie: result._cookie.split(';')[0] } })
  const responses = await Promise.all([doRefresh(), doRefresh()])
  assert.deepEqual(responses.map((res) => res.status).sort(), [200, 401])
  await Promise.all(responses.map((res) => res.text()))
})
test('push is delivered after commit only; opt-out keeps the private inbox', async () => {
  const { adapters } = await import('../src/services.js')
  const { notify, transaction } = await import('../src/core.js')
  const u = await access('push-test')
  const { user } = await get('/me', u)
  const sent: string[] = []
  const old = adapters.push
  adapters.push = async (id, type) => {
    if (id === user.id) sent.push(type)
  }
  try {
    await patch('/me/preferences', { notify: true }, u)
    await assert.rejects(
      transaction(async (tx) => {
        await notify(tx, user.id, 'rolled-back', {})
        throw Error('rollback fixture')
      }),
    )
    await transaction((tx) => notify(tx, user.id, 'first', {}))
    await patch('/me/preferences', { notify: false }, u)
    await transaction((tx) => notify(tx, user.id, 'second', {}))
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual(sent, ['first'])
    const inbox = await get('/notifications', u)
    assert.deepEqual(inbox.items.map((v: any) => v.type).sort(), ['first', 'second'])
  } finally {
    adapters.push = old
  }
})

test('1 · three station spellings, school search, facets, monthly budget and public data', async () => {
  for (const path of ['/properties', '/schools', '/stations']) {
    const result = await Promise.all(
      ['高田馬場', '高田马场', 'たかだのばば'].map(async (q) =>
        (await get(path + '?q=' + encodeURIComponent(q))).items.map((r: { id: string }) => r.id),
      ),
    )
    assert.ok(result[0].length > 0)
    assert.deepEqual(result[0], result[1])
    assert.deepEqual(result[1], result[2])
  }
  const school = (await get('/schools?q=Waseda')).items[0]
  assert.ok((await get('/schools/' + school.id + '/properties')).items[0].commute.estimated)
  const r = await get('/properties?limit=3')
  assert.equal(r.total, 20)
  assert.equal(r.items.length, 3)
  const r2 = await get('/properties?limit=3&cursor=' + r.nextCursor)
  assert.notEqual(r.items[2].id, r2.items[0].id)
  await get('/properties?limit=51', undefined, 422)
  const p = r.items[0]
  const filter = await get('/properties?rentMax=79000&tags[]=studentOk&layouts[]=1K&sort=rentAsc')
  assert.ok(filter.items.length)
  assert.equal(
    filter.items.some((x: any) => x.id === p.id),
    false,
  )
  assert.ok(filter.items.every((x: any) => x.rent + x.mgmtFee <= 79000))
  assert.equal((await get('/properties/facets')).tags.studentOk, 20)
  const page = await get('/properties/' + p.id)
  assert.ok(!('addressFull' in page.property))
  assert.ok(!('phone' in page.agent))
  assert.equal((await get('/properties/' + p.id)).property.viewCount, page.property.viewCount)
  assert.equal(page.costs.total, 270300)
  const second = await get('/properties/' + r.items[1].id + '/costs')
  assert.ok(second.unconfirmed.some((i: any) => i.amount === null))
  await get('/me/favorites', undefined, 401)
  const t = await access('star')
  await call('PUT', '/properties/' + p.id + '/favorite', {}, t)
  assert.equal((await get('/me/favorites', t)).items.length, 1)
  await call('DELETE', '/properties/' + p.id + '/favorite', {}, t)
  assert.ok(!(await get('/properties/' + p.id, t)).isFavorite)
})
test('private object access, signed PUT, WebP decoding and metadata removal', async () => {
  const a = await access('upload'),
    b = await access('viewer')
  const f = await upload(a, 'avatar')
  await patch('/me', { avatarKey: f.fileKey }, a)
  for (const n of [400, 1200]) {
    const res = await fetch(base + '/media/' + f.fileKey + '/' + n)
    const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata()
    assert.equal(meta.width, n)
    assert.equal(meta.format, 'webp')
    assert.equal(meta.exif, undefined)
  }
  const e = await upload(a, 'evidence')
  assert.ok(!e.url)
  await get('/media/' + e.fileKey + '/1200', a, 404)
  await get('/files/' + e.fileKey + '/url', b, 403)
  const temp = await get('/files/' + e.fileKey + '/url', a)
  assert.equal(temp.expiresInSec, 300)
  assert.equal((await fetch(temp.url)).status, 200)
  assert.equal((await fetch(temp.url + '1')).status, 403)
  assert.equal((await fetch(e.uploadUrl, { method: 'PUT', body: 'bad' })).status, 409)
  await post('/files/presign', { purpose: 'chat', size: 8 * 1024 * 1024 + 1, mime: 'image/png' }, a, 422)
  const bad = await post('/files/presign', { purpose: 'evidence', size: 3, mime: 'image/jpeg' }, a)
  await fetch(bad.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: 'bad' })
  await post('/files/' + bad.fileKey + '/complete', {}, a, 422)
})
test('draft, manual review, edits, extraction, de-list reason and property ownership', async () => {
  const a = await access('agent1'),
    b = await access('agent2')
  const p = (await get('/partner/properties', a)).items[0]
  const id = '/properties/' + p.id
  await get(id, b, 403)
  await patch(id, { title: 'A' }, b, 403)
  await patch(id, { status: 'rented' }, a, 422)
  await post(id + '/hide', {}, a, 422)
  const extraction = await post(
    '/partner/properties/extract',
    { type: 'text', text: '物件名: 青禾 月租 7.2万 管理费: 3000 1K 高田马场 步行5分 23㎡' },
    a,
  )
  assert.equal(extraction.source, 'rules')
  assert.equal(extraction.draft.rent, 72000)
  assert.equal(extraction.draft.stations[0].walkMin, 5)
  const draft = await post(
    '/properties',
    {
      title: '青禾',
      prefecture: p.prefecture,
      city: p.city,
      addressPublic: p.addressPublic,
      addressFull: p.addressFull,
      lat: p.lat,
      lng: p.lng,
      layout: '1K',
      sizeSqm: 22,
      floor: 2,
      totalFloors: 5,
      rent: 72000,
      mgmtFee: 3000,
      tags: ['studentOk', 'foreignerOk'],
      description: '步行可到',
      stations: extraction.draft.stations,
    },
    a,
  )
  assert.equal(draft.status, 'draft')
  await get('/properties/' + draft.id, undefined, 404)
  await post('/properties/' + draft.id + '/submit', {}, a)
  await post('/properties/' + draft.id + '/submit', {}, a, 409)
  await call('DELETE', '/properties/' + draft.id, {}, a)
  await post(id + '/rent-out', { reason: 'leased' }, a)
  assert.ok(await db.alert.count({ where: { propertyId: p.id, type: 'leased_without_deal' } }))
  await post(id + '/republish', {}, a)
  assert.equal((await patch(id, { rent: p.rent + 100 }, a)).status, 'in_review')
  await get(id, undefined, 404)
})
