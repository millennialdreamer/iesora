import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  budgetChoices,
  decodeMapInput,
  mapChangeText,
  cityPropertyId,
  featuredCityNumbers,
  cityNumber,
  discoverHomes,
  knownInitial,
  unpackInventory,
  searchPins,
  typedSearch,
  makeSlot,
  jstDate,
  makeFrame,
  atlasFrame,
} from '@iesora/shared'
import { access, call, db, get, post, upload } from './helpers.js'

const catalog = () =>
  execFileSync(process.execPath, ['--import', 'tsx', '../../scripts/seed-discovery.ts'], {
    encoding: 'utf8',
  })
const future = (n: number) => jstDate(new Date(Date.now() + 86400000 * n))
test('V3 · additive 1000-home backfill, school / double caps, saved map, city-to-contract path, staff paging and delist', async () => {
  const schema = new URL(process.env.DATABASE_URL!).searchParams.get('schema')
  assert.match(schema ?? '', /^v1test_[a-f0-9]{32}$/)
  assert.equal(await db.property.count(), 20)
  assert.match(catalog(), /980/)
  const id = cityPropertyId(528)
  const [student, admin] = await Promise.all([access('v3-catalog'), access('admin')])
  const owner = await db.property.findUniqueOrThrow({
    where: { id },
    include: { agent: { include: { user: true } } },
  })
  const agent = await access(owner.agent.user.email!.split('@')[0]!)
  const data = unpackInventory(await get('/discovery'))
  const { homes } = data
  assert.equal(homes.length, 1000)
  assert.equal(new Set(homes.map((p) => p.id)).size, 1000)
  assert.equal(homes.filter((p) => cityNumber(p.id) !== undefined).length, 728)
  const p = homes.find((p) => p.id === id)!
  assert.ok(p && p.stations.length > 0)
  const path = '/properties/' + id
  const detail = await get(path)
  assert.equal(detail.property.title, p.title)
  assert.equal(detail.costs.total, knownInitial(p))
  assert.equal(detail.property.monthly, p.monthly)
  assert.equal(detail.property.agent.id, p.agent.id)
  assert.ok(p.agent.verified)
  assert.ok(searchPins(data, '新宿', 'zh').length)
  assert.ok(typedSearch(data, '新宿站', 'zh', {}).target)
  assert.equal(typedSearch(data, '新宿駅', 'ja', {}).commute, 30)
  assert.ok(searchPins(data, '早稻田', 'zh').length)
  const preferences = { ...typedSearch(data, '早稻田大学', 'zh', {}), monthly: 80000, initial: 330000 }
  assert.ok(preferences.target)
  const r = discoverHomes(homes, preferences, new Set([id]), 'smart')
  assert.ok(r.fit.length > 0 && r.other.length > 0)
  const bands = budgetChoices([...r.fit, ...r.other], preferences, 'zh')
  assert.equal(bands[1].rows.length, r.fit.length)
  assert.equal(bands.slice(2).flatMap((b) => b.rows).length, r.other.length)
  assert.ok(bands[2].rows.every((p) => p.monthly <= 88000 && knownInitial(p)! <= 363000))
  assert.ok(r.fit.every((h) => h.monthly <= 80000 && knownInitial(h)! <= 330000 && h.trip!.minutes <= 30))
  assert.ok(
    r.other.every((h) => h.monthly > 80000 || knownInitial(h) === undefined || knownInitial(h)! > 330000),
  )
  const frame = makeFrame(
    {
      properties: homes,
      selected: id,
      explore: true,
      budget: { initialMax: 330000 },
      monthlyMax: 80000,
      mode: 'monthly',
      expanded: false,
      saved: new Set([id]),
    },
    'zh',
  )
  const decoded = atlasFrame.parse({ ...frame, revision: 1 })
  const changed = mapChangeText(
    { ...decoded, mode: 'initial', camera: { lat: p.lat, lng: p.lng, zoom: 16 } },
    1,
  )
  const moved = decodeMapInput(changed, decoded)
  assert.ok(Buffer.byteLength(changed) < 300)
  assert.ok(Buffer.byteLength(JSON.stringify(decoded)) > 100000)
  assert.equal(moved?.mode, 'initial')
  assert.equal(moved?.homes, decoded.homes)
  assert.equal(moved?.camera?.zoom, 16)
  assert.equal(decodeMapInput(changed, { ...decoded, revision: 2 }), undefined)
  assert.equal(decodeMapInput({ ...JSON.parse(changed), selected: 'missing' }, decoded), undefined)
  assert.equal(decodeMapInput({ ...JSON.parse(changed), payload: 'bad' }, decoded), undefined)
  assert.equal(decoded.homes.length, 1000)
  assert.equal(decoded.homes.find((h) => h.id === id)?.saved, true)
  assert.doesNotMatch(
    JSON.stringify(frame),
    /addressFull|@example.test|nickname|contactValue|fileKey|accessToken/,
  )
  const first = await get('/partner/properties?limit=10', agent)
  const second = await get('/partner/properties?limit=10&cursor=' + first.nextCursor, agent)
  assert.equal(new Set([...first.items, ...second.items].map((p) => p.id)).size, 20)
  for (const [role, token] of [
    ['partner', agent],
    ['admin', admin],
  ] as const) {
    const result = await get('/' + role + '/properties?q=' + encodeURIComponent(p.title), token)
    assert.deepEqual(
      result.items.map((v: { id: string }) => v.id),
      [id],
    )
  }
  // Model an existing development DB with an older sample and an existing student's record.
  // The re-seed must retain its deep link and favourite, while keeping it off browse surfaces.
  const legacyId = cityPropertyId(
    Array.from({ length: 9000 }, (_, n) => n).find((n) => !featuredCityNumbers().includes(n))!,
  )
  const legacy = '/properties/' + legacyId
  const old = await db.property.findUniqueOrThrow({ where: { id } })
  await db.property.create({ data: { ...old, id: legacyId, title: 'Legacy 1K', i18nJson: {} } })
  await call('PUT', legacy + '/favorite', {}, student)
  assert.match(catalog(), /new homes: 0/)
  assert.equal((await get(legacy)).property.id, legacyId)
  assert.ok((await get('/me/favorites', student)).items.some((v: { id: string }) => v.id === legacyId))
  const refreshed = unpackInventory(await get('/discovery')).homes
  assert.equal(refreshed.length, 1000)
  assert.ok(!refreshed.some((h) => h.id === legacyId))
  await call('PUT', path + '/favorite', {}, student)
  assert.ok((await get('/me/favorites', student)).items.some((v: { id: string }) => v.id === id))
  const { threadId, inquiry } = await post(
    path + '/inquiries',
    { message: '看房前可以核对费用吗？' },
    student,
  )
  await post('/threads/' + threadId + '/messages', { type: 'text', body: '可以，请看费用清单。' }, agent)
  await post('/threads/' + threadId + '/read', {}, student)
  assert.ok((await get('/threads/' + threadId + '/activity', agent)).readThrough)
  const { viewing } = await post(
    path + '/viewings',
    {
      contact: { method: 'email', value: 'demo@example.test' },
      mode: 'online',
      candidateSlots: [makeSlot(future(2) + 'T13:00')],
    },
    student,
  )
  assert.equal(viewing.inquiryId, inquiry.id)
  const offer = await get('/me/properties/' + id + '/offer', student)
  const { application } = await post(
    path + '/applications',
    {
      desiredMoveInDate: future(30),
      occupants: 1,
      skipViewingReason: 'overseas',
      feeVersion: offer.version,
    },
    student,
  )
  assert.equal(application.inquiryId, inquiry.id)
  assert.equal(application.feeSnapshot.costs.total, knownInitial(p))
  await post('/partner/applications/' + application.id + '/review', {}, agent)
  await post('/me/applications/' + application.id + '/withdraw', {}, student)
  await post('/viewings/' + viewing.id + '/cancel', { reason: '改天再看' }, student)
  await post(path + '/hide', { reason: 'withdrawn', note: '暂停发布' }, agent)
  assert.match(catalog(), /new homes: 0/)
  assert.equal((await db.property.findUniqueOrThrow({ where: { id } })).status, 'hidden')
  assert.equal((await get('/me/archived-favorites', student)).items[0].propertyId, id)
  assert.ok(!(await get('/discovery')).items.some((h: { id: string }) => h.id === id))
  await call('DELETE', path + '/favorite', undefined, student)
  assert.equal((await get('/me/archived-favorites', student)).items.length, 0)
  // Another city home goes all the way through a versioned lease.
  const secondHome = homes.find(
    (h) =>
      h.id !== id &&
      h.agentId === p.agentId &&
      cityNumber(h.id) !== undefined &&
      knownInitial(h) !== undefined,
  )!
  const room = '/properties/' + secondHome.id
  const reviewed = await get('/me' + room + '/offer', student)
  const { application: app } = await post(
    room + '/applications',
    {
      desiredMoveInDate: future(30),
      occupants: 1,
      skipViewingReason: 'overseas',
      feeVersion: reviewed.version,
    },
    student,
  )
  const decision = '/partner/applications/' + app.id
  await post(decision + '/review', {}, agent)
  const { contract } = await post(decision + '/approve', {}, agent)
  const lease = '/contracts/' + contract.id
  const { fileKey } = await upload(agent, 'contract')
  await post(lease + '/files', { fileKey }, agent)
  await post('/partner' + lease + '/confirm', { version: 1 }, agent)
  const count = () => db.serviceFee.count({ where: { inquiryId: app.inquiryId } })
  assert.equal(await count(), 0)
  await post('/me' + lease + '/confirm', { version: 1 }, student)
  await post('/me' + lease + '/confirm', { version: 1 }, student, 409)
  assert.equal(await count(), 1)
  assert.equal((await get('/me/applications/' + app.id, student)).status, 'completed')
  assert.equal((await db.property.findUniqueOrThrow({ where: { id: secondHome.id } })).status, 'rented')
})
