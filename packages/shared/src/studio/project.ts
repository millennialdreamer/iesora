import { z } from 'zod'
import type { Lang, Property } from '../domain.js'
import type { Placed } from '../floor.js'
import { apartment, planSeed, type Apartment, type Evidence, type RoomInput } from './plan.js'
import { fromSketch, furnish, pieces, sizes, type Piece } from './items.js'
import { lightHours } from './light.js'

export const modes = ['orbit', 'inside', 'plan'] as const
export type ViewMode = (typeof modes)[number]
const finite = z.number().finite(),
  ratio = finite.min(0).max(1),
  index = finite.int().min(0).max(50000)
const hex = z.string().regex(/^#[a-fA-F0-9]{6}$/)
const finish = z
  .object({
    plateSide: z.enum(['left', 'right']).optional(),
    bedSide: z.enum(['left', 'right']).optional(),
    heating: z.enum(['base', 'panel']).optional(),
    screen: z.boolean().optional(),
    bare: z.boolean().optional(),
    floor: hex,
    wall: hex,
    bright: ratio.optional(),
    width: ratio.optional(),
    plate: ratio.optional(),
    edges: index.optional(),
    zone: z.enum(['bed', 'living', 'main']).optional(),
    paper: z.enum(['cross', 'stone', 'linen', 'smooth', 'stripe']).optional(),
    grain: z.enum(['plank', 'parquet', 'stone']).optional(),
    sill: finite.min(0).max(1.35).optional(),
    panes: finite.int().min(1).max(4).optional(),
    trim: hex.optional(),
    sheer: z.boolean().optional(),
    sideWindow: z.boolean().optional(),
    desk: z.enum(['oak', 'ivory', 'dark']).optional(),
    trees: z.boolean().optional(),
  })
  .optional()
export const evidenceShape = z.object({
  plan: z
    .object({
      aspect: finite.min(0.28).max(3.1),
      cuts: z.array(z.object({ axis: z.enum(['x', 'z']), at: ratio, from: ratio, to: ratio })).max(48),
      marks: z.array(z.object({ x: ratio, z: ratio })).max(18),
    })
    .optional(),
  room: finish,
  bed: finish,
  living: finish,
  kitchen: finish,
  bath: finish,
  balcony: z.object({ rail: z.enum(['bars', 'glass', 'panel']), floor: hex, trim: hex }).optional(),
})
const pieceShape = z
  .object({
    id: index,
    kind: z.enum(pieces),
    size: index,
    x: finite.min(0).max(65),
    z: finite.min(0).max(65),
    y: finite.min(0).max(4).optional(),
    turn: finite.int().min(0).max(3),
    finish: finite.int().min(0).max(7),
    light: z.boolean().optional(),
    kelvin: finite.min(2200).max(7000).optional(),
    power: ratio.optional(),
    outlet: index.optional(),
  })
  .refine((p) => !!sizes[p.kind][p.size])
export const curtainTypes = ['linen', 'sheer', 'blackout', 'blind'] as const
const curtain = z.object({ cover: ratio, type: z.enum(curtainTypes), color: finite.int().min(0).max(7) })
export type Drapes = z.infer<typeof curtain>
export const defaultCurtain: Drapes = { cover: 0, type: 'linen', color: 1 }
export const studioShape = z.object({
  version: z.literal(1),
  seed: finite.int().min(0).max(4294967295),
  hour: finite.min(0).max(24),
  month: finite.int().min(1).max(12),
  weather: z.enum(['clear', 'cloud', 'rain']),
  ceiling: z.boolean(),
  kelvin: finite.min(2200).max(7000),
  power: ratio,
  curtains: z.record(z.string().regex(/^\d{1,3}$/), curtain),
  items: z
    .array(pieceShape)
    .max(64)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length),
  local: evidenceShape.optional(),
  room: index,
  mode: z.enum(modes),
  showSizes: z.boolean(),
  showSockets: z.boolean(),
})
export type StudioState = Omit<z.infer<typeof studioShape>, 'items' | 'curtains'> & {
  items: Piece[]
  curtains: Record<number, Drapes>
}
export type StartTime = { hour: number; month: number }
export const studioHome = z.object({
  id: z.string().max(100),
  title: z.string().max(512),
  art: index,
  sizeSqm: finite.min(1).max(9999),
  floor: finite.int(),
  lat: finite,
  lng: finite,
  layout: z.string().max(40),
  orientation: z.string().max(25).nullable(),
  builtYear: finite.nullable(),
  tags: z.array(z.literal('separateBath')),
  roomEvidence: evidenceShape.optional(),
})
export type StudioHome = z.infer<typeof studioHome>
export function roomInput(p: Property): StudioHome {
  const { id, title, art, sizeSqm, layout, orientation, lat, lng, floor, builtYear } = p
  return {
    id,
    title,
    art: art ?? 0,
    sizeSqm: Number(sizeSqm),
    layout,
    orientation,
    lat,
    lng,
    floor,
    builtYear,
    tags: p.tags.includes('separateBath') ? ['separateBath'] : [],
    roomEvidence: p.roomEvidence,
  }
}
export function mainReference(p: Pick<Property, 'photos'>, a: Apartment) {
  const zone = a.rooms[a.reference]?.kind
  const exact = p.photos.findIndex((v) => v.kind === 'photo' && v.room === zone)
  if (exact >= 0) return exact
  return p.photos.findIndex(
    (v) => v.kind === 'photo' && (!v.room || v.room === 'main' || v.room === a.evidence?.room?.zone),
  )
}
export function studioKey(id: string, user?: string) {
  return (user ?? 'guest') + '/' + id
}
export function readStudio(p: RoomInput, raw: unknown) {
  const data = studioShape.safeParse(raw).data
  return data?.seed === planSeed(p) ? (data as StudioState) : undefined
}
export function newStudio(
  p: RoomInput,
  a: Apartment = apartment(p),
  old: Placed[] = [],
  start?: StartTime,
): StudioState {
  const month = start?.month ?? new Date(Date.now() + 9 * 3600000).getUTCMonth() + 1
  const range = lightHours(a, month).sort((a, b) => b.end - b.start - (a.end - a.start))[0]
  const base = range ? Math.round((range.start * 0.65 + range.end * 0.35) * 4) / 4 : 11
  return {
    version: 1,
    seed: planSeed(p),
    month,
    hour: start?.hour ?? base,
    weather: 'clear',
    ceiling: false,
    kelvin: 4000,
    power: 0.8,
    curtains: Object.fromEntries(
      a.walls
        .filter((w) => w.a === a.reference && w.opening?.kind === 'window' && a.evidence?.room?.sheer)
        .map((w) => [w.id, { ...defaultCurtain, type: 'sheer', cover: 0.33 }]),
    ),
    items: old.length ? fromSketch(a, p.layout, old) : furnish(a),
    room: a.reference,
    mode: 'orbit',
    showSizes: false,
    showSockets: false,
  }
}
export function studioModel(p: RoomInput, local?: Evidence) {
  // A temporary reference must take precedence over the listing's individual room palette.
  const merged = { ...p.roomEvidence, ...local }
  if (local?.room) {
    const original = apartment(p),
      kind = original.rooms[original.reference]?.kind
    if (kind === 'bed' || kind === 'living') merged[kind] = merged.room = { ...local.room, zone: kind }
  }
  return apartment(p, merged)
}
export const studioPacket = z.object({
  home: studioHome,
  state: studioShape,
  lang: z.enum(['zh', 'en', 'ja']),
  dark: z.boolean(),
  saved: z.boolean(),
  canFavorite: z.boolean(),
})
export type StudioPacket = {
  home: StudioHome
  state: StudioState
  lang: Lang
  dark: boolean
  saved: boolean
  canFavorite: boolean
}
export function createStudioPacket(
  p: Property,
  lang: Lang,
  dark: boolean,
  raw: unknown,
  sketch: Placed[] | undefined,
  canFavorite: boolean,
  start?: StartTime,
): StudioPacket {
  const home = roomInput(p)
  const prior = readStudio(home, raw)
  const state: StudioState = prior
    ? { ...prior, ...start, ...(start ? { weather: 'clear', mode: 'orbit' } : {}) }
    : newStudio(home, studioModel(home), sketch, start)
  return { home, lang, dark, state, canFavorite, saved: !!prior && !start }
}
export const studioResponse = z.discriminatedUnion('action', [
  z.object({ action: z.literal('ready') }),
  z.object({ action: z.literal('mounted') }),
  z.object({ action: z.literal('close') }),
  z.object({ action: z.literal('save'), state: studioShape, homeId: z.string().max(100) }),
])
export function decodeStudio(value: unknown) {
  if (typeof value === 'string' && value.length > 48000) return
  try {
    return studioResponse.safeParse(typeof value === 'string' ? JSON.parse(value) : value).data
  } catch {
    return undefined
  }
}
