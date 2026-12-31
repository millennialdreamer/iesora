import type { Property } from '../domain.js'

type Kind = 'room' | 'kitchen' | 'bath' | 'building'
const amount: Record<Kind, number> = { room: 20, kitchen: 9, bath: 9, building: 13 }
/**
 * Real photographs for the fictional sample homes, which carry `art` 1 to 20.
 * A listing entered by an agent has art 0. It never borrows these: a stock photo there would mislead.
 */
export const isSample = (p: Pick<Property, 'art'>) => p.art > 0
export function samplePhotos(p: Pick<Property, 'art'>): { kind: Kind; large: string; small: string }[] {
  if (!isSample(p)) return []
  return (Object.keys(amount) as Kind[]).map((kind) => {
    const n = ((p.art - 1) % amount[kind]) + 1
    const file = '/photos/' + kind + '-' + String(n).padStart(2, '0')
    return { kind, large: file + '.webp', small: file + '-s.webp' }
  })
}
