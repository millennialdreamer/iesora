import { jstDate, type Lang, type Property } from './domain.js'
import { knownInitial } from './atlasBudget.js'
import { matchHomes } from './find.js'
import { filterSummary, type FilterSection } from './filterSections.js'
import { buildingAge, matchCriteria, type FoundHome } from './matches.js'
import { pick } from './finderText.js'
import {
  finderPreferences,
  preferenceCount,
  tripsOf,
  type Preferences,
  type DestinationPin,
  toggleValue,
  selectedValues,
  withDestinations,
  type MultiKey,
  type TripRule,
  type NumberKey,
} from './preferences.js'
import { budgetChoices, type CostGroup } from './discover.js'
import type { MapCamera } from './atlasFrame.js'

/** A single criterion, stored separately from the user's actual search. */
export const spotlightSchema = finderPreferences.refine(
  (f) => preferenceCount(f) === 1 && !f.text && (!f.target || !!f.commute),
)
export type SpotlightOrigin = { id?: string; camera?: MapCamera; group?: CostGroup }
export function chooseCriterion(f: Preferences, next: Partial<Preferences>, single: boolean): Preferences {
  return single ? next : { ...f, ...next }
}
export function chooseValue(f: Preferences, key: MultiKey, value: string, single: boolean) {
  if (!single) return toggleValue(f, key, value)
  return selectedValues(f, key).includes(value) ? {} : toggleValue({}, key, value)
}
export function chooseNumber(f: Preferences, key: NumberKey, value: string, single: boolean) {
  const n = value === '' ? undefined : Number(value)
  return chooseCriterion(f, { [key]: n }, single)
}
export function updateStop(f: Preferences, i: number, rule: TripRule | undefined, single: boolean) {
  const trips = tripsOf(f)
  if (rule) trips[i] = rule
  else trips.splice(i, 1)
  return withDestinations(single ? {} : f, trips)
}
export function addStop(f: Preferences, p: DestinationPin, single: boolean) {
  return withDestinations(single ? {} : f, [...(single ? [] : tripsOf(f)), { target: p, commute: 30 }])
}
export function exactHomes(rows: Property[], f: Preferences): FoundHome[] {
  const match = matchCriteria(f)
  const source = f.text ? matchHomes(rows, { q: f.text, mode: 'all', sort: 'newest' }) : rows
  const out: FoundHome[] = []
  for (const p of source) {
    if (f.monthly && p.monthly > f.monthly) continue
    if (f.initial && (knownInitial(p) ?? Infinity) > f.initial) continue
    if (f.date && (!p.availableFrom || p.availableFrom.slice(0, 10) > f.date)) continue
    const found = match(p)
    if (found) out.push(found)
  }
  return out
}
// Both clients preview a replacement against the original group, not the last highlight's results.
export function selectMapHomes(
  pool: Property[],
  filter: Preferences,
  lang: Lang,
  options: {
    budget: boolean
    group?: CostGroup
    custom?: Preferences
  },
) {
  const { budget, group, custom } = options
  const shown = custom ? exactHomes(pool, custom) : pool
  const choices = budget ? budgetChoices(shown, filter, lang) : null
  const choice = choices?.find((v) => v.value === group)
  const homes = choice?.rows ?? shown
  const scope =
    budget && group && custom
      ? (budgetChoices(pool, filter, lang).find((g) => g.value === group)?.rows ?? pool)
      : custom
        ? pool
        : homes
  return { homes, choices, choice, scope }
}
export function mapPins(pins: DestinationPin[] | undefined, f: Preferences, primary?: DestinationPin) {
  const all = [...tripsOf(f).map((t) => t.target), ...(pins ?? [])]
  return all.filter((p, i) => p.id !== primary?.id && all.findIndex((q) => q.id === p.id) === i)
}
export type Spotlight = {
  title: string
  cost?: 'monthly' | 'initial'
  badge: (p: Property) => string | undefined
}
export function mapSpotlight(sections: FilterSection[], f: Preferences, lang: Lang): Spotlight {
  const l = pick(lang)
  const title = filterSummary(sections, f, lang)[0] ?? l('自定义', 'カスタム', 'Custom')
  const year = Number(jstDate().slice(0, 4))
  return {
    title,
    cost: f.initial ? 'initial' : f.monthly || f.least ? 'monthly' : undefined,
    badge(p) {
      if (f.walk) return p.walkMin + l('分', '分', ' min')
      if (f.size) return p.sizeSqm + '㎡'
      if (f.age) return buildingAge(p, year) + l('年', '年', 'y')
      if (f.floor) return p.floor + l('楼', '階', 'F')
      if (f.target && p.trip) return p.trip.minutes + l('分', '分', ' min')
      if (f.date) return p.availableFrom?.slice(5, 10).replace('-', '/')
      return undefined
    },
  }
}
