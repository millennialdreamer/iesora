/** Stable public key for the compact Tokyo fixture. Existing /unit?id= links are zero-based. */
const prefix = '1e503000-0000-4000-8000-'
export function cityPropertyId(n: number) {
  if (!Number.isInteger(n) || n < 0 || n >= 9000) throw new RangeError('Unknown sample')
  return prefix + String(n + 1).padStart(12, '0')
}
export function cityNumber(id: string) {
  if (!id.startsWith(prefix) || !/^\d{12}$/.test(id.slice(prefix.length))) return undefined
  const n = Number(id.slice(prefix.length)) - 1
  return n >= 0 && n < 9000 ? n : undefined
}
export function cityArt(id: number) {
  let h = Math.imul(id + 1, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  return 21 + (((h ^ (h >>> 13)) >>> 0) % 997)
}
export function cityFees(rent: number, fee: number, free: boolean) {
  return [
    { code: 'firstRent', months: 1 },
    { code: 'mgmtFee', amount: fee },
    { code: 'deposit', months: 1, refundable: true },
    { code: 'keyMoney', months: free ? 0 : 1 },
    { code: 'agencyFee', months: 1.1 },
    { code: 'guarantorFee', amount: Math.round((rent + fee) / 2) },
    { code: 'fireInsurance', amount: 18000 },
    { code: 'keyExchange', amount: 22000 },
  ] as const
}
