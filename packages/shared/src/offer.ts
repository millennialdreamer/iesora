import type { Application, Breakdown, Cost, Lang, Viewing } from './domain.js'
import { pick } from './finderText.js'

export type AgentQuote = {
  rent: number
  mgmtFee: number
  costs: Breakdown
  startDate?: string
  overseas?: 'yes' | 'no' | 'unknown'
  quoteId?: string
  note?: string
}
export type ReviewedOffer = AgentQuote & { version: string }
export type ThreadActivity = {
  inquiry: import('./domain.js').Thread['inquiry']
  readThrough: string | null
  viewing: Viewing | null
  application: Application | null
}
export const applicationStage = (s: Application['status'], lang: Lang) => {
  const l = pick(lang)
  return {
    pending: l('待中介受理', '受付待ち', 'Awaiting agent'),
    reviewing: l('审核中', '審査中', 'Under review'),
    needs_info: l('待补充资料', '追加情報が必要', 'More details needed'),
    approved: l('待签约', '契約待ち', 'Ready for contract'),
    completed: l('已签约', '契約済み', 'Signed'),
    rejected: l('未通过', '見送り', 'Not selected'),
    withdrawn: l('已撤回', '取下げ済み', 'Withdrawn'),
    cancelled: l('已取消', 'キャンセル済み', 'Cancelled'),
  }[s]
}
export const pendingApplication = (s: Application['status']) =>
  ['pending', 'reviewing', 'needs_info', 'approved'].includes(s)
export const quoteFields = [
  'firstRent',
  'mgmtFee',
  'deposit',
  'keyMoney',
  'agencyFee',
  'guarantorFee',
  'fireInsurance',
  'keyExchange',
] as const
export function editableFees(costs: Breakdown) {
  const row = (v: Cost) => ({ code: v.code, label: v.label, amount: v.amount, refundable: v.refundable })
  return [
    ...quoteFields.map((code) => {
      const c = costs.items.find((i) => i.code === code)
      return c ? row(c) : { code, label: null, amount: null, refundable: code === 'deposit' }
    }),
    ...costs.items.filter((i) => i.code === 'other').map(row),
  ]
}
export function feeDiff(previous: Breakdown, current: Breakdown) {
  const signature = (c: Cost) => (c.code === 'other' ? c.code + '/' + c.label : c.code)
  const value = (a: Cost[], key: string) =>
    a
      .filter((i) => signature(i) === key)
      .reduce<number | null>(
        (n, x) => (n == null || x.amount == null || !x.confirmed ? null : n + x.amount),
        0,
      )
  const items = new Map([...previous.items, ...current.items].map((i) => [signature(i), i]))
  return [...items].flatMap(([key, item]) => {
    const before = value(previous.items, key),
      after = value(current.items, key)
    return before === after ? [] : [{ item, before, after }]
  })
}
