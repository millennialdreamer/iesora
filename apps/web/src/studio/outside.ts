import * as T from 'three'
import { noise, type Apartment } from '@iesora/shared'
import { batch, canvasMap, group, mix, oak, pi, type Shapes } from './shapes'

/** Sill, expansion gap, drain, rail and an outdoor AC unit sit entirely outside the floor area. */
export function balcony(k: Shapes, root: T.Group, a: Apartment) {
  const u = a.evidence?.balcony
  const w = a.width,
    d = a.balcony
  const b = group(root, w / 2, 0, a.depth)
  const slab = '#c3bbae',
    metal = mix('#6f7776', u?.trim ?? '#494d4d', 0.47)
  const deck = k.picture('terrace', () => {
    const t = oak(65, mix('#c3bbb1', u?.floor ?? '#ada69d', 0.38), true)
    t.repeat.set(w / 2.65, d / 2.65)
    return t
  })
  k.box(b, slab, 0, -0.165, d / 2, w + 0.105, 0.19, d + 0.028)
  k.box(b, deck, 0, -0.063, d / 2, w, 0.026, d, 0, false)
  k.box(b, '#747871', 0, -0.044, d - 0.17, w, 0.017, 0.078)
  for (const off of [-1, 1]) k.box(b, '#a5a69c', 0, -0.039, d - 0.17 + off * 0.045, w, 0.018, 0.012)
  k.box(b, slab, 0, 0.024, d - 0.054, w, 0.17, 0.1)
  k.box(b, metal, 0, 1.078, d - 0.06, w, 0.049, 0.061, 0.008)
  const n = Math.max(2, Math.ceil(w / 1.35))
  for (let i = 0; i <= n; i++) {
    const x = w * (i / n - 0.5)
    k.box(b, metal, x, 0.57, d - 0.06, 0.046, 1, 0.046)
    k.box(b, metal, x, 0.132, d - 0.06, 0.087, 0.06, 0.09, 0.01)
  }
  if (a.rail === 'bars') {
    k.box(b, metal, 0, 0.145, d - 0.06, w, 0.036, 0.036)
    const count = Math.ceil(w / 0.127)
    for (let i = 1; i < count; i++)
      k.box(b, metal, w * (i / count - 0.5), 0.594, d - 0.06, 0.017, 0.917, 0.021)
  } else if (a.rail === 'glass') {
    const glass = k.mat(
      'tinted safety glass',
      () =>
        new T.MeshPhysicalMaterial({
          color: '#87abad',
          transparent: true,
          opacity: 0.46,
          roughness: 0.23,
          depthWrite: false,
        }),
    )
    for (let i = 0; i < n; i++)
      k.box(b, glass, w * ((i + 0.5) / n - 0.5), 0.58, d - 0.06, w / n - 0.05, 0.907, 0.019, 0, false)
  } else {
    k.box(b, '#d8d2c9', 0, 0.49, d - 0.077, w, 0.84, 0.122)
    k.box(b, '#ccc6bb', 0, 0.928, d - 0.077, w, 0.041, 0.157, 0.006)
    for (let i = 1; i < n; i++) k.box(b, '#958e84', w * (i / n - 0.5), 0.49, d - 0.14, 0.009, 0.84, 0.004)
  }
  for (const sign of [-1, 1]) {
    k.box(b, slab, (sign * (w - 0.015)) / 2, 0.49, d * 0.5, 0.091, 1.12, d)
    k.box(b, '#e6e1d9', (sign * (w - 0.015)) / 2, 1.057, d * 0.5, 0.122, 0.041, d)
  }
  // The upstairs slab limits high-angle direct sun. Its invisible twin remains in cutaway shadow maps.
  const canopy = group(root, w / 2, 0, a.depth)
  canopy.userData.canopy = true
  k.box(canopy, '#ccc7c2', 0, a.height + 0.09, d / 2, w, 0.16, d, 0, false)
  k.box(b, k.ghost, 0, a.height + 0.09, d / 2, w, 0.16, d)
  const sign = a.mirrored ? -1 : 1
  k.cyl(b, '#ddd7ca', sign * (w / 2 - 0.135), a.height / 2, d - 0.285, 0.046, 0.046, a.height + 0.04)
  for (const y of [0.22, 1.97]) k.cyl(b, metal, sign * (w / 2 - 0.135), y, d - 0.285, 0.054, 0.054, 0.034)
  const machine = group(b, -sign * (w / 2 - 0.28), 0.012, d * 0.49)
  machine.rotation.y = (sign * pi) / 2
  const wide = Math.min(0.76, d - 0.17)
  k.box(machine, '#e3ded0', 0, 0.286, 0, wide, 0.551, 0.33, 0.023)
  for (const x of [-0.209, 0.209]) k.box(machine, '#8c887f', x, -0.017, 0, 0.07, 0.075, 0.39)
  k.cyl(machine, '#555d59', -0.047, 0.302, 0.16, 0.22, 0.22, 0.027).rotation.x = pi / 2
  for (let i = -10; i <= 10; i++) {
    const p = i * 0.019
    k.box(machine, '#dbd7c9', -0.047, 0.301 + p, 0.181, 2 * Math.sqrt(0.0455 - p * p), 0.009, 0.017)
  }
  k.box(machine, '#8eaaa7', wide * 0.343, 0.46, 0.167, 0.081, 0.038, 0.009)
  batch(machine)
  batch(b)
  b.userData.balcony = true
}

