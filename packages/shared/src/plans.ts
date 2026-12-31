import type { Property } from './domain.js'

export type Frequency = 'instant' | 'daily' | 'weekly' | 'off'
/** A stored search. `fresh` counts homes the renter has not been told about yet. */
export type SearchAlert = {
  id: string
  name: string
  query: string
  frequency: Frequency
  total: number
  fresh: number
}
export type SharedNote = {
  id: string
  propertyId: string
  author: string
  stars: number
  text: string | null
  updatedAt: string
}
/** One list, one link: everyone holding it sees the same homes and each other's notes. */
export type SharedList = {
  id: string
  title: string
  owner: string
  updatedAt: string
  items: { id: string; property: Property | null; title: string }[]
  notes: SharedNote[]
}
export type SharedBrief = {
  id: string
  title: string
  homes: number
  people: number
  updatedAt: string
  propertyIds: string[]
}
export type RateInput = {
  propertyId: string
  author: string
  authorKey: string
  stars: number
  text?: string
}
/** Highest average first; homes nobody rated keep the owner's order at the end. */
export function rankShared(list: SharedList) {
  const score = (id: string) => {
    const stars = list.notes.filter((n) => n.propertyId === id).map((n) => n.stars)
    return stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : 0
  }
  return list.items
    .map((item, order) => ({ ...item, order, average: score(item.id) }))
    .sort((a, b) => b.average - a.average || a.order - b.order)
}
