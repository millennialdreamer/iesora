import * as T from 'three'
import {
  atCentre,
  cable,
  clash,
  dimensions,
  elevation,
  footprint,
  inRect,
  isPrint,
  limit,
  metres,
  pick,
  wallPoint,
  type Apartment,
  type Lang,
  type Piece,
  type Point,
  type StudioState,
} from '@iesora/shared'
import { group, pi, removeGroup, Shapes } from './shapes'
import { furniture } from './furniture'
import { buildHouse, skyline } from './house'
import { lens } from './lens'
import { weather } from './day'

export type Focus = { what: 'piece' | 'wall' | 'outlet' | 'corner' | 'room'; id: number }
export type SceneEvents = {
  select: (focus?: Focus) => void
  move: (v: Piece, final: boolean) => void
  failed: () => void
}
export type CameraAction = 'reset' | 'in' | 'out' | 'left' | 'right' | 'walk' | 'back'
const center = (a: Apartment) =>
  new T.Vector3(a.width / 2, a.height * 0.29, (a.depth + a.balcony * 0.52) * 0.5)
const vec = (p: Point, y: number) => new T.Vector3(p.x, y, p.z)
const exposed = (m: T.Object3D | null) => {
  for (; m; m = m.parent) if (!m.visible) return false
  return true
}
function maskRoot(o: T.Object3D | null): Focus | undefined {
  for (; o; o = o.parent)
    for (const [key, what] of [
      ['piece', 'piece'],
      ['socket', 'outlet'],
      ['wall', 'wall'],
    ] as const)
      if (o.userData[key] !== undefined) return { what, id: o.userData[key] }
  return
}
function chooseEye(a: Apartment, room: number, list: Piece[]) {
  const r = a.rooms[room] ?? a.rooms[0]!,
    c = atCentre(r)
  const aims = [0.49, 0.37, 0.63, 0.73, 0.26, 0.51]
  let where = c
  for (const depth of [0.18, 0.26, 0.36, 0.49, 0.58, 0.73]) {
    const x = aims.find((pos) => {
      const point = { x: r.x + r.w * pos, z: r.z + r.d * depth }
      return (
        !list.some((q) => dimensions(q).h > 0.45 && inRect(footprint(q), point, -0.14)) &&
        !a.fixtures.some((q) => inRect(q, point, -0.16))
      )
    })
    if (x != null) {
      where = { x: r.x + r.w * x, z: r.z + r.d * depth }
      break
    }
  }
  return vec(where, 1.46)
}
export function makeEngine(
  canvas: HTMLCanvasElement,
  labels: HTMLDivElement,
  a: Apartment,
  lang: Lang,
  dark: boolean,
  events: SceneEvents,
) {
  const small = canvas.clientWidth < 600
  const l = pick(lang)
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(2.2, devicePixelRatio || 1))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.07
  const finish = lens(renderer, small)
  const scene = new T.Scene(),
    kit = new Shapes(),
    camera = new T.PerspectiveCamera(40, 1, 0.028, 105)
  const target = center(a)
  const root = group(scene),
    city = skyline(kit, scene, a)
  const contact = kit.shade(scene, target.x, -0.262, target.z, a.width * 1.92, (a.depth + a.balcony) * 1.9)
  const house = buildHouse(kit, root, a)
  const day = weather(a, scene, small)
  const meshes = new Map<number, T.Group>(),
    keys = new Map<number, string>(),
    wires = new Map<number, T.Line>()
  const objects = group(scene)
  const ray = new T.Raycaster(),
    floor = new T.Plane(new T.Vector3(0, 1, 0), 0)
  let width = 1,
    height = 1,
    pan = 0,
    tilt = 0,
    zoom = 1,
    panX = 0,
    panZ = 0,
    viewDist = 3
  const _look = new T.Vector3()
  let state: StudioState,
    focus: Focus | undefined,
    eye = new T.Vector3(),
    panRef: { x: number; y: number } | undefined
  let dirty = true,
    stopped = false,
    frame = 0,
    last = 0,
    reset = true
  const outline = new T.Box3Helper(new T.Box3(), 0x157866)
  outline.visible = false
  scene.add(outline)
  const folded = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  function resetCamera() {
    if (!state) return
    zoom = 1
    panX = 0
    panZ = 0
    const r = a.rooms[state.room] ?? a.rooms[0]!
    if (state.mode === 'inside') {
      eye = chooseEye(a, state.room, state.items)
      const plus = atCentre(r)
      const ref = a.evidence?.room
      const framed =
        a.reference === state.room &&
        (ref?.bedSide || ref?.desk === 'ivory') &&
        r.kind !== 'living' &&
        r.w > 2.3 &&
        r.d > 2.78
      const opposite = ref?.bedSide === 'left'
      if (framed) {
        const spot = { x: r.x + r.w * (opposite ? 0.81 : 0.19), z: r.z + r.d * 0.29 }
        if (!state.items.some((q) => dimensions(q).h > 1.23 && inRect(footprint(q), spot, -0.12)))
          eye.set(spot.x, 1.28, spot.z)
      }
      const openings = a.walls.filter((w) => w.a === r.id && w.opening?.kind === 'window')
      const best = openings.find((w) => w.axis === 'x' && w.fixed === a.depth) ?? openings[0]
      const toward = best
        ? wallPoint(best, best.opening!.at)
        : r.kind === 'kitchen' || r.kind === 'entry'
          ? { x: plus.x, z: r.z }
          : { x: plus.x, z: plus.z + 1.2 }
      const lamp = state.items.find((q) => q.kind === 'lamp' && q.light && inRect(r, q))
      const reading = lamp && state.weather === 'rain' && !state.ceiling
      const look = reading
        ? { x: lamp.x * 0.76 + toward.x * 0.24, z: lamp.z * 0.76 + toward.z * 0.24 }
        : framed
          ? { x: r.x + r.w * (opposite ? 0.19 : 0.81), z: r.z + r.d * 0.87 }
          : toward
      pan = Math.atan2(look.x - eye.x, look.z - eye.z)
      tilt = reading ? -0.19 : framed ? -0.145 : -0.242
      if (state.room === a.rooms.length && a.balcony) {
        eye.set(a.width * (a.mirrored ? 0.32 : 0.68), 1.51, a.depth + a.balcony * 0.46)
        pan = a.mirrored ? 1.37 : -1.37
        tilt = -0.205
      }
    } else {
      pan = -2.54
      tilt = 0.88
    }
    reset = false
  }
  function pose() {
    if (reset) resetCamera()
    const inside = state.mode === 'inside'
    camera.aspect = width / height
    if (inside) {
      camera.fov = limit((camera.aspect < 1 ? 82 : 63) / zoom, 42, 107)
      camera.position.copy(eye)
      camera.lookAt(
        eye.x + Math.cos(tilt) * Math.sin(pan),
        eye.y + Math.sin(tilt),
        eye.z + Math.cos(tilt) * Math.cos(pan),
      )
    } else {
      camera.fov = 36
      const tangent = Math.tan((camera.fov * pi) / 360)
      const dir = new T.Vector3(
        Math.cos(tilt) * Math.sin(pan),
        Math.sin(tilt),
        Math.cos(tilt) * Math.cos(pan),
      )
      const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), dir).normalize()
      const up = new T.Vector3().crossVectors(dir, right)
      let dist = 1
      for (const x of [-0.11, a.width + 0.11])
        for (const z of [-0.12, a.depth + Math.max(0.1, a.balcony)])
          for (const y of [-0.16, a.height]) {
            const corner = new T.Vector3(x, y, z).sub(target)
            dist = Math.max(
              dist,
              corner.dot(dir) +
                Math.max(Math.abs(corner.dot(right)) / camera.aspect, Math.abs(corner.dot(up))) / tangent,
            )
          }
      viewDist = (dist * (small ? 1.054 : 1.119)) / zoom
      const look = _look.set(target.x + panX, target.y, target.z + panZ)
      camera.position.copy(look).addScaledVector(dir, viewDist)
      camera.lookAt(look)
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function updateItems() {
    const ids = new Set(state.items.map((v) => v.id))
    for (const [id, g] of meshes)
      if (!ids.has(id)) {
        removeGroup(g)
        keys.delete(id)
        meshes.delete(id)
      }
    for (const [id, wire] of wires)
      if (!ids.has(id)) {
        wire.removeFromParent()
        wire.geometry.dispose()
        wires.delete(id)
      }
    for (const v of state.items) {
      const key = [v.kind, v.size, v.finish].join('/')
      let g = meshes.get(v.id)
      if (!g || keys.get(v.id) !== key) {
        if (g) removeGroup(g)
        g = furniture(kit, objects, v, !!a.evidence?.room?.screen)
        meshes.set(v.id, g)
        keys.set(v.id, key)
      }
      g.position.set(v.x, elevation(v, state.items), v.z)
      g.rotation.y = (v.turn * pi) / 2
      if (v.kind === 'strip') {
        const lead = cable(a, v, state.items)
        if (!lead) continue
        let wire = wires.get(v.id)
        const warn = lead.cross || lead.length > lead.reach
        const mat = kit.mat(
          warn ? 'short' : 'wire',
          () => new T.LineBasicMaterial({ color: warn ? '#ea5d34' : '#393c3e' }),
        )
        if (!wire) {
          wire = new T.Line(new T.BufferGeometry(), mat)
          wires.set(v.id, wire)
          objects.add(wire)
        }
        wire.material = mat
        wire.geometry.setFromPoints([
          vec(lead.p, lead.p.y),
          vec(lead.p, 0.043),
          vec(v, 0.043),
          g.position.clone(),
        ])
        wire.geometry.computeBoundingSphere()
        wire.visible = true
      } else if (wires.has(v.id)) wires.get(v.id)!.visible = false
    }
    root.updateMatrixWorld(true)
    objects.updateMatrixWorld(true)
  }
  function mark() {
    outline.visible = false
    if (focus?.what === 'piece') {
      const item = state.items.find((p) => p.id === focus?.id)
      if (!item) return
      const b = footprint(item),
        y = elevation(item, state.items)
      outline.box
        .set(vec(b, y), new T.Vector3(b.x + b.w, y + dimensions(item).h, b.z + b.d))
        .expandByScalar(0.018)
      ;(outline.material as T.LineBasicMaterial).color.set(
        clash(a, state.items, item) ? '#e35a3a' : '#079976',
      )
      outline.visible = true
    }
    if (focus?.what === 'wall') {
      const w = a.walls[focus.id]
      if (!w) return
      outline.box
        .setFromPoints([vec(wallPoint(w, w.lo), 0), vec(wallPoint(w, w.hi), a.height)])
        .expandByScalar(0.038)
      ;(outline.material as T.LineBasicMaterial).color.set('#088c72')
      outline.visible = true
    }
  }
  const labelPool: HTMLButtonElement[] = []
  function annotate() {
    let i = 0
    const placed: { x: number; y: number }[] = []
    const flag = (p: T.Vector3, text: string, focus: Focus, kind: string, priority = false) => {
      const v = p.project(camera)
      if (v.z < -1 || v.z >= 1 || Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.965) return
      const x = limit((1 + v.x) * 0.5 * width, 32, width - 32),
        y = limit((1 - v.y) * 0.5 * height, 16, height - 16)
      if (
        !priority &&
        placed.some((q) => Math.abs(q.x - x) < (kind === 'outlet' ? 42 : 68) && Math.abs(q.y - y) < 26)
      )
        return
      placed.push({ x, y })
      let node = labelPool[i]
      if (!node) {
        node = document.createElement('button')
        node.type = 'button'
        labels.append(node)
        labelPool.push(node)
      }
      i++
      node.hidden = false
      node.className = 'st-pin ' + kind
      node.style.transform =
        'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0) translate(-50%,-50%)'
      if (node.textContent !== text) node.textContent = text
      node.onclick = () => events.select(focus)
    }
    if (focus?.what === 'piece') {
      const p = state.items.find((v) => v.id === focus?.id)
      if (p) {
        const dim = dimensions(p)
        flag(
          vec(p, elevation(p, state.items) + dim.h + 0.12),
          [dim.w, dim.d, dim.h].map((n) => Math.round(n * 100)).join('×') + ' cm',
          focus,
          'size',
          true,
        )
      }
    }
    if (state.showSockets || focus?.what === 'outlet')
      for (const p of a.outlets) {
        flag(
          vec(p, p.y + 0.05),
          '⚡ ' + (p.id + 1),
          { what: 'outlet', id: p.id },
          'outlet',
          focus?.what === 'outlet' && p.id === focus.id,
        )
      }
    if (a.balcony && state.showSizes) {
      flag(
        new T.Vector3(a.width * 0.5, 0.65, a.depth + a.balcony * 0.78),
        l('阳台', 'バルコニー', 'Balcony') + ' ' + metres(a.balcony),
        { what: 'room', id: a.rooms.length },
        'wall',
      )
    }
    if (state.showSizes || focus?.what === 'wall') {
      const walls = a.walls
        .filter((w) => w.a === state.room || w.b === state.room || w.id === focus?.id)
        .sort((x, y) => Number(y.id === focus?.id) - Number(x.id === focus?.id))
      for (const w of walls) {
        const m = wallPoint(w, (w.hi + w.lo) / 2)
        const important = focus?.what === 'wall' && w.id === focus.id
        flag(
          vec(m, state.mode === 'inside' ? 1.25 : 0.22),
          metres(w.hi - w.lo),
          { what: 'wall', id: w.id },
          'wall',
          important,
        )
        if (important || w.opening?.kind === 'window') {
          const p = wallPoint(w, w.lo + 0.12)
          flag(vec(p, 1.35), '↕ ' + metres(a.height), { what: 'wall', id: w.id }, 'high')
        }
      }
      for (const [id, c] of a.fixtures.entries())
        if (c.kind === 'column')
          flag(
            vec(atCentre(c), c.h),
            l('柱', '柱', 'Post') + ' ' + metres(c.w),
            { what: 'corner', id },
            'wall',
          )
    }
    for (const node of labelPool.slice(i)) node.hidden = true
  }
  let lighting = true
  function draw(now: number) {
    frame = 0
    if (stopped || !state || state.mode === 'plan' || document.hidden) return
    const wet = state.weather === 'rain' && !folded
    if (dirty || (wet && now - last >= 35)) {
      const changed = dirty
      pose()
      city.visible = state.mode === 'inside'
      contact.visible = !city.visible
      house.update(camera, state, changed)
      for (const q of state.items) {
        if (!isPrint(q.kind)) continue
        const wall = a.walls.find(
          (w) =>
            (q.turn % 2 ? w.axis === 'z' : w.axis === 'x') &&
            Math.abs(w.fixed - (w.axis === 'x' ? q.z : q.x)) < 0.16 &&
            q[w.axis] >= w.lo &&
            q[w.axis] <= w.hi,
        )
        const m = meshes.get(q.id)
        if (m)
          m.visible =
            (!!focus && focus.what === 'piece' && focus.id === q.id) || !wall || house.present(wall.id)
      }
      if (changed) {
        if (lighting) {
          day.update(state, meshes, dark)
          renderer.shadowMap.needsUpdate = true
          lighting = false
        }
        mark()
      }
      if (wet) house.tick((now * 0.001) % 600)
      day.tick(Math.min(0.08, (now - last) / 1000))
      if (finish) finish.render(scene, camera, state.mode === 'inside')
      else renderer.render(scene, camera)
      if (changed) annotate()
      last = now
      dirty = false
    }
    if (wet && !frame) frame = requestAnimationFrame(draw)
  }
  function invalidate() {
    dirty = true
    if (!frame && !stopped) frame = requestAnimationFrame(draw)
  }
  function resize() {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    renderer.setSize(width, height, false)
    invalidate()
  }
  function update(s: StudioState, f?: Focus) {
    if (!state || s.mode !== state.mode || s.room !== state.room || s.weather !== state.weather)
      reset = true
    const changed = s.items !== state?.items
    lighting =
      lighting ||
      changed ||
      s.mode !== state?.mode ||
      s.room !== state?.room ||
      s.hour !== state?.hour ||
      s.month !== state?.month ||
      s.weather !== state?.weather ||
      s.ceiling !== state?.ceiling ||
      s.curtains !== state?.curtains ||
      s.power !== state?.power ||
      s.kelvin !== state?.kelvin
    state = s
    focus = f
    if (changed) updateItems()
    invalidate()
  }
  function walk(length: number) {
    const terrace = state.room === a.rooms.length && a.balcony > 0
    const r = terrace
      ? { x: 0.39, z: a.depth, w: a.width - 0.78, d: a.balcony }
      : (a.rooms[state.room] ?? a.rooms[0]!)
    const x = limit(eye.x + Math.sin(pan) * length, r.x + 0.165, r.x + r.w - 0.165)
    const z = limit(eye.z + Math.cos(pan) * length, r.z + 0.165, r.z + r.d - 0.165)
    if (
      !a.fixtures.some((q) => q.h > 1.35 && inRect(q, { x, z }, -0.085)) &&
      !state.items.some((q) => dimensions(q).h > 1.32 && inRect(footprint(q), { x, z }, -0.085))
    )
      eye.set(x, eye.y, z)
  }
  function controls(action: CameraAction) {
    if (action === 'reset') resetCamera()
    if (action === 'in' || action === 'out')
      zoom = limit(zoom * (action === 'in' ? 1.15 : 0.87), 0.42, 3.4)
    if (action === 'left' || action === 'right') pan += ((action === 'left' ? -1 : 1) * pi) / 6
    if (action === 'walk' || action === 'back') walk(action === 'walk' ? 0.27 : -0.27)
    invalidate()
  }
  const pointer = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(((e.clientX - rect.left) / width) * 2 - 1, 1 - ((e.clientY - rect.top) / height) * 2),
      camera,
    )
  }
  const hit = () => {
    const intersections = ray.intersectObjects([objects, root], true)
    for (const h of intersections) {
      if (
        !exposed(h.object) ||
        (h.object instanceof T.Mesh &&
          (h.object.material === kit.ghost || h.object.material === kit.shadow))
      )
        continue
      const item = maskRoot(h.object)
      if (item) return item
      if (h.point.y < 0.065) {
        const r = a.rooms.find((q) => inRect(q, h.point))
        return r ? { what: 'room' as const, id: r.id } : undefined
      }
      if (h.object instanceof T.Mesh && h.object.material !== kit.shadow) return
    }
    return
  }
  const fingers = new Map<number, { x: number; y: number }>()
  let down: Focus | undefined,
    grab: { p: Piece; dx: number; dz: number } | undefined,
    moved = false,
    pinch = 0
  let prev: Piece | undefined
  const span = () => {
    const [a, b] = [...fingers.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  function start(e: PointerEvent) {
    if (!state || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.size > 1) {
      const [q1, q2] = [...fingers.values()]
      panRef = { x: (q1!.x + q2!.x) / 2, y: (q1!.y + q2!.y) / 2 }
      pinch = span()
      grab = undefined
      moved = true
      return
    }
    pointer(e)
    moved = false
    prev = undefined
    down = hit()
    const v = down?.what === 'piece' ? state.items.find((v) => v.id === down?.id) : undefined
    const pos = ray.ray.intersectPlane(floor, new T.Vector3())
    if (v && pos && state.mode === 'orbit') {
      grab = { p: v, dx: v.x - pos.x, dz: v.z - pos.z }
    }
  }
  function move(e: PointerEvent) {
    const point = fingers.get(e.pointerId)
    if (!point) return
    const dx = e.clientX - point.x,
      dy = e.clientY - point.y
    if (!moved && Math.hypot(dx, dy) < 4) return
    moved = true
    point.x = e.clientX
    point.y = e.clientY
    if (fingers.size >= 2) {
      const n = span()
      if (pinch > 0) zoom = limit((zoom * n) / pinch, 0.42, 3.4)
      pinch = n
      if (panRef && state.mode !== 'inside') {
        const pts = [...fingers.values()]
        const cx = (pts[0]!.x + pts[1]!.x) / 2
        const cy = (pts[0]!.y + pts[1]!.y) / 2
        const scale = (viewDist * 2 * Math.tan((36 * pi) / 360)) / Math.max(1, height)
        const dxC = cx - panRef.x,
          dyC = cy - panRef.y
        panX = limit(panX + (Math.sin(pan) * dyC - Math.cos(pan) * dxC) * scale, -a.width * 0.6, a.width * 0.6)
        panZ = limit(panZ + (Math.cos(pan) * dyC + Math.sin(pan) * dxC) * scale, -(a.depth + a.balcony) * 0.6, (a.depth + a.balcony) * 0.6)
        panRef = { x: cx, y: cy }
      }
    } else if (grab) {
      pointer(e)
      const p = ray.ray.intersectPlane(floor, new T.Vector3())
      if (p) {
        prev = { ...grab.p, x: p.x + grab.dx, z: p.z + grab.dz }
        events.move(prev, false)
      }
    } else {
      const inner = state.mode === 'inside'
      pan += ((inner ? 1 : -1) * dx * 4.4) / width
      tilt = limit(tilt + (dy * 2.7) / height, inner ? -1.26 : 0.02, inner ? 1.24 : 1.53)
    }
    invalidate()
  }
  function up(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return
    fingers.delete(e.pointerId)
    if (fingers.size < 2) panRef = undefined
    if (!fingers.size) {
      if (e.type === 'pointerup' && !moved) events.select(down)
      if (prev) events.move(prev, true)
      grab = undefined
      down = undefined
      prev = undefined
    }
  }
  const wheel = (e: WheelEvent) => {
    e.preventDefault()
    zoom = limit(zoom * Math.exp(-e.deltaY * 0.0015), 0.42, 3.4)
    invalidate()
  }
  const fail = (e: Event) => {
    e.preventDefault()
    events.failed()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  document.addEventListener('visibilitychange', invalidate)
  canvas.addEventListener('pointerdown', start)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('webglcontextlost', fail)
  resize()
  return {
    controls,
    update,
    dispose() {
      stopped = true
      observer.disconnect()
      cancelAnimationFrame(frame)
      canvas.removeEventListener('pointerdown', start)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('webglcontextlost', fail)
      document.removeEventListener('visibilitychange', invalidate)
      labels.replaceChildren()
      outline.dispose()
      day.dispose()
      removeGroup(scene)
      kit.dispose()
      wires.forEach((w) => w.geometry.dispose())
      finish?.dispose()
      renderer.dispose()
    },
  }
}
