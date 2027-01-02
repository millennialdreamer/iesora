import * as T from 'three'
import {
  atCentre,
  defaultCurtain,
  isLamp,
  limit,
  noise,
  solarRay,
  type Apartment,
  type StudioState,
} from '@iesora/shared'
import { mix } from './shapes'

export function kelvin(k: number) {
  return k <= 3000 ? '#ffb66b' : k <= 4000 ? '#ffdaaa' : k <= 5000 ? '#fff2dc' : '#e4eefe'
}
export function weather(a: Apartment, scene: T.Scene, small: boolean) {
  const soft = new T.HemisphereLight('#fff3d8', '#fbdfb3', 1.5)
  const sun = new T.DirectionalLight('#fff3d8', 3)
  sun.castShadow = true
  sun.shadow.normalBias = 0.009
  sun.shadow.bias = -0.000085
  sun.shadow.radius = 2
  const resolution = small ? 1024 : 2048
  sun.shadow.mapSize.set(resolution, resolution)
  const s = Math.hypot(a.width, a.depth, a.height) * 0.55
  Object.assign(sun.shadow.camera, { near: 0.15, far: 6 * s, left: -s, right: s, top: s, bottom: -s })
  sun.shadow.camera.updateProjectionMatrix()
  sun.target.position.set(a.width / 2, 0.91, a.depth / 2)
  scene.add(soft, sun, sun.target)
  const lights = [0, 1, 2, 3].map(() => {
    const l = new T.PointLight(0xffffff, 0, 4.7, 2)
    scene.add(l)
    return l
  })
  const fill = new T.AmbientLight('#ffedc7', 0)
  scene.add(fill)
  // The sky and buildings are at true world depth, so turning or moving changes the window view.
  const sky = new T.Mesh(
    new T.SphereGeometry(65, 42, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        zenith: { value: new T.Color() },
        horizon: { value: new T.Color() },
        direction: { value: new T.Vector3() },
        glare: { value: 0 },
      },
      vertexShader:
        'varying vec3 p; void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 p; uniform vec3 zenith; uniform vec3 horizon; uniform vec3 direction; uniform float glare;
    void main(){vec3 v=normalize(p);float t=pow(max(0.,v.y),.49); vec3 c=mix(horizon,zenith,t);
    float cosAngle=max(0.,dot(v,direction));
    c += vec3(1.,.77,.42)*glare*(2.0*pow(cosAngle,110.)+7.*smoothstep(.9995,.99985,cosAngle));
    gl_FragColor=vec4(c*(1.+1.50*horizon.r),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
    }),
  )
  scene.add(sky)
  const rng = noise(a.seed + 107)
  const dropCount = small ? 440 : 780
  const drops = new T.BufferGeometry()
  const pos = new Float32Array(dropCount * 6)
  const speed = new Float32Array(dropCount)
  for (let i = 0; i < dropCount; i++) {
    const side = i % 4,
      along = rng(),
      away = rng() * 2.6 + 0.16
    const x = side === 0 ? -away : side === 1 ? a.width + away : a.width * along
    const z = side === 2 ? -away : side === 3 ? a.depth + a.balcony + away : a.depth * along
    const y = rng() * 5
    pos.set([x, y, z, x + 0.024, y + 0.15, z + 0.017], i * 6)
    speed[i] = 3 + rng() * 2.2
  }
  const arr = new T.BufferAttribute(pos, 3)
  drops.setAttribute('position', arr)
  const rain = new T.LineSegments(
    drops,
    new T.LineBasicMaterial({ color: '#c0dcf0', transparent: true, opacity: 0.53, depthWrite: false }),
  )
  scene.add(rain)
  const mist = new T.FogExp2('#bdcfe4', 0.04)
  const neutral = new T.Color('#e9e8df')
  const update = (state: StudioState, meshes: Map<number, T.Group>, dark: boolean) => {
    const ray = solarRay(a, state.hour, state.month)
    const day = limit((ray.height + 8) / 18, 0, 1),
      warm = limit(1 - Math.abs(ray.height - 3) / 16, 0, 1)
    const clear = state.weather === 'clear',
      wet = state.weather === 'rain'
    const outside = state.mode !== 'inside'
    const windows = a.walls.filter((w) => w.opening?.kind === 'window')
    const closure =
      windows.reduce((total, w) => {
        const c = state.curtains[w.id] ?? defaultCurtain
        return (
          total +
          c.cover *
            (c.type === 'sheer' ? 0.23 : c.type === 'blackout' ? 1 : c.type === 'linen' ? 0.73 : 0.84)
        )
      }, 0) / Math.max(1, windows.length)
    soft.color.set(clear ? mix('#869bbe', mix('#f3f6ff', '#ffcd9b', warm), day) : '#9ab5cf')
    soft.groundColor.set(clear ? mix('#807266', '#efdac1', day) : '#807e80')
    soft.intensity = (0.32 + day * (wet ? 1.22 : clear ? 1.58 : 1.47)) * (1 - closure * 0.76)
    sun.color.set(mix('#fff1d4', '#ff9444', warm * 0.92))
    sun.intensity =
      clear && a.direction != null && ray.height > 0
        ? limit(ray.height / 6, 0, 1) * (3.17 + 0.87 * warm)
        : 0
    sun.position
      .set(ray.x, ray.y, ray.z)
      .normalize()
      .multiplyScalar(s * 2.8)
      .add(sun.target.position)
    sun.shadow.needsUpdate = true
    sky.visible = !outside
    sky.position.copy(sun.target.position)
    const zenith = clear
      ? mix('#111c37', mix('#70b1e1', '#8089b8', warm), day)
      : mix('#162039', '#7190aa', day)
    const horizon = clear
      ? mix('#233358', mix('#def3ff', '#ff9452', warm), day)
      : mix('#344261', '#c2d5e3', day)
    const uniforms = sky.material.uniforms
    uniforms.zenith!.value.set(zenith)
    uniforms.horizon!.value.set(horizon)
    uniforms.direction!.value.set(ray.x, ray.y, ray.z).normalize()
    uniforms.glare!.value = clear ? limit((ray.height + 2) / 6, 0, 1) : 0
    neutral.set(dark ? '#172927' : mix('#e1e2dd', '#f4eee1', day))
    scene.background = neutral
    mist.color.set(horizon)
    mist.density = wet ? 0.059 : clear ? 0.033 : 0.046
    scene.fog = outside ? null : mist
    rain.visible = wet
    fill.color.set(kelvin(state.kelvin))
    fill.intensity = state.ceiling ? 0.84 * state.power : 0
    const on = state.items.filter((v) => isLamp(v.kind) && v.light !== false)
    const center = atCentre(a.rooms[state.room] ?? a.rooms[0]!)
    on.sort(
      (a, b) => Math.hypot(a.x - center.x, a.z - center.z) - Math.hypot(b.x - center.x, b.z - center.z),
    )
    for (const v of state.items) {
      const g = meshes.get(v.id)
      if (!g?.userData.lit) continue
      const mat: T.MeshStandardMaterial = g.userData.lit
      mat.emissive.set(kelvin(v.kelvin ?? 3000))
      mat.emissiveIntensity = v.light !== false ? (v.power ?? 0.85) * 1.66 : 0
    }
    lights.forEach((l, i) => {
      const lamp = on[i],
        g = lamp ? meshes.get(lamp.id) : undefined
      if (lamp && g) {
        l.position.copy(g.position)
        l.position.y += g.userData.bulbY
        l.color.set(kelvin(lamp.kelvin ?? 3000))
        l.intensity = (lamp.kind === 'lamp' ? 1.16 : 3.31) * (lamp.power ?? 0.85)
        l.distance = lamp.kind === 'lamp' ? 2.65 : 4.85
      } else if (state.ceiling) {
        const r = a.rooms.filter((r) => r.w * r.d > 3)[i - on.length]
        if (!r) {
          l.intensity = 0
          return
        }
        const p = atCentre(r)
        l.position.set(p.x, a.height - 0.22, p.z)
        l.color.set(kelvin(state.kelvin))
        l.intensity = 5.7 * state.power
        l.distance = 6
      } else l.intensity = 0
    })
  }
  return {
    update,
    tick(dt: number) {
      if (!rain.visible) return
      for (let i = 0; i < dropCount; i++) {
        const offset = i * 6 + 1
        const y = pos[offset]! - dt * speed[i]!
        pos[offset] = y < 0 ? y + 5 : y
        pos[offset + 3] = pos[offset]! + 0.155
      }
      arr.needsUpdate = true
    },
    dispose() {
      sun.dispose()
      lights.forEach((l) => l.dispose())
      rain.geometry.dispose()
      rain.material.dispose()
      sky.geometry.dispose()
      sky.material.dispose()
    },
  }
}
