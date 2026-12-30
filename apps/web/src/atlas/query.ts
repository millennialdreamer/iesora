import { atlasBox, type AtlasBounds, type AtlasBudget } from '@iesora/shared'
import { go } from '../state'
const apiKeys = [
  'q',
  'area',
  'schoolId',
  'stationId',
  'agentId',
  'rentMin',
  'rentMax',
  'sizeMin',
  'sizeMax',
  'walkMax',
  'layouts',
  'tags',
  'sort',
  'mode',
]
export type Patch = Record<string, string | number | undefined>
export type Change = (changes: Patch, replace?: boolean) => void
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
export function atlasQuery(query: string, routeId?: string) {
  const params = new URLSearchParams(query)
  const schoolId = routeId || params.get('schoolId') || undefined
  const stationId = params.get('stationId') || undefined
  const budget: AtlasBudget = {
    bounds: readBox(params.get('box')),
    initialMax: numberOf(params.get('initialMax')),
    campusMax: schoolId ? numberOf(params.get('campusMax')) : undefined,
  }
  const upstream = new URLSearchParams()
  for (const k of apiKeys) {
    const v = params.get(k)
    if (v && !(routeId && k === 'schoolId')) upstream.set(k, v)
  }
  upstream.set('limit', '50')
  const url =
    (routeId ? '/schools/' + encodeURIComponent(routeId) + '/properties' : '/properties') + '?' + upstream
  const change: Change = (changes, replace = false) => {
    const next = new URLSearchParams(params)
    let nextId = routeId
    if (routeId && 'schoolId' in changes) nextId = String(changes.schoolId || '') || undefined
    for (const [k, v] of Object.entries(changes)) {
      if (v === undefined || String(v).trim() === '' || (k === 'schoolId' && nextId)) next.delete(k)
      else next.set(k, String(v).trim())
    }
    if (!nextId && !next.get('schoolId')) next.delete('campusMax')
    if (
      ['schoolId', 'stationId', 'q', 'area'].some(
        (k) =>
          k in changes &&
          String(changes[k] ?? '') !== (k === 'schoolId' ? schoolId || '' : params.get(k) || ''),
      )
    )
      next.delete('box')
    if (
      !('pick' in changes) &&
      Object.keys(changes).some((k) => !['price', 'view', 'compare', 'sort'].includes(k))
    )
      next.delete('pick')
    if (nextId) next.delete('schoolId')
    go(
      (nextId ? '/schools/' + encodeURIComponent(nextId) : '/rent') + '?' + (next.toString() || 'view=map'),
      replace,
    )
  }
  return { schoolId, stationId, budget, params, url, change }
}
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export function comparison(value: string | null) {
  return [...new Set((value || '').split(',').filter((id) => idPattern.test(id)))].slice(0, 3)
}
export const compareUrl = (ids: string[], schoolId?: string) =>
  '/compare?ids=' +
  comparison(ids.join(',')).join(',') +
  (schoolId && idPattern.test(schoolId) ? '&schoolId=' + schoolId : '')
export const compareKey = 'iesora.compare.v2'
