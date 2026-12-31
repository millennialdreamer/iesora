import type { Look } from '@iesora/shared'
import { mapInk } from '../looks/look'
import type { Ink } from './Stage'

type Own = Pick<
  Ink,
  'lit' | 'core' | 'near' | 'tag' | 'tagInk' | 'panel' | 'ink' | 'river' | 'green' | 'number'
> &
  Partial<Ink>
const sans = "'PingFang SC','Hiragino Sans','Noto Sans SC','Microsoft YaHei',system-ui,sans-serif"
const thin = "'DIN Condensed','Avenir Next Condensed','Roboto Condensed','Arial Narrow',sans-serif"
const black = "'Iesora Black'," + sans
const own: Record<Look, [day: Own, night: Own]> = {
  a: [
    {
      lit: '#234a9f',
      core: '#234a9f',
      near: '#5f7fc4',
      tag: '#1a1c1b',
      tagInk: '#f1f3ef',
      panel: '#f1f3ef',
      ink: '#1a1c1b',
      river: '#4f86c9',
      green: '#6fa05c',
      number: thin,
    },
    {
      lit: '#f6c628',
      core: '#fff6d8',
      near: '#cfae4a',
      tag: '#f6c628',
      tagInk: '#1a1c1b',
      panel: '#151716',
      ink: '#eceee8',
      river: '#6fb3d6',
      green: '#7fc07a',
      number: thin,
    },
  ],
  b: [
    {
      lit: '#f0501e',
      core: '#f0501e',
      near: '#ee8a5c',
      tag: '#14213a',
      tagInk: '#ffffff',
      panel: '#ffffff',
      ink: '#14213a',
      river: '#1f7fe0',
      green: '#3f9a44',
      number: black,
    },
    {
      lit: '#ffc23d',
      core: '#fff4cf',
      near: '#d9a24a',
      tag: '#ffc83d',
      tagInk: '#14213a',
      panel: '#0f172a',
      ink: '#e9eef8',
      river: '#4fa8ff',
      green: '#5fc98a',
      number: black,
    },
  ],
  c: [
    {
      lit: '#e2411e',
      core: '#e2411e',
      near: '#d9694c',
      tag: '#1b1b3a',
      tagInk: '#ffc91f',
      panel: '#fffdf6',
      ink: '#1b1b3a',
      river: '#0b3fd0',
      green: '#1f8f4c',
      number: black,
    },
    {
      lit: '#ffc91f',
      core: '#fff3bf',
      near: '#e8973a',
      tag: '#ffc91f',
      tagInk: '#1b1b3a',
      panel: '#1a1a4b',
      ink: '#fff6e0',
      river: '#6f8bff',
      green: '#4fd08a',
      number: black,
    },
  ],
  d: [
    {
      night: true,
      lit: '#f2c230',
      core: '#fff4c4',
      near: '#c99a3a',
      tag: '#f2c230',
      tagInk: '#151a23',
      panel: '#151a23',
      ink: '#f1f0ea',
      river: '#55b4e8',
      green: '#4fc79b',
      number: thin,
    },
    {
      lit: '#f2c230',
      core: '#fff4c4',
      near: '#c99a3a',
      tag: '#f2c230',
      tagInk: '#151a23',
      panel: '#0c0f15',
      ink: '#f1f0ea',
      river: '#55b4e8',
      green: '#4fc79b',
      number: thin,
    },
  ],
}
/** Mixes two #rrggbb colours. */
export function blend(a: string, b: string, k: number) {
  const x = parseInt(a.slice(1), 16),
    y = parseInt(b.slice(1), 16)
  const part = (s: number) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k)
  return '#' + [16, 8, 0].map((s) => part(s).toString(16).padStart(2, '0')).join('')
}
export function cityInk(look: Look, dark: boolean): Ink {
  const { land, water, park, ink } = mapInk[look][dark ? 1 : 0],
    mine = own[look][dark ? 1 : 0],
    night = mine.night ?? dark
  return {
    night,
    land,
    water,
    park,
    road: blend(land, night ? '#8fa3cc' : '#ffffff', night ? 0.13 : 0.75),
    rail: blend(land, ink, night ? 0.34 : 0.42),
    border: ink,
    name: blend(ink, mine.ink, 0.45),
    halo: land,
    out: night ? 'rgba(170,190,230,.2)' : 'rgba(40,50,80,.2)',
    font: sans,
    ...mine,
  }
}
/** Some line colours are too deep for a night map, so those are lifted. */
export function lineInk(colour: string, night: boolean) {
  if (!night) return colour
  const n = parseInt(colour.slice(1), 16)
  const light = (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255
  return light < 0.45 ? blend(colour, '#ffffff', 0.5 - light) : colour
}
