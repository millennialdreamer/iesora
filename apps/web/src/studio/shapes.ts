import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { noise } from '@iesora/shared'

export type Pigment = string | T.Material
export const pi = Math.PI
export function mix(a: string, b: string, n: number) {
  return '#' + new T.Color(a).lerp(new T.Color(b), n).getHexString()
}
export function canvasMap(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const c = el.getContext('2d')!
  draw(c)
  const tex = new T.CanvasTexture(el)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

export function oak(seed: number, color: string, stone = false, parquet = false) {
  const rnd = noise(seed)
  const map = canvasMap(768, 768, (c) => {
    c.fillStyle = color
    c.fillRect(0, 0, 768, 768)
    const pitch = stone ? 96 : 32
    for (let y = 0; y < 768; y += pitch) {
      const offset = stone || parquet ? 0 : Math.floor(rnd() * 260)
      for (let x = -offset; x < 768; x += stone || parquet ? 96 : 384) {
        const len = stone || parquet ? 96 : 384
        c.fillStyle = rnd() > 0.5 ? 'rgba(255,252,238,0.09)' : 'rgba(113,65,28,0.05)'
        c.fillRect(x, y, len, pitch)
        c.strokeStyle = stone ? '#928f7e65' : '#6443304c'
        c.lineWidth = 0.93
        c.strokeRect(x, y, len, pitch)
        if (stone) continue
        const knot = rnd() * 0.82 * len + x,
          heart = y + pitch * rnd()
        if (!parquet && rnd() < 0.48) {
          for (let i = 1; i <= 8; i++) {
            c.strokeStyle = '#68462814'
            c.lineWidth = 0.68
            c.beginPath()
            c.ellipse(knot, heart, i * 2.13, i * 0.63, 0, 0, 2 * pi)
            c.stroke()
          }
        }
        c.lineWidth = 0.62
        for (let i = 1; i < 63; i++) {
          c.strokeStyle = i % 3 ? 'rgba(94,46,14,.065)' : 'rgba(255,255,234,.19)'
          const yy = y + pitch * rnd()
          c.beginPath()
          c.moveTo(x, yy)
          c.bezierCurveTo(
            x + len * 0.19,
            yy + (rnd() - 0.5) * 10,
            x + len * 0.58,
            yy + (rnd() - 0.5) * 18,
            x + len,
            yy + (rnd() - 0.5) * 2,
          )
          c.stroke()
        }
      }
    }
  })
  return map
}

export function printMap(n: number, color: string) {
  const rnd = noise(n + 19)
  return canvasMap(240, 320, (c) => {
    c.fillStyle = '#f1e8d8'
    c.fillRect(0, 0, 240, 320)
    c.fillStyle = '#edb366'
    c.beginPath()
    c.arc(110 + 35 * rnd(), 95, 43, 0, 2 * pi)
    c.fill()
    for (let i = 0; i < 4; i++) {
      const y = 145 + i * 28
      c.fillStyle = [mix(color, '#e6cead', 0.58), color, '#497264', '#24473e'][i]!
      c.beginPath()
      c.moveTo(14, 300)
      c.lineTo(14, y)
      c.bezierCurveTo(90, y - 110 * rnd(), 149, y + 98 * rnd(), 226, y - 64 * rnd())
      c.lineTo(226, 300)
      c.fill()
    }
    c.strokeStyle = '#e8dcb8'
    c.lineWidth = 2
    for (let i = 0; i < 6; i++) {
      c.beginPath()
      c.moveTo(67 + i * 7, 273)
      c.lineTo(159 - i * 8, 273)
      c.stroke()
      c.translate(0, -6)
    }
  })
}

export function woven() {
  const r = noise(84)
  return canvasMap(512, 512, (c) => {
    c.fillStyle = '#fffefa'
    c.fillRect(0, 0, 512, 512)
    c.fillStyle = '#968b7330'
    for (let i = 0; i < 512; i += 4) {
      c.fillRect(i, 0, 2, 512)
      c.fillRect(0, i, 512, 2)
    }
    for (let i = 0; i < 12000; i++) c.fillRect(r() * 512, r() * 512, 1 + r() * 3, 0.92)
  })
}

export function contactMap() {
  return canvasMap(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 12, 64, 64, 64)
    g.addColorStop(0, '#2e1e14a3')
    g.addColorStop(0.55, '#30211658')
    g.addColorStop(1, '#38241500')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const o = new T.Group()
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
/** Objects that share a material can share a draw call. Never merge across selectable roots. */
export function batch(root: T.Group) {
  const batches = new Map<T.Material, T.Mesh[]>()
  for (const child of [...root.children]) {
    if (
      !(child instanceof T.Mesh) ||
      child.material.transparent ||
      child.userData.keep ||
      !child.castShadow ||
      Array.isArray(child.material)
    )
      continue
    const list = batches.get(child.material) ?? []
    list.push(child)
    batches.set(child.material, list)
  }
  for (const [mat, meshes] of batches) {
    if (meshes.length < 3) continue
    const pieces = meshes.map((m) => {
      m.updateMatrix()
      return (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix)
    })
    const whole = mergeGeometries(pieces)
    pieces.forEach((g) => g.dispose())
    if (!whole) continue
    root.remove(...meshes)
    const mesh = new T.Mesh(whole, mat)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData.merged = true
    root.add(mesh)
  }
}
export function removeGroup(o: T.Object3D) {
  o.traverse((child) => {
    if (child instanceof T.InstancedMesh) child.dispose()
    if (child instanceof T.Mesh && child.userData.merged) child.geometry.dispose()
    if (child instanceof T.Light && 'dispose' in child) child.dispose()
  })
  o.removeFromParent()
}

export class Shapes {
  readonly materials = new Map<string, T.Material>()
  private readonly geometry = new Map<string, T.BufferGeometry>()
  readonly shadow = new T.MeshBasicMaterial({
    map: contactMap(),
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  readonly ghost = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide })
  private readonly fabric = woven()
  private readonly textures = new Set<T.Texture>()
  constructor() {
    this.materials.set('shade', this.shadow)
    this.materials.set('ghost', this.ghost)
    this.textures.add(this.shadow.map!)
    this.textures.add(this.fabric)
  }
  shape(key: string, make: () => T.BufferGeometry) {
    if (!this.geometry.has(key)) this.geometry.set(key, make())
    return this.geometry.get(key)!
  }
  tint(color: string, kind: 'fabric' | 'metal' | 'matte' = 'matte') {
    const key = kind + color
    if (!this.materials.has(key))
      this.materials.set(
        key,
        new T.MeshStandardMaterial({
          color,
          roughness: kind === 'metal' ? 0.39 : 0.86,
          metalness: kind === 'metal' ? 0.24 : 0,
          map: kind === 'fabric' ? this.fabric : null,
        }),
      )
    return this.materials.get(key)!
  }
  texture(t: T.Texture) {
    this.textures.add(t)
    return t
  }
  picture(key: string, texture: () => T.Texture) {
    if (!this.materials.has(key)) {
      const map = texture()
      this.textures.add(map)
      this.materials.set(key, new T.MeshStandardMaterial({ map, roughness: 0.86 }))
    }
    return this.materials.get(key)!
  }
  mat<TMaterial extends T.Material>(key: string, make: () => TMaterial): TMaterial {
    if (!this.materials.has(key)) this.materials.set(key, make())
    return this.materials.get(key)! as TMaterial
  }
  place(g: T.Object3D, geom: T.BufferGeometry, mat: Pigment, x: number, y: number, z: number, cast = true) {
    const o = new T.Mesh(geom, typeof mat === 'string' ? this.tint(mat) : mat)
    o.position.set(x, y, z)
    o.castShadow = cast
    o.receiveShadow = mat !== this.ghost && mat !== this.shadow
    g.add(o)
    return o
  }
  box(
    g: T.Object3D,
    mat: Pigment,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    cast = true,
  ) {
    const geom =
      r > 0
        ? this.shape(
            ['soft', w, h, d, r].join(','),
            () => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)),
          )
        : this.shape('box', () => new T.BoxGeometry())
    const m = this.place(g, geom, mat, x, y, z, cast)
    if (!r) m.scale.set(w, h, d)
    return m
  }
  cyl(
    g: T.Object3D,
    mat: Pigment,
    x: number,
    y: number,
    z: number,
    top: number,
    base: number,
    h: number,
    cast = true,
  ) {
    const geom = this.shape('tube' + top / base, () => new T.CylinderGeometry(top / base, 1, 1, 20))
    const m = this.place(g, geom, mat, x, y, z, cast)
    m.scale.set(base, h, base)
    return m
  }
  oval(
    g: T.Object3D,
    mat: Pigment,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    cast = true,
  ) {
    const m = this.place(
      g,
      this.shape('oval', () => new T.SphereGeometry(1, 16, 10)),
      mat,
      x,
      y,
      z,
      cast,
    )
    m.scale.set(w / 2, h / 2, d / 2)
    return m
  }
  shade(g: T.Object3D, x: number, y: number, z: number, w: number, d: number) {
    const m = this.place(
      g,
      this.shape('contact', () => new T.PlaneGeometry()),
      this.shadow,
      x,
      y,
      z,
      false,
    )
    m.rotation.x = -pi / 2
    m.scale.set(w, d, 1)
    m.renderOrder = 1
    return m
  }
  dispose() {
    this.textures.forEach((t) => t.dispose())
    this.materials.forEach((m) => m.dispose())
    this.geometry.forEach((g) => g.dispose())
  }
}
