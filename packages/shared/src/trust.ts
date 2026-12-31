import type { z } from 'zod'
import type { Agent, Lang, Property } from './domain.js'
import { pick } from './finderText.js'
import { knownInitial } from './atlasBudget.js'
import type { roommateHabits, roommateInput } from './validation.js'

export type RoommateInput = z.input<typeof roommateInput>
export type Habit = (typeof roommateHabits)[number]
export type RoommateCard = Omit<RoommateInput, 'contact' | 'habits'> & {
  id: string
  nickname: string
  habits: Habit[]
  /** Filled in only once both sides have said yes. */
  contact: string | null
  hello: 'sent' | 'received' | 'accepted' | 'declined' | null
  text: string | null
}
export type Roommates = {
  school: string | null
  verified: boolean
  mine: RoommateCard | null
  items: RoommateCard[]
}
export const habitText = (h: Habit, lang: Lang) => {
  const l = pick(lang)
  return {
    quiet: l('喜欢安静', '静かが好き', 'Quiet'),
    early: l('早睡早起', '朝型', 'Early riser'),
    late: l('睡得晚', '夜型', 'Night owl'),
    cook: l('常做饭', '自炊する', 'Cooks often'),
    nosmoke: l('不抽烟', '禁煙', 'Non-smoker'),
    pet: l('有宠物', 'ペットあり', 'Has a pet'),
    clean: l('爱干净', 'きれい好き', 'Tidy'),
    guests: l('偶尔有朋友来', '友人が来ることも', 'Friends visit'),
  }[h]
}
/** Only addresses issued by Japanese academic institutions end in .ac.jp. */
export const schoolMail = (email?: string | null) =>
  !!email && /@([a-z0-9-]+\.)*[a-z0-9-]+\.ac\.jp$/i.test(email)

export function replyText(agent: Pick<Agent, 'replyMinutes'>, lang: Lang) {
  const n = agent.replyMinutes
  if (n == null) return ''
  const l = pick(lang)
  if (n <= 60) return l('通常 1 小时内回复', '通常1時間以内に返信', 'Usually replies within an hour')
  const hours = Math.ceil(n / 60)
  if (hours <= 24)
    return l(
      '通常 ' + hours + ' 小时内回复',
      '通常' + hours + '時間以内に返信',
      'Usually replies within ' + hours + ' hours',
    )
  const days = Math.ceil(hours / 24)
  return l(
    '通常 ' + days + ' 天内回复',
    '通常' + days + '日以内に返信',
    'Usually replies within ' + days + ' days',
  )
}

/** Warning signs found when a listing is submitted. Stored as `code:value`, one per semicolon. */
export type Suspicion = 'price' | 'photo' | 'leased'
export function suspicionText(note: string | null | undefined, lang: Lang) {
  const l = pick(lang)
  return (note ?? '')
    .split(';')
    .map((x) => x.split(':') as [string, string?])
    .flatMap(([code, value]) =>
      code === 'price'
        ? [
            l(
              '价格只有附近同户型的 ' + value + '%',
              '周辺の同じ間取りの' + value + '%の価格',
              'Priced at ' + value + '% of similar homes nearby',
            ),
          ]
        : code === 'photo'
          ? [
              l(
                '照片和别家房源「' + value + '」一样',
                '写真が他社の「' + value + '」と同じ',
                'Same photo as another agency’s “' + value + '”',
              ),
            ]
          : code === 'leased'
            ? [l('同一间房最近已经租掉', '同じ部屋が最近成約済み', 'The same room was let recently')]
            : [],
    )
}
export function median(values: readonly number[]) {
  const v = [...values].sort((a, b) => a - b)
  return v.length ? (v[(v.length - 1) >> 1]! + v[v.length >> 1]!) / 2 : undefined
}

const room = (p: Property) =>
  [
    p.buildingName?.replace(/\s/g, '') || p.lat.toFixed(5) + ',' + p.lng.toFixed(5),
    p.floor,
    p.layout,
    p.sizeSqm,
  ].join('|')
export type Offer = {
  id: string
  company: string
  monthly: number
  initial?: number
  replyMinutes?: number | null
}
/** One card per real room. Several agencies may advertise it; the cheapest to enter leads. */
export function mergeSame<T extends Property>(rows: readonly T[]): (T & { offers?: Offer[] })[] {
  const groups = new Map<string, T[]>()
  for (const p of rows) {
    const list = groups.get(room(p)) ?? []
    list.push(p)
    groups.set(room(p), list)
  }
  return [...groups.values()]
    .map((list) => {
      // Two units on one floor from a single agency are different homes, not a duplicate.
      if (new Set(list.map((p) => p.agent.id)).size < 2) return list
      const cost = (p: T) => knownInitial(p) ?? Infinity
      const sorted = [...list].sort((a, b) => a.monthly - b.monthly || cost(a) - cost(b))
      const lead = sorted[0]!
      return [
        {
          ...lead,
          offers: sorted.map((p) => ({
            id: p.id,
            company: p.agent.company,
            monthly: p.monthly,
            initial: knownInitial(p),
            replyMinutes: p.agent.replyMinutes,
          })),
        },
      ]
    })
    .flat()
}
