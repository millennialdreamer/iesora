import { z } from 'zod'
import type { CostInput } from './validation.js'
export const money = z.number().int().min(0).max(1_000_000_000)
export const layouts = [
  '1R',
  '1K',
  '1DK',
  '1LDK',
  '2K',
  '2DK',
  '2LDK',
  '3K',
  '3DK',
  '3LDK',
  'other',
] as const
export function calculateItems(rent: number, items: readonly CostInput[]) {
  return items.map((c, sort) => {
    const amount =
      c.months == null ? (c.amount ?? null) : Math.floor((rent * Math.round(c.months * 100) + 50) / 100)
    money.nullable().parse(amount)
    return {
      code: c.code,
      amount,
      months: c.months ?? null,
      label: c.label ?? null,
      confirmed: amount != null && c.confirmed !== false,
      refundable: c.refundable ?? false,
      sort,
    }
  })
}
export function sumCosts<T extends { amount: number | null; confirmed: boolean }>(items: T[]) {
  return {
    items,
    total: items.reduce((sum, i) => sum + (i.amount ?? 0), 0),
    unconfirmed: items.filter((i) => !i.confirmed || i.amount == null),
  }
}
// The displayed ring and the API commute estimate must use the same scale.
const DETOUR = 1.3
const METERS_PER_MINUTE = 80
export const walkRadiusMeters = (minutes: number) => (Math.max(0, minutes) * METERS_PER_MINUTE) / DETOUR
export function commute(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lng - b.lng) * rad) / 2) ** 2
  const meters = Math.round(DETOUR * 12742000 * Math.asin(Math.sqrt(Math.min(1, h))))
  return { meters, walkMin: Math.ceil(meters / METERS_PER_MINUTE), estimated: true as const }
}
export function safeReturnTo(value: string | null | undefined) {
  if (!value || !value.startsWith('/') || /^\/[\/\\]/.test(value)) return '/'
  try {
    const plain = decodeURIComponent(value)
    if (/^\/[\/\\]/.test(plain) || /[\u0000-\u001f\\]/.test(plain)) return '/'
    const url = new URL(value, 'https://local.invalid')
    return url.origin === 'https://local.invalid' && !url.pathname.startsWith('//')
      ? url.pathname + url.search + url.hash
      : '/'
  } catch {
    return '/'
  }
}
