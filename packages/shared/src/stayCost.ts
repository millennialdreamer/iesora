import type { Cost } from './domain.js'

/** Common Tokyo terms, used only where a listing does not state its own. Shown to the renter as assumptions. */
export const stayDefaults = {
  renewalEvery: 24,
  renewalMonths: 1,
  guarantorYearly: 10000,
  insuranceEvery: 24,
  insurance: 16000,
}
type Home = { rent: number; mgmtFee: number }
type Items = Pick<Cost, 'code' | 'amount' | 'refundable' | 'confirmed'>[]
/** Everything paid over a stay, with the refundable deposit kept apart. */
export function stayCost(home: Home, items: Items, months = 12) {
  const monthly = home.rent + home.mgmtFee
  const sum = (test: (i: Items[number]) => boolean) =>
    items.filter(test).reduce((n, i) => n + (i.amount ?? 0), 0)
  const deposit = sum((i) => i.refundable)
  const entry = sum((i) => !i.refundable && i.code !== 'firstRent' && i.code !== 'mgmtFee')
  // A renewal falls due only if the renter stays past the contract end.
  const renewals = Math.max(0, Math.ceil(months / stayDefaults.renewalEvery) - 1)
  const renewal = renewals * home.rent * stayDefaults.renewalMonths
  const guarantor = items.some((i) => i.code === 'guarantorFee' && (i.amount ?? 0) > 0)
    ? Math.max(0, Math.ceil(months / 12) - 1) * stayDefaults.guarantorYearly
    : 0
  const insurance =
    Math.max(0, Math.ceil(months / stayDefaults.insuranceEvery) - 1) * stayDefaults.insurance
  const total = monthly * months + entry + renewal + guarantor + insurance
  return {
    months,
    rent: monthly * months,
    entry,
    renewal,
    guarantor,
    insurance,
    deposit,
    total,
    average: Math.round(total / months),
    complete: items.every((i) => i.confirmed && i.amount != null),
  }
}
/** Rent for the days left in the month someone moves in, counting the first day. */
export function firstMonth(home: Home, date: string) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate(),
    left = days - d + 1
  const monthly = home.rent + home.mgmtFee
  return {
    days,
    left,
    amount: Math.ceil((monthly * left) / days),
    saved: monthly - Math.ceil((monthly * left) / days),
  }
}
/** One star each for no key money, no agency fee, and no deposit. */
export function savingStars(items: Items) {
  const paid = (code: Cost['code']) => {
    const found = items.filter((i) => i.code === code)
    return found.length && found.every((i) => i.confirmed && i.amount != null)
      ? found.reduce((n, i) => n + i.amount!, 0)
      : undefined
  }
  const key = paid('keyMoney'),
    deposit = paid('deposit'),
    agency = paid('agencyFee')
  const reasons = [
    ...(key === 0 ? (['keyMoney'] as const) : []),
    ...(deposit === 0 ? (['deposit'] as const) : []),
    ...(agency === 0 ? (['agencyFee'] as const) : []),
  ]
  return { stars: reasons.length, reasons }
}
export function cardMoney(home: Home, items: Items) {
  const cost = stayCost(home, items)
  return {
    initialTotal: items.reduce((n, i) => n + (i.amount ?? 0), 0),
    unconfirmedCount: items.filter((i) => !i.confirmed || i.amount == null).length,
    yearAverage: cost.complete ? cost.average : undefined,
    savings: savingStars(items).stars,
  }
}
