import * as T from 'three'
import {
  defaultCurtain,
  limit,
  noise,
  solarRay,
  solidRuns,
  wallPoint,
  type Apartment,
  type Finish,
  type StudioState,
} from '@iesora/shared'
import { canvasMap, mix, oak, type Shapes } from './shapes'

/** Tileable fine relief for wall coverings and non-directional balcony tiles. */
export function paperTexture(seed: number, tone: string, type: Finish['paper']) {
  const random = noise(seed + 711)
  return canvasMap(512, 512, (c) => {
    c.fillStyle = tone
    c.fillRect(0, 0, 512, 512)
    const material = c.getImageData(0, 0, 512, 512)
    const data = material.data
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        const grain =
          (random() + random() - 1) *
          { cross: 14, stone: 14, stripe: 8, linen: 18, smooth: 6 }[type ?? 'cross']
        const fabric =
          type === 'cross'
            ? Math.sin(x * Math.PI * 0.5) * 2 + Math.cos(y * Math.PI * 0.5) * 3
            : type === 'linen'
              ? Math.sin(x * Math.PI * 0.25) * 3 + Math.cos(y * Math.PI * 0.5) * 4
              : type === 'stripe'
                ? 2 + Math.sin((x * Math.PI) / 8) * 5 + (x % 128 < 18 ? -8 : 0)
                : type === 'stone'
                  ? Math.sin(y * 0.037 + Math.sin(x * 0.049)) * 5 +
                    Math.cos(x * 0.023 + Math.cos(y * 0.112)) * 4
                  : 0
        for (let j = 0; j < 3; j++) {
          const p = (y * 512 + x) * 4 + j
          data[p] = data[p]! + grain + fabric
        }
      }
    c.putImageData(material, 0, 0)
    if (type === 'stone') {
      c.fillStyle = '#574f421e'
      for (let i = 0; i < 360; i++) {
        c.beginPath()
        c.arc(random() * 512, random() * 512, random() * 1.38, 0, Math.PI * 2)
        c.fill()
      }
    }
  })
}
// Bake a soft contact gradient along the solid parts of each partition, including door reveals.
// A separate red and green channel keeps perpendicular corners in the simulation when a wall is cut away.
function wallOcclusion(a: Apartment) {
  const map = canvasMap(512, 512, (c) => {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, 512, 512)
    c.scale(512 / a.width, 512 / a.depth)
    c.globalCompositeOperation = 'multiply'
    for (const w of a.walls) {
      const runs = w.opening?.kind === 'window' ? [[w.lo, w.hi] as const] : solidRuns(w)
      for (const [l, h] of runs) {
        if (h - l <= 0.001) continue
        c.save()
        if (w.axis === 'z') c.transform(0, 1, 1, 0, 0, 0)
        const b = w.fixed
        const g = c.createLinearGradient(0, b - 0.59, 0, b + 0.59)
        for (const [x, shade] of [
          [0, 255],
          [0.24, 241],
          [0.39, 201],
          [0.47, 99],
          [0.53, 99],
          [0.61, 201],
          [0.76, 241],
          [1, 255],
        ] as const)
          g.addColorStop(x, w.axis === 'x' ? 'rgb(' + shade + ',255,255)' : 'rgb(255,' + shade + ',255)')
        c.fillStyle = g
        c.fillRect(l, b - 0.59, h - l, 1.18)
        c.restore()
      }
    }
  })
  map.colorSpace = T.NoColorSpace
  map.flipY = false
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping
  return map
}
export function interior(k: Shapes, a: Apartment) {
  const glass = a.walls.filter((w) => w.opening?.kind === 'window').slice(0, 6)
  const panels = Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0))
  const heights = Array.from({ length: 6 }, () => new T.Vector2())
  const light = { value: 1 }
  const occlusion = k.texture(wallOcclusion(a))
  const size = new T.Vector3(a.width, a.height, a.depth)
  const color = new T.Color()
  function surface(
    key: string,
    texture: () => T.Texture,
    role: 'plaster' | 'floor' | 'tile' | 'ceiling',
    pitch: number,
  ) {
    const mat = k.picture(key, texture) as T.MeshStandardMaterial
    if (mat.userData.prepared) return mat
    mat.userData.prepared = true
    const wall = role === 'plaster',
      floor = role === 'floor',
      upper = role === 'ceiling'
    mat.roughness = wall || upper ? 0.93 : floor ? 0.46 : 0.65
    mat.customProgramCacheKey = () => role + '/' + pitch
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        apartmentSpan: { value: size },
        aperture: { value: panels },
        sills: { value: heights },
        edgeAO: { value: occlusion },
        skyLevel: light,
        skyTint: { value: color },
      })
      shader.vertexShader =
        'varying vec3 vRoom; varying vec3 vNormalW;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
        vRoom=(modelMatrix * vec4(transformed,1.)).xyz;
        vNormalW=normalize(mat3(modelMatrix)*normal);
        vMapUv=${wall ? 'vec2(dot(abs(vNormalW.zx),vRoom.xz),vRoom.y)' : 'vRoom.xz'}/${pitch.toFixed(3)};`,
        )
      shader.fragmentShader =
        `varying vec3 vRoom;varying vec3 vNormalW;
        uniform vec3 apartmentSpan; uniform vec4 aperture[6]; uniform vec2 sills[6];
        uniform sampler2D edgeAO; uniform float skyLevel; uniform vec3 skyTint;
        ` +
        shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
        vec2 seam=texture2D(edgeAO,vRoom.xz/apartmentSpan.xz).rg;
        float occlusion=${wall ? 'dot(abs(vNormalW.xz),seam)' : 'seam.x*seam.y'};
        float ambient=0.0;
        float glint=0.0;
        vec3 reflectedRay=normalize(vRoom-cameraPosition);
        reflectedRay.y=-reflectedRay.y;
        for(int id=0;id<6;id++){
          vec4 pane=aperture[id];
          if(pane.w<=.001)continue;
          vec2 delta=pane.xy-vRoom.xz;
          if(pane.z<0.)delta=delta.yx;
          float halfSpan=abs(pane.z);
          float area=halfSpan*(sills[id].y-sills[id].x);
          vec2 diff=vec2(max(0.,abs(delta.x)-halfSpan),delta.y);
          ambient+=pane.w*min(.96,area/(area*.91+.33+dot(diff,diff)));
          ${
            floor
              ? `vec2 dir=pane.z<0.?reflectedRay.zx:reflectedRay.xz;
          if(delta.y*dir.y>.0001){
            float t=delta.y/dir.y;
            float y=vRoom.y+reflectedRay.y*t;
            float x=abs(dir.x*t-delta.x);
            float blur=.13+min(.39,t*.118);
            float visible=(1.-smoothstep(halfSpan-blur,halfSpan+blur,x))*smoothstep(sills[id].x-blur,sills[id].x+blur,y)
                *(1.-smoothstep(sills[id].y-blur,sills[id].y+blur,y));
            glint+=visible*pane.w*.27*(1.-clamp(abs(reflectedRay.y),0.,1.));
          }`
              : ''
          }
        }
        float horizon=min(abs(vRoom.y),abs(apartmentSpan.y-vRoom.y));
        occlusion=${wall ? 'mix(.52,1.,occlusion)*(.65+.35*smoothstep(0.,.29,horizon))' : 'mix(.21,1.,occlusion)'};
        reflectedLight.indirectDiffuse*=occlusion*(1.+skyLevel*(min(1.3,ambient)*${upper ? '1.55' : '1.35'}-.42));
        reflectedLight.directDiffuse*=mix(.64,1.,occlusion);
        reflectedLight.indirectSpecular+=glint*skyTint;
        `,
        )
    }
    return mat
  }
  const main = a.evidence?.room
  const tone = mix('#d5b791', main?.floor ?? '#cc9861', 0.85)
  const boards = surface(
    'oak',
    () => oak(a.seed, tone, main?.grain === 'stone', main?.grain === 'parquet'),
    'floor',
    3.2,
  )
  const tiles = surface(
    'tile',
    () => oak(65, mix('#d8d9d1', a.evidence?.bath?.floor ?? '#c7d0ca', 0.44), true),
    'tile',
    2.25,
  )
  const ceiling = surface('ceiling', () => paperTexture(1, '#fcfaf6', 'smooth'), 'ceiling', 1.82)
  const walls = (v: Finish | undefined) => {
    const paper = v?.paper ?? 'cross'
    const tone = mix('#f6f2ea', v?.wall ?? '#ece8e2', 0.84)
    return surface(
      'plaster' + paper + tone,
      () => paperTexture(a.seed, tone, paper),
      'plaster',
      paper === 'stone' ? 1.65 : 0.91,
    )
  }
  const update = (s: StudioState) => {
    const ray = solarRay(a, s.hour, s.month)
    light.value = limit((ray.height + 8) / 18, 0, 1)
    color
      .set(s.weather === 'rain' ? '#91a5cc' : ray.height < 15 ? '#ffb477' : '#fff6ea')
      .multiplyScalar(0.035 + light.value)
    glass.forEach((w, i) => {
      const o = w.opening!,
        p = wallPoint(w, o.at),
        c = s.curtains[w.id] ?? defaultCurtain
      panels[i]!.set(
        p.x,
        p.z,
        o.span * (w.axis === 'x' ? 0.5 : -0.5),
        1 - c.cover * (c.type === 'sheer' ? 0.29 : c.type === 'linen' ? 0.8 : 1),
      )
      heights[i]!.set(o.sill, o.top)
    })
  }
  return { boards, tiles, ceiling, walls, update }
}