/** Depth-separated urban scenery. Nothing in this view purports to show real neighbouring buildings. */
export function panorama(k: Shapes, base: T.Object3D, a: Apartment) {
  const g = group(base, a.width / 2, 0, a.depth / 2)
  const random = noise(a.seed + 118)
  const ground = -Math.min(54, Math.max(0.93, (a.level - 1) * 2.87 + 1.15))
  const lit = k.mat('citylit', () => new T.MeshBasicMaterial({ color: '#ffe4ae', fog: true }))
  const glass = ['#79919b', '#546778', '#98a6af', '#bbc4c8']
  const wall = ['#c7c9c7', '#c9b7a5', '#a8b3b9', '#ece2d5', '#b39a83']
  for (let i = 0; i < 39; i++) {
    const tower = group(g)
    tower.rotation.y = (i * 2 * pi) / 39
    const w = 3 + random() * 3.1,
      h = 4.4 + Math.floor(random() ** 2 * 7) * 2.86,
      dist = 21 + random() * 13
    const surface = wall[i % wall.length]!
    const roof = ground + h
    k.box(tower, surface, 0, ground + h / 2, dist, w, h, 5)
    k.box(tower, '#ede6d5', 0, roof, dist, w + 0.37, 0.2, 5.36)
    if (i % 2) k.box(tower, '#adb2b1', w * 0.14, roof + 0.59, dist, w * 0.35, 1.15, 2.8)
    if (i % 5 === 0) k.cyl(tower, '#425859', 0, roof + 1.12, dist, 0.047, 0.059, 2.47)
    for (let row = roof - 1.83; row > ground + 0.6; row -= 2.86) {
      for (let j = -1; j <= 1; j++) {
        const x = w * 0.294 * j
        const window = random() > 0.87 ? lit : glass[Math.floor(random() * glass.length)]!
        k.box(tower, window, x, row, dist - 2.51, w * 0.177, 1.47, 0.051)
        k.box(tower, surface, x, row, dist - 2.55, 0.035, 1.47, 0.028)
      }
      if (i % 3) {
        k.box(tower, surface, 0, row - 1.205, dist - 2.86, w, 0.27, 0.89)
        k.box(tower, '#a0a9aa', 0, row - 0.49, dist - 3.27, w, 0.071, 0.08)
        k.box(tower, i % 2 ? '#c5c7ba' : '#79919b', 0, row - 0.921, dist - 3.23, w, 0.4, 0.091)
        for (const x of [-0.46, -0.16, 0.16, 0.46])
          k.box(tower, '#a0a9aa', x * w, row - 0.795, dist - 3.27, 0.05, 0.67, 0.058)
      }
    }
  }
  k.box(g, '#99a193', 0, ground, 0, 95, 0.15, 95)
  // A narrow lane at street level and its frontage help convey the apartment's floor.
  const curb = a.depth * 0.55 + 3.1
  k.box(g, '#61686d', 0, ground + 0.06, curb + 3.1, 36, 0.052, 5.84)
  for (const z of [curb + 0.11, curb + 6]) {
    k.box(g, '#b3b5af', 0, ground + 0.1, z, 36, 0.13, 0.27)
    k.box(g, '#efefe5', 0, ground + 0.09, z + (z > curb + 3 ? -0.43 : 0.43), 36, 0.008, 0.109)
  }
  for (let i = 0; i < 9; i++)
    k.box(g, '#f5eddf', i * 3.52 - 15, ground + 0.09, curb + 3.1, 1.5, 0.009, 0.083)
  for (const side of [-1, 1]) {
    const offset = side * (a.width * 0.5 + 3.7)
    k.cyl(g, '#7f807d', offset, ground + 3.98, curb, 0.091, 0.159, 8)
    for (const y of [6.55, 7.55]) {
      k.box(g, '#53595a', offset, ground + y, curb, 0.094, 0.08, 1.33)
      for (const s of [-1, 1])
        k.cyl(g, '#ced1c7', offset, ground + y + 0.08, curb + s * 0.49, 0.049, 0.04, 0.19)
    }
  }
  // Shallow catenaries continue past the outer poles; keep the centre of the view clear.
  const span = a.width * 0.5 + 3.7
  for (const y of [6.72, 7.72])
    for (const side of [-1, 1])
      for (const section of [-1, 0, 1]) {
        const cable = k.shape('distribution wire', () => {
          const curve = new T.CatmullRomCurve3(
            Array.from({ length: 11 }, (_, n) => {
              const s = n / 5 - 1
              return new T.Vector3(s * span, -0.34 * (1 - s * s), 0)
            }),
          )
          return new T.TubeGeometry(curve, 16, 0.013, 4, false)
        })
        k.place(g, cable, '#515752', span * 2 * section, ground + y, curb + side * 0.49)
      }
  const cubes: T.Mesh[] = []
  g.traverse((o) => {
    if (o instanceof T.Mesh) cubes.push(o)
  })
  for (const o of cubes) g.attach(o)
  batch(g)
  streetTrees(k, g, a, ground)
  g.traverse((o) => {
    o.castShadow = false
    o.receiveShadow = false
  })
  return g
}

