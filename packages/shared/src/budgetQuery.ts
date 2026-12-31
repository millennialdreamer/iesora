import { atlasBox } from './atlasFrame.js'
import type { AtlasBounds } from './atlasFrame.js'
import type { AtlasBudget } from './atlasBudget.js'

export const boxString = (b: AtlasBounds | undefined) =>
  b ? [b.south, b.west, b.north, b.east].join(',') : ''
export function readBox(v: string | null) {
  if (!v) return undefined
  const values = v.split(',')
  if (values.length !== 4 || values.some((x) => !x.trim())) return undefined
  const [south, west, north, east] = values.map(Number)
  const result = atlasBox.safeParse({ south, west, north, east })
  return result.success ? result.data : undefined
}
export const numberOf = (value: string | null) => {
  if (!value?.trim()) return undefined
  const n = Number(value)
  return Number.isSafeInteger(n) && n >= 0 ? n : undefined
}
export const readBudget = (
  params: { get(key: string): string | null },
  schoolId = params.get('schoolId'),
): AtlasBudget => ({
  bounds: readBox(params.get('box')),
  initialMax: numberOf(params.get('initialMax')),
  campusMax: schoolId ? numberOf(params.get('campusMax')) : undefined,
})
