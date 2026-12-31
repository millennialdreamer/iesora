import { localized, type Lang, type School, type Station } from './domain.js'
import { parseWish } from './find.js'
import { findPlaces, foldText } from './placeNames.js'

const filterKeys = [
  'school2',
  'to',
  'tripMax',
  'transferMax',
  'moveIn',
  'freshDays',
  'saveMin',
  'prefer',
  'need',
  'poly',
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
/** Everything a new sentence replaces. */
export const searchKeys = [
  ...filterKeys.filter((k) => k !== 'sort' && k !== 'mode' && k !== 'agentId'),
  'initialMax',
  'campusMax',
  'box',
  'saved',
]
const said = (v: string | number | undefined) => String(v ?? '').trim()
/** Applies a change to a search and drops whatever no longer makes sense after it. */
export function nextSearch(params: URLSearchParams, changes: Patch) {
  const next = new URLSearchParams(params.toString())
  for (const [k, v] of Object.entries(changes)) {
    if (said(v)) next.set(k, said(v))
    else next.delete(k)
  }
  if (!next.get('schoolId')) {
    next.delete('campusMax')
    next.delete('school2')
    if (!next.get('to')) for (const k of ['tripMax', 'transferMax']) next.delete(k)
  }
  if (
    ['schoolId', 'stationId', 'q', 'area'].some(
      (k) => k in changes && said(changes[k]) !== (params.get(k) || ''),
    )
  ) {
    if (!changes.box) next.delete('box')
    if (!changes.poly) next.delete('poly')
  }
  if (
    !('pick' in changes) &&
    Object.keys(changes).some((k) => !['price', 'view', 'compare', 'sort'].includes(k))
  )
    next.delete('pick')
  return next
}
/** The address after a change, with a school route folded back into schoolId. Used to count before applying. */
export function patched(params: URLSearchParams, patch: Patch, routeId?: string) {
  const next = new URLSearchParams(params.toString())
  if (routeId) next.set('schoolId', routeId)
  for (const [k, v] of Object.entries(patch))
    if (v === undefined || String(v).trim() === '') next.delete(k)
    else next.set(k, String(v).trim())
  return next
}
export const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export function comparison(value: string | null) {
  return [...new Set((value || '').split(',').filter((id) => idPattern.test(id)))].slice(0, 3)
}
/** The part of the address that describes what is wanted, not how it is shown. */
export function searchQuery(params: URLSearchParams, schoolId?: string) {
  const next = new URLSearchParams(params.toString())
  for (const k of ['pick', 'view', 'price', 'saved', 'compare']) next.delete(k)
  if (schoolId) next.set('schoolId', schoolId)
  next.sort()
  return next.toString()
}

type Places = { schools: School[]; stations: Station[] }
/** Moving to another place keeps the budget and drops what belonged to the old place. */
export const placePatch = (s: School | Station, campusMax = ''): Patch => {
  const school = 'propertyCount' in s
  return {
    q: '',
    area: '',
    to: '',
    schoolId: school ? s.id : '',
    stationId: school ? '' : s.id,
    box: '',
    poly: '',
    campusMax: school ? campusMax : '',
  }
}
export const clearedSearch = (): Record<string, string> =>
  Object.fromEntries(searchKeys.map((k) => [k, '']))
/** A place name means that place, a sentence means its conditions, and anything else is a keyword. */
export function understand(text: string, places: Places, lang: Lang, campusMax?: string): Patch {
  const all = [...places.schools, ...places.stations],
    q = foldText(text)
  if (!q) return { ...clearedSearch() }
  const exact = all.find((s) =>
    [localized(s, lang), s.nameZh, s.nameJa, s.nameKana].map(foldText).includes(q),
  )
  if (exact) return placePatch(exact, campusMax)
  const { patch } = parseWish(text, places)
  if (Object.keys(patch).length) return { ...clearedSearch(), ...patch }
  const only = findPlaces(all, text)
  if (only.length === 1) return placePatch(only[0]!, campusMax)
  return { ...clearedSearch(), q: text.trim() }
}
