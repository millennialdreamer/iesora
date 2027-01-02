import {
  contact,
  dateOnly,
  jstDate,
  operationKey,
  pick,
  slots,
  validSlots,
  yen,
  type Channel,
  type Client,
  type Lang,
  type Property,
  type Slot,
} from '@iesora/shared'
import { sampleApi, sampleHome, sampleCosts, translation } from '../../../web/src/experience/catalog'

type Note = { at: number; body: string; author: 'me' | 'example' }
type Thread = { home: string; notes: Note[] }
type Tour = {
  id: string
  home: string
  at: number
  times: Slot[]
  mode: 'online' | 'onsite'
  channel: Channel
}
type Request = {
  id: string
  home: string
  at: number
  date: string
  people: number
  monthly: number
  initial: number
  partial: boolean
}
export type History = { saved: string[]; chats: Thread[]; tours: Tour[]; requests: Request[] }
type Storage = { get: () => string | null; put: (v: string) => void }
const fresh = (): History => ({ saved: [], chats: [], tours: [], requests: [] })
const validHome = (id: unknown) => typeof id === 'string' && !!sampleHome(id)
function load(storage: Storage): History {
  const raw = storage.get()
  if (!raw) return fresh()
  const v = JSON.parse(raw) as History
  const keep = <T extends { home: string }>(rows: T[]) => rows.filter((x) => x && validHome(x.home))
  return {
    saved: [...new Set(v.saved.filter(validHome))],
    chats: keep(v.chats).filter(
      (c) =>
        Array.isArray(c.notes) &&
        c.notes.length > 0 &&
        c.notes.every((n) => !!n && typeof n.body === 'string' && Number.isFinite(n.at)),
    ),
    tours: keep(v.tours).filter(
      (t) => slots.safeParse(t.times).success && ['online', 'onsite'].includes(t.mode),
    ),
    requests: keep(v.requests).filter(
      (x) => dateOnly.safeParse(x.date).success && Number.isInteger(x.people),
    ),
  }
}
function home(id: string) {
  const p = sampleHome(id)
  if (!p) throw Error('Unknown sample')
  return p
}
export function answer(p: Property, message: string, lang: Lang) {
  const l = pick(lang)
  if (/预约|看房|内見|見学|tour|viewing/i.test(message))
    return l(
      '可以点下方「预约看房」选时间。这里只演示流程。',
      '下の見学予約から日時を選べます。デモです。',
      'Choose a time under Book viewing. This is a demo.',
    )
  if (/駅|车站|步行|歩|通勤|station|walk/i.test(message))
    return l(
      '步行到最近的车站约 ' + p.walkMin + ' 分钟。',
      '最寄り駅までは徒歩約' + p.walkMin + '分です。',
      'The station is about ' + p.walkMin + ' min away on foot.',
    )
  const bill = sampleCosts(p.id)
  const initial = bill.unconfirmed.length
    ? l('部分费用待确认', '一部未確認', 'some items unconfirmed')
    : yen(bill.total)
  return l(
    '这套房每月支出 ' + yen(p.monthly) + '，入住费用 ' + initial + '。可在下方查看明细。',
    '月額 ' + yen(p.monthly) + '、初期費用 ' + initial + '。下の明細をご覧ください。',
    'Monthly ' + yen(p.monthly) + '. Move-in costs: ' + initial + '. See the breakdown below.',
  )
}

// Account-free experience. No token store, network writes or contact values in this model.
export function createHistory(storage: Storage, language: () => Lang) {
  let state: History,
    temporary = false
  try {
    state = load(storage)
  } catch {
    state = fresh()
    temporary = true
  }
  const listeners = new Set<() => void>()
  function save(patch: Partial<History>) {
    state = { ...state, ...patch }
    try {
      storage.put(JSON.stringify(state))
      temporary = false
    } catch {
      temporary = true
    }
    listeners.forEach((fn) => fn())
  }
  const addChat = (id: string, notes: Note[]) => {
    const before = state.chats.find((c) => c.home === id)?.notes ?? []
    save({
      chats: [
        { home: id, notes: [...before, ...notes].slice(-200) },
        ...state.chats.filter((c) => c.home !== id),
      ].slice(0, 100),
    })
  }
  const openChat = (id: string, message?: string) => {
    const p = home(id),
      l = pick(language())
    const body = message?.trim().slice(0, 2000)
    if (body)
      addChat(id, [
        { at: Date.now(), body, author: 'me' },
        { at: Date.now(), body: answer(p, body, language()), author: 'example' },
      ])
    else if (!state.chats.some((t) => t.home === id))
      addChat(id, [
        {
          at: Date.now(),
          author: 'example',
          body: l(
            '你好，想先了解费用、车站还是看房时间？',
            '費用、最寄り駅、見学のどれを確認しますか？',
            'Ask about costs, the nearest station or a viewing.',
          ),
        },
      ])
    return { threadId: id, inquiry: { id } }
  }
  const reserve = (
    id: string,
    times: Slot[],
    method: Channel,
    value: string,
    mode: 'onsite' | 'online',
  ) => {
    home(id)
    if (!contact.safeParse({ method, value: value.trim() }).success)
      throw Error(
        pick(language())('请检查联系方式', '連絡先を確認してください', 'Check your contact details'),
      )
    if (
      !slots.safeParse(times).success ||
      !validSlots(times) ||
      new Set(times.map((v) => v.startAt)).size !== times.length
    )
      throw Error(
        pick(language())(
          '请选择不同的有效时段',
          '別の時間帯を選択してください',
          'Choose different valid time slots',
        ),
      )
    const visit: Tour = { id: operationKey(), home: id, at: Date.now(), mode, times, channel: method }
    save({ tours: [visit, ...state.tours.filter((x) => x.home !== id)].slice(0, 100) })
  }
  const api: Client = {
    ...sampleApi,
    async translate(id, lang) {
      return { text: translation(home(id), lang), cached: true }
    },
    async inquire(id, message) {
      return openChat(id, message)
    },
    async reserve(id, times, method, value, mode) {
      reserve(id, times, method, value, mode)
      return {}
    },
  }
  return {
    read: () => state,
    temporary: () => temporary,
    subscribe: (fn: () => void) => {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
    toggle: (id: string) => {
      home(id)
      save({ saved: state.saved.includes(id) ? state.saved.filter((x) => x !== id) : [id, ...state.saved] })
      return !temporary && state.saved.includes(id)
    },
    apply: (id: string, date: string, people: number) => {
      const p = home(id),
        bill = sampleCosts(id)
      if (
        !dateOnly.safeParse(date).success ||
        date < jstDate() ||
        !Number.isInteger(people) ||
        people < 1 ||
        people > 9
      )
        throw Error('Invalid demo application')
      if (state.requests.some((x) => x.home === id)) return false
      const request: Request = {
        id: operationKey(),
        home: id,
        at: Date.now(),
        date,
        people,
        monthly: p.monthly,
        initial: bill.total,
        partial: !!bill.unconfirmed.length,
      }
      save({ requests: [request, ...state.requests] })
      return true
    },
    cancelTour: (id: string) => save({ tours: state.tours.filter((x) => x.id !== id) }),
    withdraw: (id: string) => save({ requests: state.requests.filter((x) => x.id !== id) }),
    clear: () => save(fresh()),
    openChat,
    reserve,
    api,
  }
}
export type DemoHistory = ReturnType<typeof createHistory>
