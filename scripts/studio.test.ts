import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  apartment,
  cityPropertyId,
  clash,
  furnish,
  daylight,
  studioKey,
  studioPacket,
  studioModel,
  readStudio,
  createStudioPacket,
  decodeStudio,
  inspectPlan,
  inspectRoom,
  inspectBalcony,
  planDrawing,
  deviceStore,
  lightHours,
  addPiece,
  rearrange,
  restsOn,
  sizes,
  leadMetres,
  cable,
  footprint,
  inRect,
  type Piece,
  type StudioState,
  type Raster,
} from '@iesora/shared'
import { cityFacts } from '../packages/shared/src/cityStock.js'
import { sampleHome, samples, sampleCosts } from '../apps/web/src/experience/catalog'
import { createHistory } from '../apps/mobile/src/experience/history'
import { mapDocument, mapSender } from '../apps/mobile/src/mapSource'

const unit = sampleHome(cityPropertyId(546))!
const clock = { month: 1, hour: 11.75 }
test('1,000 stable, individual layouts. Same floor/3D model on the phone. All furnished to scale.', () => {
  const inventory = samples().homes
  assert.equal(inventory.length, 1000)
  const models = new Set<string>()
  const drawings = new Set<string>()
  const directions = new Set(),
    plans = new Set()
  for (const home of inventory) {
    const a = studioModel(home)
    const packet = createStudioPacket(home, 'zh', false, undefined, undefined, true, clock)
    const parsed = studioPacket.safeParse(JSON.parse(JSON.stringify(packet)))
    assert.ok(parsed.success, home.id + ' ' + parsed.error?.message)
    assert.deepEqual(studioModel(parsed.data.home), a)
    assert.deepEqual(apartment(home), a)
    assert.ok(Math.abs(a.rooms.reduce((n, r) => n + r.w * r.d, 0) - home.sizeSqm) < 0.00002, home.id)
    assert.ok(a.walls.some((w) => w.opening?.kind === 'window'))
    assert.ok(a.outlets.length > 0)
    assert.ok(a.walls.some((w) => w.opening?.kind === 'entry'))
    for (const r of a.rooms) {
      assert.ok(r.w > 0.15 && r.d > 0.15)
      assert.ok(
        r.x >= -1e-6 && r.z >= -1e-6 && r.x + r.w <= a.width + 0.0001 && r.z + r.d <= a.depth + 0.0001,
      )
      for (const q of a.rooms.slice(r.id + 1)) {
        assert.ok(
          r.x + r.w <= q.x + 0.0001 ||
            q.x + q.w <= r.x + 0.0001 ||
            r.z + r.d <= q.z + 0.0001 ||
            q.z + q.d <= r.z + 0.0001,
        )
      }
    }
    const access = new Set<number>()
    for (const w of a.walls)
      if (w.opening) {
        const v = w.opening
        assert.ok(
          v.at - v.span / 2 >= w.lo - 0.00001 &&
            v.at + v.span / 2 <= w.hi + 0.00001 &&
            v.span > 0 &&
            v.top > v.sill &&
            v.top <= a.height,
        )
        if (v.kind === 'entry') access.add(w.a)
      }
    for (let n = 0; n < a.rooms.length; n++)
      for (const w of a.walls) {
        if (w.opening && w.b != null && (access.has(w.a) || access.has(w.b))) {
          access.add(w.a)
          access.add(w.b)
        }
      }
    assert.equal(access.size, a.rooms.length)
    const known = cityFacts(home.id)
    if (known) assert.equal(!!a.balcony, !!(known.extras & 2))
    if (a.balcony) assert.ok(a.walls.some((w) => w.opening?.kind === 'window' && w.opening.sill < 0.14))
    const items = packet.state.items
    for (const o of a.outlets) {
      const strip = addPiece(a, items, 'strip', o.room, undefined, o.id)
      const wire = cable(a, strip, items)!
      assert.equal(strip.outlet, o.id)
      assert.ok(inRect(a.rooms[o.room]!, strip))
      assert.equal(clash(a, items, strip), undefined)
      assert.ok(!wire.cross && wire.length <= wire.reach, home.id + ' outlet ' + o.id)
    }
    for (const key of ['bed', 'desk', 'fridge', 'lamp', 'chair'])
      assert.ok(
        items.some((v) => v.kind === key),
        key + ' missing ' + home.id,
      )
    for (const v of items) {
      assert.equal(clash(a, items, v), undefined, home.id + ' ' + v.kind)
      const b = footprint(v)
      assert.ok(inRect(b, v))
    }
    assert.equal(
      restsOn(
        items.find((p) => p.kind === 'lamp')!,
        items,
      )?.kind,
      'desk',
    )
    assert.deepEqual(daylight(a, 0, 1), [])
    const svg = planDrawing(a, { lang: 'zh', month: 7, hour: 13.5 })
    assert.doesNotMatch(svg, /NaN|Infinity|undefined|href|<script/)
    drawings.add(svg)
    models.add(JSON.stringify([a.width, a.depth, a.rooms, a.walls]))
    directions.add(home.orientation)
    plans.add(home.layout)
  }
  assert.equal(models.size, 1000)
  assert.equal(drawings.size, 1000)
  assert.equal(directions.size, 8)
  assert.equal(plans.size, 7)
})
test('0547 · reference photo, balcony, JPY, shadow of the overhang, late wall light and complete darkness', () => {
  assert.equal(unit.monthly, 81000)
  assert.equal(sampleCosts(unit.id).total, 406400)
  const a = studioModel(unit),
    front = a.walls.find((w) => w.opening?.kind === 'window' && w.a === a.reference)!
  assert.equal(a.rooms[a.reference]?.kind, 'bed')
  assert.equal(front.opening?.sill, 0.78)
  assert.equal(a.evidence?.room?.panes, 1)
  assert.equal(a.rail, 'panel')
  assert.equal(a.evidence?.room?.heating, 'base')
  const desk = furnish(a).find((i) => i.kind === 'desk')!
  assert.ok(
    a.outlets.some(
      (o) => o.source === 'photo' && o.room === a.reference && Math.hypot(o.x - desk.x, o.z - desk.z) < 0.6,
    ),
  )
  assert.equal(
    studioModel(unit, { balcony: { floor: '#aabbcc', rail: 'glass', trim: '#ffffff' } }).rail,
    'glass',
  )
  assert.ok(a.balcony > 0)
  assert.ok(daylight(a, 11.75, 1).some((p) => p.room === a.reference))
  assert.ok(daylight(a, 16, 1).some((p) => p.surface === 'wall'))
  assert.equal(daylight(a, 18.25, 1).length, 0)
  assert.ok(lightHours(a, 1).length)
  assert.ok(daylight(a, 12, 7).length < daylight({ ...a, balcony: 0 }, 12, 7).length)
  const close = (type: string) => Object.fromEntries(a.walls.map((w) => [w.id, { type, cover: 1 }]))
  assert.deepEqual(daylight(a, 11.75, 1, close('blackout')), [])
  assert.deepEqual(daylight(a, 11.75, 1, close('blind')), [])
  assert.ok(daylight(a, 11.75, 1, close('sheer')).length > 0)
  assert.deepEqual(daylight({ ...a, direction: undefined }, 12, 1), [])
})
function paper(w = 300, h = 260) {
  const data = new Uint8Array(w * h * 4).fill(255)
  function rect(x: number, y: number, u: number, v: number, r = 0, g = r, b = g) {
    for (let line = y; line < y + v; line++)
      for (let j = x; j < x + u; j++) data.set([r, g, b, 255], 4 * (line * w + j))
  }
  return { image: { width: w, height: h, data } satisfies Raster, rect }
}
test('Straight plan, window and socket candidates, a saturated floor and a balcony have an effect without a hand-made model', () => {
  const { rect, image } = paper()
  assert.equal(inspectPlan(image), undefined)
  rect(28, 25, 244, 5)
  rect(28, 231, 244, 5)
  rect(28, 25, 5, 211)
  rect(267, 25, 5, 211)
  rect(132, 25, 5, 211)
  rect(45, 142, 222, 4)
  rect(35, 100, 2, 6)
  rect(41, 100, 2, 6)
  const plan = inspectPlan(image)!
  assert.ok(plan.cuts.length >= 2)
  assert.equal(plan.marks.length, 1)
  const a = studioModel(unit, { plan })
  assert.ok(a.rooms.length >= 3)
  assert.equal(a.source, 'plan')
  assert.ok(Math.abs(a.width / a.depth - plan.aspect) < 0.001)
  assert.ok(a.outlets.some((o) => o.source === 'plan'))
  assert.ok(Math.abs(a.width * a.depth - unit.sizeSqm) < 0.01)
  rect(0, 0, 300, 260, 174, 162, 145)
  rect(0, 191, 300, 69, 171, 112, 60)
  rect(53, 24, 122, 132, 250)
  rect(245, 173, 2, 6)
  rect(251, 173, 2, 6)
  const room = inspectRoom(image)!
  assert.ok(room.width! > 0.43 && room.width! < 0.61)
  assert.ok(room.sill! > 0.54)
  assert.ok(room.plate! > 0.8)
  assert.ok(room.floor !== room.wall)
  const model = studioModel({ ...unit, art: 0 }, { room })
  assert.ok(model.outlets.some((o) => o.source === 'photo'))
  for (let x = 10; x < 300; x += 13) rect(x, 67, 4, 154, 24)
  const balcony = inspectBalcony(image)!
  assert.equal(balcony.rail, 'bars')
  assert.equal(studioModel({ ...unit, art: 0 }, { room, balcony }).rail, 'bars')
  assert.equal(inspectPlan({ ...image, width: -1 }), undefined)
})
test('Desk and lamp move together. Socket reach and selected size survive the round trip.', () => {
  const a = studioModel(unit),
    list = furnish(a)
  const desk = list.find((v) => v.kind === 'desk')!,
    lamp = list.find((v) => v.kind === 'lamp')!
  const changed = rearrange(a, list, { ...desk, z: desk.z - 0.23 })
  const after = changed.find((v) => v.id === lamp.id)!
  assert.ok(Math.abs(after.z - lamp.z + 0.23) < 0.001)
  assert.equal(restsOn(after, changed)?.id, desk.id)
  assert.equal(clash(a, list, { ...desk, x: 0 }), 'wall')
  const v = addPiece(a, list, 'strip', a.reference, 2)
  assert.ok(v.outlet != null)
  assert.equal(cable(a, v, list)?.reach, 3)
  for (const o of a.outlets) {
    const strip = addPiece(a, list, 'strip', o.room, 0, o.id)
    assert.equal(strip.outlet, o.id)
    assert.equal(clash(a, list, strip), undefined)
    const wire = cable(a, strip, list)!
    assert.ok(!wire.cross && wire.p.id === o.id)
    if (o.id === 0) assert.ok(wire.length <= wire.reach)
  }
  assert.equal(sizes.bed[0]?.[0], 97)
  assert.equal(leadMetres.length, sizes.strip.length)
  const far: Piece = { ...v, x: 0.1, z: 0.1, size: 0 }
  const lead = cable(a, far, list)!
  assert.ok(lead.length > lead.reach && lead.cross)
})
test('Saved studios are local to home and account. Legacy favorites, sketches and tours remain addressable.', async () => {
  const legacy = cityPropertyId(1)
  const prior = sampleHome(legacy)!
  assert.ok(!samples().homes.some((p) => p.id === legacy))
  assert.ok(prior)
  let value: string | null = null
  const history = createHistory(
    {
      get: () => value,
      put: (t) => {
        value = t
      },
    },
    () => 'zh',
  )
  history.toggle(legacy)
  history.openChat(legacy)
  assert.ok(history.read().saved.includes(legacy))
  assert.equal((await history.api.detail(legacy)).property.id, legacy)
  const packet = createStudioPacket(
    unit,
    'zh',
    false,
    undefined,
    [{ kind: 'single', x: 0.6, y: 0.6, turned: false }],
    true,
  )
  assert.equal(packet.state.items[0]?.kind, 'bed')
  let device: string | null = null
  const store = {
    get: () => device,
    set: (s: string) => {
      device = s
    },
  }
  const key = studioKey(unit.id, 'first')
  deviceStore(store).save({ studios: { [key]: packet.state }, seen: [legacy] })
  const loaded = deviceStore(store).read()
  assert.ok(loaded.seen.includes(legacy))
  assert.deepEqual(readStudio(unit, loaded.studios?.[key]), packet.state)
  assert.equal(readStudio(prior, packet.state), undefined)
  assert.equal(readStudio(unit, loaded.studios?.[studioKey(unit.id, 'other')]), undefined)
  const message = (s: StudioState) => JSON.stringify({ action: 'save', homeId: unit.id, state: s })
  assert.equal(decodeStudio(message(packet.state))?.action, 'save')
  assert.equal(decodeStudio(message({ ...packet.state, hour: 42 })), undefined)
  assert.equal(
    decodeStudio(message({ ...packet.state, items: [...packet.state.items, ...packet.state.items] })),
    undefined,
  )
  assert.equal(decodeStudio('{bad'), undefined)
  const doc = 'file:///android_asset/iesora-studio.html'
  assert.ok(mapDocument(doc, doc) && mapSender('null', doc, true, true))
  assert.ok(!mapSender('null', doc, false, true) && !mapDocument(doc + '?bad', doc))
  assert.ok(!mapSender('file:///storage/iesora-studio.html', doc, true, true))
})
