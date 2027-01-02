import * as T from 'three'
import {
  atCentre,
  roomFinish,
  defaultCurtain,
  palette,
  solidRuns,
  wallPoint,
  type Apartment,
  type Drapes,
  type StudioState,
  type Wall,
} from '@iesora/shared'
import { paneMaterial } from './glass'
import { interior } from './interior'
import { balcony, panorama } from './outside'
import { batch, group, mix, pi, Shapes } from './shapes'

const trim = '#d6c2a5',
  white = '#fcf8ef',
  metal = '#7e8d8b'
function fittings(k: Shapes, root: T.Group, a: Apartment) {
  for (const f of a.fixtures) {
    const center = atCentre(f)
    const g = group(root, center.x, 0, center.z)
    if (f.kind === 'column') {
      k.box(g, '#ede7d7', 0, f.h / 2, 0, f.w, f.h, f.d)
      continue
    }
    const { w, d, h } = f,
      box = k.box.bind(k, g),
      oval = k.oval.bind(k, g)
    k.shade(g, 0, 0.017, 0, w * 1.45, d * 1.36)
    if (f.kind === 'counter') {
      const color = a.evidence?.kitchen?.floor ?? '#c8a881'
      const splash = a.evidence?.kitchen?.wall ?? '#d6d9d3'
      const right = f.facing === 3 ? -1 : 1
      box('#a18d75', 0, 0.1, 0, w * 0.92, 0.19, d * 0.98)
      box('#dfc4a2', 0, h / 2, 0, w * 0.97, h - 0.115, d)
      box('#f2ebdc', 0, h - 0.03, 0, w, 0.079, d, 0.025)
      for (let i = 0; i < 4; i++) {
        const z = d * (i / 4 - 0.375)
        box(
          mix('#c8a881', color, 0.62),
          right * (w / 2 - 0.004),
          h / 2,
          z,
          0.024,
          h - 0.18,
          d / 4 - 0.009,
          0.008,
        )
        box(metal, right * (w / 2 + 0.022), h * 0.81, z, 0.025, 0.013, d * 0.093)
      }
      box(mix('#d6d9d3', splash, 0.7), -right * (w / 2 - 0.02), 1.26, 0, 0.044, 0.8, d)
      box(metal, 0, h + 0.014, d * 0.19, w * 0.73, 0.02, d * 0.318, 0.009)
      box('#455356', 0, h + 0.027, d * 0.19, w * 0.63, 0.012, d * 0.278, 0.006)
      k.cyl(g, metal, -right * w * 0.325, h + 0.144, d * 0.192, 0.012, 0.018, 0.29)
      box(metal, -right * w * 0.195, h + 0.29, d * 0.19, w * 0.31, 0.025, 0.029, 0.011)
      box('#353b3b', 0, h + 0.022, -d * 0.22, w * 0.77, 0.029, d * 0.35, 0.012)
      for (const j of [-1, 1])
        k.cyl(g, '#202827', 0, h + 0.044, d * (-0.22 + j * 0.082), 0.092, 0.092, 0.014)
      box(white, -right * w * 0.18, 1.94, d * 0.185, w * 0.57, 0.45, d * 0.6, 0.015)
      for (const j of [-1, 1])
        box(
          mix('#dcc5a4', color, 0.51),
          right * w * 0.117,
          1.94,
          d * (0.188 + j * 0.15),
          0.019,
          0.438,
          d * 0.29,
        )
      box(metal, 0, 1.77, -d * 0.262, w, 0.092, d * 0.395)
      box(metal, -right * w * 0.2, 2, -d * 0.262, w * 0.47, 0.43, d * 0.32)
    } else if (f.kind === 'tub') {
      box('#eceee7', 0, h * 0.5, 0, w, h, d, 0.095)
      box(white, 0, h - 0.031, 0, w, 0.092, d, 0.045)
      box('#bfdbdd', 0, h + 0.01, 0, w - 0.117, 0.025, d - 0.131, 0.012)
      k.cyl(g, metal, 0, h + 0.03, -d * 0.31, 0.023, 0.023, 0.019)
      box(metal, 0, 1.26, -d / 2, 0.018, 1.52, 0.018)
      k.cyl(g, metal, 0, 2, -d / 2 + 0.08, 0.078, 0.078, 0.024).rotation.x = 0.26
      box(metal, 0, 1.98, -d / 2 + 0.033, 0.019, 0.025, 0.13)
    } else if (f.kind === 'wc') {
      k.cyl(g, white, 0, 0.16, 0, 0.156, 0.124, 0.32)
      oval(white, 0, 0.31, 0.038, w, 0.208, d * 0.77)
      oval('#ecece6', 0, h, 0.045, w * 0.902, 0.055, d * 0.73)
      box(white, 0, 0.48, -d * 0.38, w, 0.507, d * 0.24, 0.06)
      k.cyl(g, metal, 0, 0.74, -d * 0.362, 0.028, 0.028, 0.015)
    }
    batch(g)
  }
}
type Panels = {
  pane: ReturnType<typeof paneMaterial>
  curtains: T.Group[]
  rods: T.Group
  id: number
  cloth: T.MeshStandardMaterial
  span: number
  top: number
  sill: number
  horizontal: T.Group
}
function createGlazing(k: Shapes, g: T.Group, w: Wall, center: number, unit: Apartment) {
  const o = w.opening!,
    { sill, top, span } = o,
    y = (sill + top) / 2
  const x = o.at - center,
    z = w.inside * 0.089
  const style = roomFinish(unit, w.a)
  const frame = style?.trim ?? '#8a9392',
    glassSize = top - sill
  const casing = mix('#f5ede1', frame, 0.74)
  const panes = sill < 0.19 ? Math.max(2, style?.panes ?? 2) : (style?.panes ?? 2)
  for (const i of [-1, 1]) {
    k.box(g, frame, x + (i * span) / 2, y, 0, 0.046, glassSize, 0.095)
    k.box(g, frame, x, i > 0 ? top : sill, 0, span + 0.047, 0.05, 0.095)
    k.box(g, metal, x + i * (span / 2 - 0.035), y, 0, 0.013, glassSize - 0.036, 0.053)
    k.box(g, casing, x + i * (span / 2 + 0.033), y, w.inside * 0.047, 0.041, glassSize + 0.095, 0.029)
  }
  for (let i = 1; i < panes; i++) {
    const at = x + span * (i / panes - 0.5)
    k.box(g, metal, at, y, 0, 0.056, glassSize, 0.066)
    k.box(g, frame, at, y, 0.007 * w.inside, 0.042, glassSize, 0.089)
    k.box(g, '#666358', at, y, 0.064 * w.inside, 0.015, 0.127, 0.023, 0.007)
  }
  if (panes === 1) k.box(g, metal, x, sill + 0.039, 0.061 * w.inside, 0.14, 0.019, 0.041, 0.009)
  k.box(g, casing, x, sill - 0.032, w.inside * 0.038, span + 0.125, 0.045, sill > 0.22 ? 0.24 : 0.167)
  k.box(g, casing, x, top + 0.028, w.inside * 0.048, span + 0.125, 0.046, 0.061)
  for (const t of [0, 1])
    k.box(g, metal, x, sill + 0.025, (0.021 + t * 0.026) * w.inside, span, 0.008, 0.007)

  if (style?.heating && w.a === unit.reference && sill > 0.47 && w.axis === 'x') {
    // Keep the low window convector below the sash. Its size is derived from the opening.
    const low = style.heating === 'base',
      width = low ? span * 0.96 : Math.min(0.65, span * 0.53)
    const h = low ? 0.171 : Math.min(0.46, sill - 0.28),
      top = h + 0.14
    const dz = w.inside * 0.113
    k.box(g, '#dddcd5', x, 0.14 + h / 2, dz, width, h, 0.108, 0.006)
    k.box(g, '#4d4b46', x, top - 0.018, dz + w.inside * 0.042, width - 0.049, 0.038, 0.054, 0.004)
    k.box(g, '#faf8ef', x, top + 0.004, dz, width + 0.012, 0.009, 0.105)
    for (let i = -1; i <= 1; i++)
      k.box(
        g,
        '#a19f97',
        x,
        top - 0.018 + i * 0.012,
        dz + w.inside * 0.07,
        width - 0.043,
        0.003,
        0.004,
        0,
        false,
      )
    for (const s of [-1, 1])
      k.box(g, metal, x + s * width * 0.405, 0.165, w.inside * 0.081, 0.032, 0.134, 0.035, 0, false)
  }

  const pane = paneMaterial(k, w, unit)
  const glass = k.place(
    g,
    k.shape('pane', () => new T.PlaneGeometry()),
    pane.mat,
    x,
    y,
    0,
    false,
  )
  glass.scale.set(span, glassSize, 1)
  const rods = group(g, x, 0, z * 1.66)
  k.cyl(rods, casing, 0, top + 0.109, 0, 0.018, 0.018, span + 0.357).rotation.z = pi / 2
  const cloth = k.mat(
    'curtain' + w.id,
    () => new T.MeshStandardMaterial({ color: '#ebddc6', roughness: 1, side: T.DoubleSide }),
  )
  const curtains = [-1, 1].map((sign) => {
    const side = group(rods, sign * (span / 2 + 0.088), sill * 0.6, 0.013)
    const geom = k.shape('drape', () => {
      const fabric = new T.PlaneGeometry(1, 1, 96, 12)
      const pos = fabric.attributes.position!
      for (let j = 0; j < pos.count; j++) {
        const u = pos.getX(j) + 0.5,
          v = pos.getY(j) + 0.5
        pos.setXYZ(
          j,
          u * (1.04 - 0.04 * v),
          v + 0.004 * (1 - v) ** 4 * Math.cos(u * pi * 14),
          Math.cos(u * pi * 14 + 0.24 * Math.sin(u * 15) * (1 - v)) * 0.049 * (1.14 - 0.3 * v),
        )
      }
      fabric.computeVertexNormals()
      return fabric
    })
    const panel = k.place(side, geom, cloth, 0, sill < 0.19 ? 0.032 : 0, 0)
    panel.scale.y = top - sill * 0.6 + 0.083
    side.scale.x = -sign * 0.15
    return side
  })
  const horizontal = group(rods, 0, top + 0.064, 0)
  for (let i = 0; i < 18; i++)
    k.box(horizontal, cloth, 0, -(i + 0.5) / 18, 0, span + 0.11, 0.054, 0.043, 0, false)
  return { pane, curtains, rods, id: w.id, cloth, span, top, sill, horizontal }
}
function dress(p: Panels, c: Drapes) {
  const shade = c.type === 'blind',
    thin = c.type === 'sheer'
  p.horizontal.visible = shade
  p.horizontal.scale.y = (p.top - p.sill + 0.057) * (0.045 + 0.955 * c.cover)
  p.cloth.color.set(
    c.type === 'blackout' ? mix(palette[c.color]!, '#51483f', 0.2) : thin ? '#faf7ef' : palette[c.color]!,
  )
  const update = p.cloth.transparent !== thin
  p.cloth.transparent = thin
  p.cloth.opacity = thin ? 0.38 : 1
  p.cloth.depthWrite = !thin
  if (update) p.cloth.needsUpdate = true
  p.curtains.forEach((side, i) => {
    side.visible = !shade
    side.children[0]!.castShadow = !thin
    side.scale.x = (i === 0 ? 1 : -1) * (0.131 + (p.span / 2 - 0.034) * c.cover)
  })
}
/** Place each wall on its local x axis. The low sill remains visible when the high part is cut away. */
export function buildHouse(k: Shapes, root: T.Group, a: Apartment) {
  const look = interior(k, a)
  const { boards, tiles } = look
  const center = group(root, a.width / 2, 0, a.depth / 2)
  k.box(center, '#9c846c', 0, -0.13, 0, a.width + 0.126, 0.232, a.depth + 0.126, 0.017)
  k.box(center, boards, 0, -0.019, 0, a.width + 0.032, 0.038, a.depth + 0.032, 0, false)
  for (const r of a.rooms.filter((r) => r.kind === 'bath' || r.kind === 'wc')) {
    const c = atCentre(r)
    k.box(root, tiles, c.x, 0.002, c.z, r.w, 0.008, r.d, 0, false)
  }
  // A ceiling occluder also applies in the open cutaway. Sun can only enter through glazing.
  k.box(center, k.ghost, 0, a.height + 0.04, 0, a.width + 0.14, 0.085, a.depth + 0.14)
  const ceiling = k.box(
    center,
    look.ceiling,
    0,
    a.height + 0.04,
    0,
    a.width + 0.115,
    0.084,
    a.depth + 0.115,
    0,
    false,
  )
  const panels: Panels[] = [],
    partitions: {
      wall: Wall
      upper: T.Group
      shadow: T.Group
      cut: T.Group
      curtain?: Panels
      masks: T.Mesh[]
    }[] = []
  for (const wall of a.walls) {
    const mid = (wall.lo + wall.hi) / 2,
      at = wallPoint(wall, mid)
    const line = group(root, at.x, 0, at.z)
    if (wall.axis === 'z') line.rotation.y = -pi / 2
    const upper = group(line),
      shadow = group(line),
      cut = group(line)
    // The local z direction is reversed after rotating a run parallel to world z.
    const inside = (wall.axis === 'z' ? -wall.inside : wall.inside) as 1 | -1
    const o = wall.opening
    const thick = wall.b === undefined ? 0.112 : 0.085
    const span = (from: number, to: number, lo: number, hi: number) => {
      if (hi - lo <= 0.002 || to - from < 0.001) return
      const x = (from + to) / 2 - mid,
        y = (lo + hi) / 2,
        width = to - from + 0.012
      const surface = look.walls(roomFinish(a, wall.a))
      k.box(upper, surface, x, y, 0, width, hi - lo, thick)
      if (wall.b !== undefined) {
        const reverse = look.walls(roomFinish(a, wall.b))
        if (reverse !== surface)
          k.box(upper, reverse, x, y, -inside * (thick * 0.5 + 0.001), width, hi - lo, 0.002, 0, false)
      }
      k.box(shadow, k.ghost, x, y, 0, width, hi - lo, thick)
      if (hi >= a.height - 0.01)
        k.box(upper, '#d9cec0', x, a.height + 0.003, 0, width, 0.025, thick + 0.008, 0, false)
      if (!lo) {
        const tall = wall.b == null ? 0.15 : 0.52
        k.box(cut, '#dfd6c8', x, tall / 2, 0, width, tall, thick + 0.006, 0, false)
        k.box(cut, '#b6a895', x, tall, 0, width, 0.022, thick + 0.009, 0, false)
        for (const side of [-1, 1]) {
          k.box(upper, '#f3eee5', x, 0.048, (side * thick) / 2, width, 0.086, 0.022)
          k.box(upper, '#ded7c9', x, 0.091, (side * thick) / 2, width, 0.008, 0.025)
          k.box(upper, '#faefe1', x, a.height - 0.034, (side * thick) / 2, width, 0.06, 0.029)
          k.box(line, '#b3997d', x, 0.003, side * (thick / 2 + 0.011), width, 0.006, 0.03, 0, false)
        }
      }
    }
    for (const [lo, hi] of solidRuns(wall)) span(lo, hi, 0, a.height)
    const masks: T.Mesh[] = []
    let curtain: Panels | undefined
    if (o) {
      const lo = o.at - o.span / 2,
        hi = o.at + o.span / 2
      span(lo, hi, o.top, a.height)
      span(lo, hi, 0, o.sill)
      if (o.kind === 'window') {
        curtain = createGlazing(k, upper, { ...wall, inside }, mid, a)
        panels.push(curtain)
        for (const sign of [-1, 1])
          masks.push(
            k.box(
              shadow,
              k.ghost,
              o.at - mid + (sign * o.span) / 2,
              (o.top + o.sill) / 2,
              0,
              0.002,
              o.top - o.sill,
              0.022,
            ),
          )
        k.box(line, metal, o.at - mid, 0.021, 0, o.span, 0.044, 0.118)
      } else if (o.kind !== 'passage') {
        for (const t of [lo, hi]) k.box(upper, trim, t - mid, o.top / 2, 0, 0.058, o.top, thick + 0.038)
        k.box(upper, trim, o.at - mid, o.top, 0, o.span + 0.04, 0.056, thick + 0.038)
        k.box(line, trim, o.at - mid, 0.01, 0, o.span, 0.02, 0.142)
        if (o.kind === 'entry') {
          k.box(upper, '#796a58', o.at - mid, o.top / 2, 0, o.span - 0.045, o.top, 0.06)
          k.box(shadow, k.ghost, o.at - mid, o.top / 2, 0, o.span, o.top, 0.06)
          k.box(upper, metal, o.at - mid + 0.236, 0.97, inside * 0.06, 0.154, 0.028, 0.067)
          k.box(line, tiles, o.at - mid, 0.007, inside * 0.467, o.span + 0.19, 0.014, 0.84, 0, false)
        }
      }
    }
    batch(upper)
    upper.userData.wall = wall.id
    line.userData.wall = wall.id
    partitions.push({ wall, upper, shadow, cut, curtain, masks })
  }
  if (a.balcony) balcony(k, root, a)
  for (const plug of a.outlets) {
    const g = group(root, plug.x, plug.y, plug.z)
    g.rotation.y = (plug.facing * pi) / 2
    k.box(g, white, 0, 0, 0, 0.096, 0.143, 0.018, 0.007)
    for (const y of [-0.029, 0.029])
      for (const x of [-0.013, 0.013]) k.box(g, '#49413a', x, y, 0.011, 0.005, 0.018, 0.005, 0, false)
    g.userData.socket = plug.id
  }
  fittings(k, root, a)
  const lights = group(root)
  const disk = k.mat('ceiling-disc', () => new T.MeshStandardMaterial({ color: '#f4f0d9' }))
  for (const r of a.rooms) {
    if (r.w * r.d < 2.5) continue
    const c = atCentre(r)
    k.cyl(lights, white, c.x, a.height - 0.016, c.z, 0.209, 0.207, 0.046, false)
    k.cyl(lights, disk, c.x, a.height - 0.055, c.z, 0.204, 0.174, 0.05, false)
  }
  return {
    tick(time: number) {
      for (const p of panels) p.pane.tick(time)
    },
    present(id: number) {
      return !!partitions[id]?.upper.visible
    },
    update(camera: T.Camera, settings: StudioState, changed: boolean) {
      const inner = settings.mode === 'inside',
        cp = camera.position
      if (changed) look.update(settings)
      ceiling.visible = inner
      lights.visible = inner
      disk.emissive.set(settings.ceiling ? '#ffde9f' : '#000000')
      for (const run of partitions) {
        const { wall: w, upper, shadow } = run
        const outside = (w.axis === 'x' ? cp.z : cp.x) - w.fixed
        const show = inner || (w.b === undefined ? outside * w.inside > -0.025 : false)
        // A cutaway must never create a second imaginary window.
        upper.visible = show
        shadow.visible = !show
        run.cut.visible = !show
        if (changed && run.curtain) {
          const o = w.opening!,
            c = settings.curtains[w.id] ?? defaultCurtain
          run.curtain.rods.visible =
            !roomFinish(a, w.a)?.bare || w.a !== a.reference || settings.curtains[w.id] !== undefined
          for (const [i, m] of run.masks.entries()) {
            const blind = c.type === 'blind'
            m.visible = c.type !== 'sheer' && c.cover > 0.002
            m.scale.x = (o.span * (blind ? 1 : c.cover)) / 2
            m.scale.y = (o.top - o.sill) * (blind ? c.cover : 1)
            m.position.y = o.top - m.scale.y / 2
            m.position.x = o.at - (w.lo + w.hi) / 2 + (i === 0 ? -1 : 1) * (o.span / 2 - m.scale.x / 2)
          }
        }
      }
      for (const node of root.children) {
        if (node.userData.balcony) node.visible = inner || cp.z < a.depth
        if (node.userData.canopy) node.visible = inner
        if (node.userData.socket !== undefined)
          node.visible =
            inner ||
            settings.showSockets ||
            partitions[a.outlets[node.userData.socket]!.wall]!.upper.visible
      }
      if (changed)
        for (const p of panels) {
          p.pane.update(settings)
          dress(p, settings.curtains[p.id] ?? defaultCurtain)
        }
    },
  }
}

export function skyline(k: Shapes, base: T.Object3D, a: Apartment) {
  const g = panorama(k, base, a)
  return g
}
