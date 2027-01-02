import * as T from 'three'
import { dimensions, noise, type Piece } from '@iesora/shared'
import { canvasMap, mix, pi, type Shapes } from './shapes'

/** A fitted sheet, overhanging duvet, puffed pillows and folded cotton coverlet. */
export function bedding(k: Shapes, g: T.Group, v: Piece, wood: string, swatch: string) {
  const { w, d, h } = dimensions(v)
  const shade = v.finish === 0 ? '#7f9d94' : v.finish === 1 ? '#d4d3ce' : swatch
  const box = k.box.bind(k, g)
  const cotton = k.tint('#faf7f3', 'fabric')
  box(wood, 0, 0.214, 0, w - 0.06, 0.158, d - 0.045, 0.021)
  for (const s of [-1, 1]) {
    box(wood, s * (w / 2 - 0.045), h / 2, -d / 2 + 0.027, 0.043, h, 0.049, 0.01)
  }
  box(wood, 0, h * 0.614, -d * 0.5 + 0.03, w - 0.067, h * 0.58, 0.049, 0.025)
  box(cotton, 0, 0.349, 0.016, w - 0.038, 0.195, d - 0.085, 0.071)
  // Separate parametric fabric meshes keep the folds in the scene from every viewing angle.
  const quilt = (
    key: string,
    sx: number,
    sz: number,
    y: number,
    z: number,
    fall: number,
    material: T.Material,
    isThrow = false,
  ) => {
    const grid = k.shape(key + v.size, () => {
      const mesh = new T.PlaneGeometry(sx, sz, 64, 82).rotateX(-pi * 0.5)
      const pos = mesh.attributes.position!
      const fn = (n: number, soft: number) => Math.log1p(Math.exp(n * soft)) / soft
      const outer = sx / 2 - 0.034,
        lo = sz / 2 - 0.043
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          z = pos.getZ(i),
          u = x / sx,
          v = z / sz
        const side = fn(Math.abs(x) - outer, 47),
          foot = fn(z - lo, 55)
        const fold =
          Math.sin(27 * (z + x * 0.17)) * 0.006 + Math.sin(32 * x + 1.6 * Math.cos(z * 7)) * 0.0043
        const waves =
          Math.cos(16 * x - 10 * z) * 0.007 + Math.sin(18 * z - 3 * x + Math.cos(11 * x)) * 0.006
        const tuck = Math.max(0, 1 - 9 * (0.5 + v))
        const edge = Math.max(0, Math.abs(u) * 2 - 0.64) * 2.8
        const drop = Math.min(1, Math.max(side / 0.035, foot / 0.05))
        const dy =
          fold + waves + 0.012 * Math.cos(8 * x + 6 * z) * edge - 0.027 * Math.sin(13 * x + 6 * z) * tuck
        pos.setXYZ(
          i,
          x + edge * 0.008 * Math.cos(26 * z),
          isThrow ? dy * 0.49 - 0.052 * drop : dy + 0.026 * (1 - u * u * 4) - fall * drop,
          z + 0.012 * Math.sin(11 * x) * tuck,
        )
      }
      mesh.computeVertexNormals()
      return mesh
    })
    const m = k.place(g, grid, material, 0, y, z)
    m.userData.keep = true
  }
  const duvet = k.tint(mix('#f7f7f4', shade, 0.29), 'fabric')
  duvet.side = T.DoubleSide
  box(duvet, 0, 0.467, d * 0.108, w - 0.06, 0.094, d * 0.715, 0.044)
  quilt('duvet', w, d * 0.735, 0.512, d * 0.112, 0.187, duvet)
  const coverlet = k.picture('quilt' + v.finish, () =>
    canvasMap(512, 256, (c) => {
      c.fillStyle = shade
      c.fillRect(0, 0, 512, 256)
      const r = noise(30)
      for (let i = 1; i < 256; i += 5)
        for (let j = (i % 2) * 3; j < 512; j += 6) {
          c.fillStyle = 'rgba(44,41,37,' + (0.16 + r() * 0.42) + ')'
          c.fillRect(j, i, 1.5 + r(), 2.3)
          c.fillStyle = '#fff7e998'
          c.fillRect(j + 2, i + 2, 2.5, 2)
        }
      c.fillStyle = '#fffbea87'
      for (const dy of [6, 13, 238, 247]) c.fillRect(0, dy, 512, 3)
    }),
  )
  coverlet.side = T.DoubleSide
  quilt('throw', w + 0.008, d * 0.257, 0.564, d * 0.293, 0.049, coverlet, true)
  const pillow = k.shape('cotton pillow', () => {
    const geo = new T.BoxGeometry(1, 1, 1, 26, 6, 18)
    const pos = geo.attributes.position!
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i),
        y = pos.getY(i),
        v = pos.getZ(i)
      const t = Math.max(0, (1 - 4 * u * u) * (1 - 4 * v * v))
      const puff = 0.085 + Math.pow(t, 0.37) * 0.91
      const wrinkle = 0.061 * Math.cos(48 * u) * Math.sin(36 * v) * Math.sqrt(1 - t)
      pos.setXYZ(i, u * (1 - 0.29 * v * v), y * (puff + wrinkle), v * (1 - 0.15 * u * u))
    }
    geo.computeVertexNormals()
    return geo
  })
  const n = w >= 1.14 ? 2 : 1
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w * 0.448
    const p = k.place(g, pillow, cotton, x, 0.545, -d * 0.338)
    p.scale.set(Math.min(0.63, (w * 0.87) / n), 0.181, 0.398)
    p.rotation.set(0.255, i % 2 ? 0.12 : -0.085, 0.02)
    const seam = box(duvet, x, 0.52, -d * 0.335, Math.min(0.63, (w * 0.89) / n), 0.009, 0.401, 0.004, false)
    seam.rotation.copy(p.rotation)
  }
}
