import type { Breakdown, Cost, Lang, Property } from './domain.js'
import { pick } from './finderText.js'
import { yen } from './domain.js'

/** Yen to yuan at the European Central Bank reference rate of the stated day. */
export type Rate = { cny: number; date: string }
export const yuan = (amount: number, rate: Rate) =>
  (amount * rate.cny >= 1000
    ? Math.round((amount * rate.cny) / 10) * 10
    : Math.round(amount * rate.cny)
  ).toLocaleString('en-US')
export const yuanText = (amount: number, rate: Rate, lang: Lang) => {
  const n = yuan(amount, rate)
  return pick(lang)('约 ' + n + ' 人民币', '約' + n + '人民元', '≈ CNY ' + n)
}
export const rateText = (rate: Rate, lang: Lang) =>
  pick(lang)(
    '人民币按 ' + rate.date + ' 欧洲央行参考汇率，1 万日元约 ' + (rate.cny * 10000).toFixed(0) + ' 元',
    '人民元は' + rate.date + 'の欧州中央銀行の参考レート（1万円≒' + (rate.cny * 10000).toFixed(0) + '元）',
    'CNY at the ECB reference rate of ' +
      rate.date +
      ' (¥10,000 ≈ CNY ' +
      (rate.cny * 10000).toFixed(0) +
      ')',
  )

type Item = Pick<Cost, 'code' | 'amount' | 'months' | 'confirmed' | 'label'>
export type Ask = {
  key: 'keyMoney' | 'agencyFee' | 'keyExchange' | 'cleaning' | 'freeRent'
  amount?: number
}
/** Charges that are commonly negotiable for this listing. Rent-linked legal caps are respected. */
export function negotiable(fees: Pick<Breakdown, 'items'>, rent: number): Ask[] {
  const paid = (code: Cost['code']) => fees.items.find((i) => i.code === code && (i.amount ?? 0) > 0)
  const list: Ask[] = []
  const key = paid('keyMoney'),
    agency = paid('agencyFee'),
    lock = paid('keyExchange')
  if (key) list.push({ key: 'keyMoney', amount: key.amount! })
  if (agency && agency.amount! > Math.round(rent * 0.55))
    list.push({ key: 'agencyFee', amount: agency.amount! - Math.round(rent * 0.55) })
  if (lock) list.push({ key: 'keyExchange', amount: lock.amount! })
  const clean = fees.items.find(
    (i: Item) => i.code === 'other' && /清掃|清扫|クリーニング|clean/i.test(i.label ?? ''),
  )
  if (clean?.amount) list.push({ key: 'cleaning', amount: clean.amount })
  list.push({ key: 'freeRent' })
  return list
}
export function askLabel(a: Ask, lang: Lang) {
  const l = pick(lang)
  return {
    keyMoney: l('礼金能不能减', '礼金の減額', 'Lower the key money'),
    agencyFee: l('中介费能不能降到 0.55 个月', '仲介手数料を0.55か月に', 'Agent fee at 0.55 months'),
    keyExchange: l('换锁费能不能免', '鍵交換費用の免除', 'Waive the lock change'),
    cleaning: l('清扫费能不能减', '清掃費の減額', 'Lower the cleaning fee'),
    freeRent: l('能不能免头几天或半个月房租', 'フリーレントの相談', 'Ask for a rent-free period'),
  }[a.key]
}
const lines: Record<Ask['key'], string> = {
  keyMoney: '・礼金について、減額またはなしにしていただくことは可能でしょうか。',
  agencyFee: '・仲介手数料を家賃の0.55か月分（税込）にしていただくことは可能でしょうか。',
  keyExchange: '・鍵交換費用について、貸主様のご負担にしていただくことは可能でしょうか。',
  cleaning: '・清掃費用について、減額していただくことは可能でしょうか。',
  freeRent: '・入居開始日の調整、または短期間のフリーレントをご検討いただけますでしょうか。',
}
const plain: Record<Ask['key'], string> = {
  keyMoney: '礼金能不能减少或不收',
  agencyFee: '中介费能不能按 0.55 个月（含税）收',
  keyExchange: '换锁费能不能由房东承担',
  cleaning: '清扫费能不能减一些',
  freeRent: '入住日能不能调整，或给一小段免租期',
}
/** A polite Japanese message plus what it says, so nobody sends words they cannot read. */
export function askLetter(p: Pick<Property, 'title'>, keys: Ask['key'][]) {
  return {
    ja:
      'お世話になっております。\n「' +
      p.title +
      '」に入居を希望しております。条件が合えばすぐに申し込みたいと考えております。\n初期費用について、以下の点をご相談させてください。\n\n' +
      keys.map((k) => lines[k]).join('\n') +
      '\n\n難しい場合は、その旨お知らせいただければ幸いです。\nどうぞよろしくお願いいたします。',
    zh:
      '意思是：我想住「' +
      p.title +
      '」，条件合适就马上申请。想商量：' +
      keys.map((k) => plain[k]).join('；') +
      '。不行也请告诉我，谢谢。',
  }
}
export function starsText(stars: number, reasons: readonly string[], lang: Lang) {
  const l = pick(lang)
  const names: Record<string, string> = {
    keyMoney: l('不收礼金', '礼金なし', 'no key money'),
    deposit: l('不收押金', '敷金なし', 'no deposit'),
    agencyFee: l('不收中介费', '仲介手数料なし', 'no agent fee'),
  }
  return stars ? reasons.map((r) => names[r]).join(l('、', '・', ', ')) : ''
}
export const firstMonthText = (
  f: { left: number; days: number; amount: number; saved: number },
  lang: Lang,
) =>
  pick(lang)(
    '首月住 ' +
      f.left +
      ' 天（共 ' +
      f.days +
      ' 天），按天算约 ' +
      yen(f.amount) +
      '，比整月少 ' +
      yen(f.saved),
    '初月は' +
      f.left +
      '日分（全' +
      f.days +
      '日）で約' +
      yen(f.amount) +
      '。1か月分より' +
      yen(f.saved) +
      '少なくなります',
    f.left +
      ' of ' +
      f.days +
      ' days in the first month: about ' +
      yen(f.amount) +
      ', ' +
      yen(f.saved) +
      ' less than a full month',
  )
