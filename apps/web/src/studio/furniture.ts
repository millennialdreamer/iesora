import * as T from 'three'
import { bedding } from './textiles'
import { dimensions, isLamp, isPrint, palette, type Piece } from '@iesora/shared'
import { batch, canvasMap, group, mix, pi, printMap, type Shapes } from './shapes'

const oak = '#b3865b',
  walnut = '#754f36',
  metal = '#494b47',
  ivory = '#fbf6ec'
export function furniture(kit: Shapes, parent: T.Group, v: Piece, screen = false) {
  const g = group(parent)
  const { w, d, h } = dimensions(v),
    k = v.kind
  const swatch = palette[v.finish]!,
    color = v.finish === 0 ? oak : swatch
  const linen = kit.tint(swatch, 'fabric'),
    wood = v.finish === 1 ? '#fcfaf7' : color
  const box = kit.box.bind(kit, g),
    cylinder = kit.cyl.bind(kit, g),
    oval = kit.oval.bind(kit, g)
  const legs = (height: number, inset = 0.07, r = 0.024, tint = walnut) => {
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        cylinder(tint, i * (w / 2 - inset), height / 2, j * (d / 2 - inset), r * 1.23, r, height)
  }
  if (!isPrint(k) && k !== 'strip' && k !== 'rug') kit.shade(g, 0, 0.002, 0, w * 1.56, d * 1.52)
  const body = v.finish === 1 ? ivory : swatch
  if (k === 'bed') {
    legs(0.25, 0.095, 0.036, wood)
    bedding(kit, g, v, wood, swatch)
  } else if (k === 'desk' || k === 'table') {
    legs(h - 0.037, 0.058, k === 'desk' ? 0.016 : 0.024, k === 'desk' && v.finish !== 1 ? metal : wood)
    box(wood, 0, h - 0.019, 0, w, 0.038, d, 0.01)
    if (k === 'table') {
      box('#355748', -w * 0.13, h + 0.013, 0.054, 0.214, 0.025, 0.149, 0.008).rotation.y = 0.12
      box('#e9debd', -w * 0.136, h + 0.032, 0.054, 0.192, 0.019, 0.146, 0.008).rotation.y = -0.11
      cylinder('#76938b', w * 0.273, h + 0.055, -0.08, 0.045, 0.035, 0.11)
      cylinder('#715345', w * 0.273, h + 0.111, -0.08, 0.037, 0.037, 0.002)
      oval('#76938b', w * 0.273 + 0.041, h + 0.057, -0.08, 0.05, 0.057, 0.014)
    }
    if (k === 'desk') {
      box(wood, 0, h - 0.071, -d * 0.34, w * 0.87, 0.083, 0.027)
      box(mix(wood, walnut, 0.22), w * 0.24, h - 0.097, 0, w * 0.35, 0.095, d * 0.85, 0.012)
      box(metal, w * 0.24, h - 0.1, d * 0.43, w * 0.11, 0.014, 0.015, 0.006)
      if (screen) {
        const width = Math.min(w * 0.5, 0.53)
        box(metal, -0.11, h + 0.016, -0.13, 0.19, 0.021, 0.15, 0.008)
        box(metal, -0.11, h + 0.128, -0.15, 0.042, 0.228, 0.031)
        box('#363835', -0.11, h + 0.347, -0.152, width, 0.308, 0.033, 0.009)
        box('#26333f', -0.11, h + 0.352, -0.132, width - 0.019, 0.276, 0.01)
        box('#dedbd3', -0.105, h + 0.017, 0.089, 0.324, 0.018, 0.113, 0.007)
        for (let row = 0; row < 5; row++)
          box('#aeaca8', -0.105, h + 0.028, 0.046 + row * 0.02, 0.3, 0.003, 0.005)
      } else {
        // Notebook and pencil, kept clear of the lamp on the opposite side.
        box('#4a6a61', -w * 0.16, h + 0.012, -d * 0.04, 0.216, 0.022, 0.269, 0.008).rotation.y = -0.18
        box('#e3b048', -w * 0.112, h + 0.028, -d * 0.06, 0.009, 0.009, 0.176).rotation.y = 0.37
      }
    }
  } else if (k === 'chair') {
    legs(0.415, 0.055, 0.012, v.finish === 1 ? ivory : walnut)
    box(linen, 0, 0.405, 0, w, 0.076, d, 0.037)
    if (h > 0.57) {
      for (const i of [-1, 1])
        box(
          v.finish === 1 ? ivory : walnut,
          i * w * 0.412,
          (h + 0.36) / 2,
          -d * 0.41,
          0.018,
          h - 0.36,
          0.021,
          0.008,
        )
      box(wood, 0, h - 0.09, -d * 0.419, w, 0.18, 0.026, 0.012).rotation.x = -0.065
      if (v.finish === 1)
        for (let i = -5; i <= 5; i++)
          for (let j = -1; j <= 1; j++)
            box(
              '#c2bbae',
              i * 0.029,
              h - 0.09 + j * 0.029,
              -d * 0.419 + 0.014,
              0.011,
              0.014,
              0.003,
              0,
              false,
            )
    }
  } else if (k === 'sofa') {
    legs(0.18, 0.098, 0.035)
    box(linen, 0, 0.21, 0, w, 0.213, d, 0.092)
    box(linen, 0, h * 0.61, -d * 0.394, w, h * 0.78, d * 0.21, 0.083)
    for (const i of [-1, 1])
      box(linen, i * (w / 2 - 0.073), h * 0.46, 0.015, 0.146, h * 0.63, d - 0.04, 0.065)
    const n = w < 1 ? 1 : w > 1.77 ? 3 : 2
    const lighter = kit.tint(mix(swatch, ivory, 0.12), 'fabric')
    for (let i = 0; i < n; i++) {
      const span = (w - 0.28) / n,
        x = (i - (n - 1) / 2) * span
      box(lighter, x, 0.342, d * 0.113, span - 0.012, 0.16, d * 0.753, 0.072)
      box(lighter, x, h * 0.73, -d * 0.238, span - 0.01, h * 0.49, 0.186, 0.086).rotation.x = -0.21
    }
    const pillow = box(
      kit.tint('#eecda3', 'fabric'),
      -(w - 0.63) * 0.5,
      0.549,
      -0.006,
      0.311,
      0.321,
      0.136,
      0.061,
    )
    pillow.rotation.set(-0.23, 0.31, -0.23)
    if (w > 1.25)
      box(
        kit.tint('#ce7955', 'fabric'),
        (w - 0.652) * 0.5,
        0.512,
        0.046,
        0.32,
        0.24,
        0.133,
        0.065,
      ).rotation.set(-0.18, -0.3, 0.15)
  } else if (k === 'rug') {
    box(linen, 0, h / 2, 0, w, h, d, 0.005, false)
    for (let i = 0; i < 3; i++) {
      const a = w / 2 - 0.04 - i * 0.019,
        b = d / 2 - 0.04 - i * 0.019
      for (const s of [-1, 1]) {
        const trim = i === 1 ? ivory : mix(swatch, walnut, 0.35)
        box(trim, 0, h + 0.002, s * b, 2 * a, 0.002, 0.008, 0, false)
        box(trim, s * a, h + 0.002, 0, 0.008, 0.002, 2 * b, 0, false)
      }
    }
    for (let i = 0; i < 9; i++)
      box(
        mix(swatch, ivory, 0.35),
        (i - 4) * w * 0.081,
        h + 0.001,
        0,
        0.033,
        0.001,
        0.033,
        0,
        false,
      ).rotation.y = pi / 4
  } else if (k === 'fridge' || k === 'washer') {
    const white = kit.tint(body, 'metal')
    box(white, 0, h * 0.5, 0, w, h, d - 0.043, 0.036)
    if (k === 'fridge') {
      const split = h * 0.334
      box(white, 0, split / 2, d / 2 - 0.022, w - 0.006, split - 0.015, 0.045, 0.017)
      box(white, 0, (h + split) / 2, d / 2 - 0.022, w - 0.006, h - split - 0.01, 0.045, 0.017)
      box('#505653', 0, split, d / 2 - 0.012, w - 0.048, 0.012, 0.014)
      box('#99a29f', -w * 0.31, h - 0.08, d / 2 + 0.002, 0.09, 0.023, 0.006)
    } else {
      cylinder('#565c5b', 0, h * 0.48, d * 0.46, w * 0.34, w * 0.34, 0.055).rotation.x = pi / 2
      cylinder('#23323d', 0, h * 0.48, d * 0.49, w * 0.271, w * 0.271, 0.04).rotation.x = pi / 2
      box('#4a5353', w * 0.22, h * 0.88, d / 2 - 0.012, w * 0.4, 0.084, 0.04, 0.012)
      cylinder('#c0c7c9', -w * 0.26, h * 0.88, d / 2 - 0.02, 0.044, 0.044, 0.04).rotation.x = pi / 2
    }
  } else if (k === 'shelf' || k === 'nightstand' || k === 'cabinet') {
    box(mix(wood, walnut, 0.42), 0, h / 2, -d / 2 + 0.015, w, h, 0.03)
    for (const s of [-1, 1]) box(wood, s * (w / 2 - 0.016), h / 2, 0, 0.032, h, d)
    for (const y of [0.049, h - 0.02]) box(wood, 0, y, 0, w, 0.04, d)
    if (k === 'shelf') {
      const n = Math.floor(h / 0.3)
      for (let i = 0; i < n; i++) {
        box(wood, 0, (i * h) / n + 0.065, 0, w, 0.029, d)
        for (let j = 0; j < (i % 2 ? 4 : 6); j++) {
          const high = 0.12 + 0.023 * ((j + i) % 5)
          box(
            ['#d2b390', '#446a5a', '#c88965', '#85989d'][(i + j) % 4]!,
            (i % 2 ? -1 : 1) * (w / 2 - 0.082 - j * 0.046),
            (i * h) / n + high / 2 + 0.079,
            -0.012,
            0.04,
            high,
            0.156,
          )
        }
      }
    } else
      for (const s of [-1, 1]) {
        const x = k === 'cabinet' ? s * w * 0.244 : 0,
          y = k === 'cabinet' ? h / 2 : h * (0.51 + s * 0.217)
        box(
          wood,
          x,
          y,
          d / 2 - 0.013,
          k === 'cabinet' ? w * 0.476 : w - 0.05,
          k === 'cabinet' ? h - 0.115 : h * 0.41,
          0.04,
          0.012,
        )
        box(
          metal,
          x === 0 ? 0 : s * 0.039,
          y,
          d / 2 + 0.02,
          x === 0 ? 0.121 : 0.014,
          x === 0 ? 0.016 : 0.118,
          0.03,
          0.006,
        )
      }
  } else if (k === 'plant') {
    cylinder('#bf7753', 0, h * 0.143, 0, w * 0.306, w * 0.231, h * 0.263)
    cylinder('#de9772', 0, h * 0.278, 0, w * 0.327, w * 0.326, h * 0.041)
    cylinder('#614633', 0, h * 0.293, 0, w * 0.281, w * 0.281, 0.012)
    const leaf = kit.shape('rubber-plant', () => {
      const blade = new T.PlaneGeometry(1, 1, 8, 14)
      const pos = blade.attributes.position!
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j) * 2,
          t = pos.getY(j) + 0.5
        const half = (0.014 + 0.53 * Math.pow(Math.max(0, Math.sin(t * pi)), 0.74)) * (1 - 0.18 * t)
        pos.setXYZ(j, x * half, t, 0.17 * t * t - 0.13 * Math.abs(x) * Math.sin(t * pi))
      }
      blade.computeVertexNormals()
      return blade
    })
    const surface = kit.picture('leaf ribs', () =>
      canvasMap(96, 160, (c) => {
        const fill = c.createLinearGradient(0, 0, 96, 0)
        for (const [f, col] of [
          [0, '#497948'],
          [0.36, '#314f39'],
          [0.53, '#52844b'],
          [1, '#759659'],
        ] as const)
          fill.addColorStop(f, col)
        c.fillStyle = fill
        c.fillRect(0, 0, 96, 160)
        c.lineWidth = 1.1
        for (let n = 0; n < 16; n++)
          for (const side of [-1, 1]) {
            c.strokeStyle = '#f8edaf2e'
            c.beginPath()
            c.moveTo(48, n * 11 + 8)
            c.quadraticCurveTo(48 + 24 * side, n * 11 - 1, 48 + 48 * side, n * 11 - 22)
            c.stroke()
          }
        c.fillStyle = '#cedc967f'
        c.fillRect(47, 0, 2, 160)
      }),
    ) as T.MeshStandardMaterial
    surface.side = T.DoubleSide
    surface.roughness = 0.41
    for (let stem = 0; stem < 3; stem++) {
      const angle = stem * 2.094
      const stemHeight = h * (0.6 - stem * 0.103)
      const lean = 0.06 + stem * 0.14
      const stalk = cylinder(
        '#637351',
        (Math.cos(angle) * stemHeight * lean) / 2,
        h * 0.299 + stemHeight / 2,
        (Math.sin(angle) * stemHeight * lean) / 2,
        0.004,
        0.009,
        stemHeight * 1.05,
      )
      stalk.rotation.set(lean * Math.sin(angle), 0, -lean * Math.cos(angle))
      for (let i = 0; i < 9; i++) {
        const turn = i * 2.399 + angle,
          t = 0.09 + i * 0.105
        const branch = kit.place(
          g,
          leaf,
          surface,
          Math.cos(angle) * stemHeight * t * lean,
          h * 0.295 + stemHeight * t,
          Math.sin(angle) * stemHeight * t * lean,
        )
        branch.scale.set(w * 0.225, h * (0.159 + 0.03 * (i % 3)), w * 0.238)
        branch.rotation.set(1.69 - i * 0.143, turn, 0.19, 'YXZ')
      }
    }
  } else if (k === 'television') {
    box(metal, 0, h * 0.55, 0, w, h * 0.9, d * 0.19, 0.014)
    box('#28393d', 0, h * 0.55, d * 0.106, w - 0.025, h * 0.9 - 0.025, 0.006)
    for (const n of [-1, 1]) box(metal, n * w * 0.34, h * 0.069, 0, w * 0.031, h * 0.138, d)
  } else if (isPrint(k)) {
    box(k === 'poster' ? ivory : color, 0, h / 2, 0, w, h, d, 0.005)
    const picture =
      k === 'mirror'
        ? kit.tint('#a2bbc0', 'metal')
        : kit.picture('art' + k + v.finish, () => printMap(v.finish + 12, color))
    box(picture, 0, h / 2, d / 2, w - 0.038, h - 0.037, 0.004)
  } else if (k === 'strip') {
    box(body, 0, h / 2, 0, w, h, d, 0.013)
    for (let i = 0; i < v.size + 3; i++)
      for (const sign of [-1, 1])
        box(
          '#484541',
          w / 2 - 0.039 - i * 0.052 + sign * 0.008,
          h + 0.001,
          0,
          0.004,
          0.002,
          0.019,
          0,
          false,
        )
    box('#d68236', -w / 2 + 0.023, h + 0.001, 0, 0.022, 0.002, 0.022, 0.001, false)
  } else if (isLamp(k)) {
    cylinder(metal, 0, 0.016, 0, w * 0.32, w * 0.41, 0.032)
    cylinder(v.finish === 6 ? '#b69156' : metal, 0, h * 0.41, 0, 0.008, 0.011, h * 0.78)
    const lit = kit.mat(
      'lamp-shade' + v.id + '-' + v.finish,
      () => new T.MeshStandardMaterial({ color: body, roughness: 0.79, side: T.DoubleSide }),
    )
    const shade = cylinder(lit, 0, h - w * 0.36, 0, w * 0.3, w * 0.5, w * 0.72, false)
    shade.userData.keep = true
    oval(lit, 0, h - w * 0.73, 0, w * 0.62, w * 0.14, w * 0.62, false)
    for (const sign of [-1, 1]) {
      const radius = w * (sign === 1 ? 0.3 : 0.5)
      const thread = kit.shape('shadeCord' + radius, () => new T.TorusGeometry(radius, 0.0018, 5, 38))
      kit.place(g, thread, '#caa56d', 0, h - w * 0.36 + sign * w * 0.36, 0, false).rotation.x = pi / 2
    }
    g.userData.lit = lit
    g.userData.bulbY = h - w * 0.8
  }
  batch(g)
  g.userData.piece = v.id
  return g
}
