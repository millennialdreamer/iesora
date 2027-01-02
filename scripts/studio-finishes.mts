// Calibration for the licensed sample album only. No addresses, per-listing meshes or measurements.
// Sample uncluttered surfaces directly from the room images. The pixel points are on a 640 × 427 preview.
// Also tag visible features which a bright patch alone cannot establish (e.g. a casement versus a door).
import sharp from 'sharp'
import { inspectRoom, sampleTone } from '../packages/shared/src/studio/vision.js'
import { writeFileSync } from 'node:fs'
import { format, resolveConfig } from 'prettier'
import type { Finish } from '../packages/shared/src/studio/plan.js'
type Guide = [number, number, number, number, Partial<Finish>]
const bed = { zone: 'bed', desk: 'ivory' } as const
const guides: Guide[] = [
  [
    301,
    139,
    420,
    322,
    { ...bed, sill: 0.63, panes: 2, width: 0.57, trees: true, desk: 'oak', bedSide: 'left' },
  ],
  [344, 116, 481, 400, { ...bed, paper: 'linen', bedSide: 'left' }],
  [282, 91, 270, 393, { ...bed, desk: 'oak', paper: 'stone', bedSide: 'right', screen: true }],
  [338, 99, 170, 400, { zone: 'living', panes: 2, width: 0.73, sill: 0.79, sheer: true }],
  [
    181,
    239,
    222,
    384,
    {
      ...bed,
      sill: 0.78,
      panes: 1,
      width: 0.63,
      trees: true,
      bright: 0.38,
      paper: 'cross',
      bedSide: 'right',
      heating: 'base',
      plate: 0.16,
      plateSide: 'left',
      bare: true,
    },
  ],
  [
    515,
    161,
    325,
    392,
    {
      ...bed,
      panes: 1,
      sill: 0.72,
      width: 0.49,
      bright: 0.52,
      grain: 'parquet',
      bedSide: 'right',
      heating: 'panel',
      plate: 0.73,
      bare: true,
    },
  ],
  [
    248,
    89,
    580,
    373,
    {
      ...bed,
      desk: 'dark',
      panes: 2,
      width: 0.66,
      trim: '#333230',
      sill: 0.11,
      bedSide: 'left',
      sheer: true,
    },
  ],
  [68, 64, 302, 331, { ...bed, bedSide: 'left', screen: true }],
  [
    485,
    121,
    368,
    372,
    { ...bed, desk: 'dark', bedSide: 'right', sill: 0.69, panes: 1, width: 0.35, paper: 'linen' },
  ],
  [309, 79, 344, 391, { ...bed, desk: 'oak', sheer: true, bedSide: 'left' }],
  [
    248,
    139,
    315,
    353,
    {
      ...bed,
      desk: 'dark',
      width: 0.78,
      panes: 4,
      trim: '#b48761',
      sill: 0.36,
      bedSide: 'left',
      bare: true,
    },
  ],
  [364, 174, 281, 392, { zone: 'main', desk: 'oak', paper: 'cross' }],
  [405, 153, 328, 379, { zone: 'main', desk: 'ivory' }],
  [164, 197, 321, 358, { zone: 'living', width: 0.45, panes: 1, sill: 0.87, desk: 'dark' }],
  [175, 169, 404, 375, { zone: 'main', sill: 0.78, width: 0.61, panes: 3, trees: true, bare: true }],
  [
    197,
    84,
    421,
    384,
    { ...bed, desk: 'oak', sheer: true, bedSide: 'left', sill: 0.1, panes: 2, width: 0.61 },
  ],
  [
    419,
    137,
    237,
    329,
    { zone: 'living', sill: 0.14, panes: 2, sideWindow: true, trees: true, width: 0.48 },
  ],
  [
    495,
    64,
    342,
    385,
    {
      zone: 'main',
      sill: 0.49,
      panes: 3,
      width: 0.74,
      paper: 'smooth',
      bare: true,
      grain: 'parquet',
      trim: '#d7b790',
    },
  ],
  [369, 128, 292, 405, { ...bed, sheer: true }],
  [331, 154, 214, 380, { zone: 'main', sideWindow: true, panes: 2, sill: 0.69, width: 0.57, bare: true }],
]
const tones: Finish[] = []
const fixtureColors: { wall: string; floor: string }[][] = []
async function load(kind: string, id: number) {
  const src = 'apps/web/public/photos/' + kind + '-' + String(id).padStart(2, '0') + '-s.webp'
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { width: info.width, height: info.height, data }
}
for (const [i, [x, y, u, v, features]] of guides.entries()) {
  const r = await load('room', i + 1)
  const photo = inspectRoom(r)!
  const tone = (a: number, b: number, gain: number) =>
    sampleTone(r, [(a - 19) / 640, (b - 11) / 427, (a + 19) / 640, (b + 11) / 427], gain)
  tones.push({
    floor: tone(u, v, 1.01),
    wall: tone(x, y, 1.12),
    paper: 'cross',
    grain: 'plank',
    trim: '#f7f5ef',
    ...(features.panes ? { bright: photo.bright ?? 0.5 } : {}),
    ...features,
  })
}
for (const kind of ['kitchen', 'bath']) {
  const row = []
  for (let n = 1; n <= 9; n++) {
    const { floor, wall } = inspectRoom(await load(kind, n))!
    row.push({ floor, wall })
  }
  fixtureColors.push(row)
}
const source =
  "// Generated from this project's sample photographs by scripts/studio-finishes.mts.\nimport type { Finish } from './plan.js'\nexport const finishes:Finish[]=" +
  JSON.stringify(tones, null, 2) +
  '\nexport const fixtureColors=' +
  JSON.stringify(fixtureColors, null, 2) +
  '\n'
const target = 'packages/shared/src/studio/finishes.ts'
writeFileSync(target, await format(source, { ...(await resolveConfig(target)), filepath: target }))