/** Branches and leaf clusters sit at individual depths. Two instanced draw calls for a whole street. */
function streetTrees(k: Shapes, g: T.Group, a: Apartment, base: number) {
  const rng = noise(a.seed + 941)
  const count = a.evidence?.room?.trees ? 14 : 8
  if (base < -14) return
  const leafMap = k.texture(
    canvasMap(256, 256, (c) => {
      const twig = (x: number, y: number, dir: number, length: number, generation: number) => {
        const ex = x + Math.cos(dir) * length,
          ey = y + Math.sin(dir) * length
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(ex, ey)
        c.lineWidth = 0.64 + generation * 0.39
        c.strokeStyle = '#6f6645'
        c.stroke()
        if (generation > 0) {
          for (let j = 0; j < 4; j++) {
            const u = j === 3 ? 1 : 0.35 + 0.18 * j + rng() * 0.12
            const tilt = j === 3 ? (rng() - 0.5) * 0.5 : (j % 2 ? -1 : 1) * (0.5 + rng() * 0.81)
            twig(
              x + (ex - x) * u,
              y + (ey - y) * u,
              dir + tilt,
              length * (0.45 + rng() * 0.28),
              generation - 1,
            )
          }
        } else {
          for (let j = 0; j < 13; j++) {
            const turn = dir + (rng() - 0.5) * 4.3
            const bright = 74 + rng() * 74 + (120 - y) * 0.17
            const u = rng() - 0.14
            c.fillStyle = 'rgb(' + bright * 0.88 + ',' + bright * 1.12 + ',' + bright * 0.57 + ')'
            c.beginPath()
            c.ellipse(
              x + (ex - x) * u + Math.cos(turn) * 4,
              y + (ey - y) * u + Math.sin(turn) * 4,
              2.45 + rng() * 4,
              0.96 + rng() * 2.39,
              turn,
              0,
              Math.PI * 2,
            )
            c.fill()
          }
        }
      }
      for (let i = 0; i < 7; i++) twig(128, 153, pi * (1.04 + i * 0.15), 43 + rng() * 15, 2)
    }),
  )
  const leaf = k.mat(
    'summer foliage',
    () =>
      new T.MeshLambertMaterial({
        map: leafMap,
        alphaTest: 0.33,
        side: T.DoubleSide,
        emissiveMap: leafMap,
        emissive: 0x383827,
      }),
  )
  const crown = new T.InstancedMesh(
    k.shape('branch clusters', () => new T.PlaneGeometry(1, 1)),
    leaf,
    count * 54,
  )
  const wood = new T.InstancedMesh(
    k.shape('trunk', () => new T.CylinderGeometry(0.59, 1, 1, 6)),
    k.tint('#615348'),
    count * 16,
  )
  const yAxis = new T.Vector3(0, 1, 0),
    transform = new T.Object3D()
  let branch = 0,
    cluster = 0
  function stem(start: T.Vector3, end: T.Vector3, rad: number) {
    const v = end.clone().sub(start)
    transform.position.lerpVectors(start, end, 0.5)
    transform.scale.set(rad, v.length(), rad)
    transform.quaternion.setFromUnitVectors(yAxis, v.normalize())
    transform.updateMatrix()
    wood.setMatrixAt(branch++, transform.matrix)
  }
  for (let i = 0; i < count; i++) {
    const t = ((i + (0.5 - rng()) * 0.39) * 2 * pi) / count
    const r = a.depth * 0.68 + 6 + rng() * 6
    const h = 3.05 + rng() * 4.92
    const origin = new T.Vector3(Math.sin(t) * r, base, Math.cos(t) * r)
    const top = origin.clone().add(new T.Vector3(0.35 * rng(), h * 0.885, rng() * 0.43 - 0.08))
    stem(origin, top, 0.118)
    for (let j = 0; j < 9; j++) {
      const section = origin.clone().lerp(top, 0.46 + j * 0.061)
      const angle = j * 2.399 + i
      const width = h * (0.12 + rng() * 0.19) * (1 - j * 0.067)
      const tip = section
        .clone()
        .add(new T.Vector3(Math.cos(angle) * width, h * (0.14 + rng() * 0.11), Math.sin(angle) * width))
      stem(section, tip, 0.03 + 0.015 * rng())
      for (let b = 0; b < 6; b++) {
        transform.position.copy(tip)
        transform.position.x += (rng() - 0.5) * h * 0.18
        transform.position.y += (rng() - 0.3) * h * 0.21
        transform.position.z += (rng() - 0.5) * h * 0.18
        const size = (0.28 + rng() * 0.24) * h
        transform.scale.set(size, size * (0.85 + rng() * 0.42), 1)
        transform.rotation.set((rng() - 0.5) * 1.25, t + (rng() - 0.5) * 1.98, rng() * 1.71 - 0.84)
        transform.updateMatrix()
        crown.setMatrixAt(cluster, transform.matrix)
        const hue = 0.59 + j * 0.049 + rng() * 0.36
        crown.setColorAt(cluster++, new T.Color(hue * 0.93, hue, hue * (0.7 + rng() * 0.36)))
      }
    }
  }
  wood.count = branch
  crown.count = cluster
  g.add(wood, crown)
}
