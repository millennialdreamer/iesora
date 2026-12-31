import type { Breakdown, Cost, Lang } from './domain.js'

type Copy = Record<Lang, string>
const notes: Partial<Record<Cost['code'], Copy>> = {
  firstRent: {
    zh: '入住第一个月的房租，提前付。月中入住时通常按天算，问清是否还要一起付下个月。',
    ja: '最初の月の家賃の前払いです。月の途中の入居は日割りが一般的。翌月分も必要か確認しましょう。',
    en: 'Rent for your first month, paid ahead. Mid-month moves are usually prorated. Ask if the next month is due too.',
  },
  mgmtFee: {
    zh: '走廊、电梯、公共照明等的维护费，每个月和房租一起付。',
    ja: '廊下やエレベーターなど共用部の維持費です。家賃と一緒に毎月払います。',
    en: 'Upkeep of shared areas such as hallways and lifts. Paid with the rent every month.',
  },
  deposit: {
    zh: '押在房东那里，退租时扣掉欠租和你弄坏的部分，剩下的退回。正常使用的磨损原则上不用你出，合同有特别约定的除外。',
    ja: '退去時に未払い家賃や自分で傷つけた分を引いて返金されます。通常の使用による傷みは、特約がなければ原則として借主の負担ではありません。',
    en: 'Held by the landlord. Unpaid rent and damage you caused are deducted at move-out and the rest is returned. Normal wear is generally not yours to pay unless the lease has a special clause.',
  },
  keyMoney: {
    zh: '给房东的一次性谢礼，通常不退。写着 0 就是不收。',
    ja: '大家さんへのお礼として払う一時金で、通常は返金されません。0円なら不要です。',
    en: 'A one-time payment to the landlord, usually not returned. Zero means none is charged.',
  },
  agencyFee: {
    zh: '付给中介的服务费。住宅出租时，向租客收取的上限原则上是 0.55 个月房租（含税）。',
    ja: '不動産会社への報酬です。居住用の賃貸で借主から受け取れる上限は、原則として家賃の0.55か月分（税込）です。',
    en: 'The agent’s fee. For homes, the cap on what a tenant pays is 0.55 months of rent including tax, as a rule.',
  },
  guarantorFee: {
    zh: '没有日本的保证人时，由保证公司替你担保。欠租它会先垫付，之后向你追讨。很多合同每年还要交续保费。',
    ja: '連帯保証人の代わりに保証会社を使う費用です。滞納時は立て替えられますが、後で請求されます。更新料の有無も確認しましょう。',
    en: 'A company vouches for you in place of a personal guarantor. It covers missed rent, then bills you. Many plans also charge a renewal fee.',
  },
  fireInsurance: {
    zh: '保自己的家当，也保失火漏水时对房东的赔偿。先问清保几年，能不能自己选保险公司。',
    ja: '家財と、火災や水漏れの際の大家さんへの賠償に備える保険です。契約年数と、自分で保険を選べるか確認しましょう。',
    en: 'Covers your belongings and liability to the landlord for fire or leaks. Ask how many years it covers and whether you may choose the insurer.',
  },
  keyExchange: {
    zh: '换掉上一位住户用过的锁。官方指南认为由房东承担较妥当，但很多合同约定租客付，可以先问能不能免。',
    ja: '前の入居者の鍵を交換する費用です。国のガイドラインでは貸主負担が妥当とされますが、特約で借主負担とする契約も多くあります。',
    en: 'Replaces the previous tenant’s lock. Official guidance suggests the landlord should pay, but many leases pass it on. Ask if it can be waived.',
  },
  other: {
    zh: '不是每套房都有。问清用途，以及是不是必须付。',
    ja: '物件ごとに異なる費用です。内容と、必須かどうかを確認しましょう。',
    en: 'Varies by home. Ask what it is for and whether it is required.',
  },
}
const noDeposit: Copy = {
  zh: '这套房不收押金。退租时如果有弄坏的地方，修理费会另外找你结。',
  ja: '敷金は不要です。退去時に自分で傷つけた箇所があれば、修繕費は別に請求されます。',
  en: 'No deposit here. If you damage something, repairs are billed separately at move-out.',
}
const consent: Copy = {
  zh: '这里超过了 0.55 个月。委托中介时你同意过才能这样收，最多 1.1 个月。',
  ja: 'この物件は0.55か月を超えています。依頼時に借主の承諾がある場合に限り、1.1か月分まで認められます。',
  en: 'This one is above 0.55 months. That needs your consent when you engage the agent, up to 1.1 months.',
}
export function costNote(
  item: Pick<Cost, 'code' | 'months' | 'amount'>,
  rent: number | undefined,
  lang: Lang,
) {
  const note = notes[item.code]?.[lang] ?? ''
  if (item.code === 'deposit' && item.amount === 0) return noDeposit[lang]
  if (item.code !== 'agencyFee') return note
  const over =
    item.months != null
      ? Number(item.months) > 0.55
      : !!rent && item.amount != null && item.amount > Math.round(rent * 0.55)
  return over ? note + (lang === 'en' ? ' ' : '') + consent[lang] : note
}

export type CostSplit = { key: 'living' | 'held' | 'spent'; amount: number; title: string; hint: string }
const parts: Record<CostSplit['key'], { title: Copy; hint: Copy }> = {
  living: {
    title: { zh: '首月房租和管理费', ja: '初月の家賃・管理費', en: 'First month' },
    hint: { zh: '以后每月也要付', ja: '翌月以降も毎月', en: 'Due every month' },
  },
  held: {
    title: { zh: '押金', ja: '敷金など', en: 'Deposit' },
    hint: { zh: '退租时结算', ja: '退去時に精算', en: 'Settled at move-out' },
  },
  spent: {
    title: { zh: '一次性费用', ja: '一時金', en: 'One-off fees' },
    hint: { zh: '付了通常不退', ja: '通常は返金なし', en: 'Usually not returned' },
  },
}
/** Splits the known total by what happens to the money. The parts always add up to fees.total. */
export function splitCosts(fees: Breakdown, lang: Lang): CostSplit[] {
  const sum = { living: 0, held: 0, spent: 0 }
  for (const x of fees.items)
    sum[x.code === 'firstRent' || x.code === 'mgmtFee' ? 'living' : x.refundable ? 'held' : 'spent'] +=
      x.amount ?? 0
  return (['living', 'held', 'spent'] as const).map((key) => ({
    key,
    amount: sum[key],
    title: parts[key].title[lang],
    hint: parts[key].hint[lang],
  }))
}

export const creditNote: Copy = {
  zh: '信誉分满分 100。租客确认的成交、五星评价和 24 小时内回复会加分，查实的举报和绕开平台私下交易会扣分。只有中介自己填报的成交不算。',
  ja: '信用スコアは100点満点です。借主が確認した成約、星5の評価、24時間以内の返信で上がり、事実と確認された通報や直接取引で下がります。会社の自己申告だけの成約は含みません。',
  en: 'Out of 100. Deals confirmed by tenants, five-star reviews and replies within 24 hours raise it. Upheld reports and off-platform deals lower it. Deals only the agent claims do not count.',
}
export const noReviews: Copy = {
  zh: '还没有租客评价',
  ja: 'まだ評価はありません',
  en: 'No tenant reviews yet',
}
