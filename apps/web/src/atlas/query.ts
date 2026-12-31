import { comparison, idPattern, nextSearch, patched, readBudget, type Patch } from '@iesora/shared'
import { go } from '../state'
export {
  boxString,
  readBox,
  numberOf,
  readBudget,
  comparison,
  patched,
  searchKeys,
  type Patch,
} from '@iesora/shared'
export type Change = (changes: Patch, replace?: boolean) => void
export function atlasQuery(query: string, routeId?: string) {
  const params = new URLSearchParams(query)
  const schoolId = routeId || params.get('schoolId') || undefined
  const stationId = params.get('stationId') || undefined
  const budget = readBudget(params, schoolId)
  const change: Change = (changes, replace = false) => {
    const next = nextSearch(patched(params, {}, routeId), changes)
    // A school page keeps its own address; everywhere else the school is a query value.
    const nextId = routeId && next.get('schoolId')
    if (nextId) next.delete('schoolId')
    go(
      (nextId ? '/schools/' + encodeURIComponent(nextId) : '/rent') + '?' + (next.toString() || 'view=map'),
      replace,
    )
  }
  return { schoolId, stationId, budget, params, change }
}
export const compareUrl = (ids: string[], schoolId?: string) =>
  '/compare?ids=' +
  comparison(ids.join(',')).join(',') +
  (schoolId && idPattern.test(schoolId) ? '&schoolId=' + schoolId : '')
export const compareKey = 'iesora.compare.v2'
