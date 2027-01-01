import { unpackInventory, type Inventory, type Catalog } from './inventory.js'
import type { Rate } from './money.js'
import type { RoommateInput, Roommates } from './trust.js'
import type { Around } from './around.js'
import type { Frequency, RateInput, SearchAlert, SharedBrief, SharedList } from './plans.js'
import type {
  Breakdown,
  Channel,
  Contact,
  Features,
  Filter,
  Inquiry,
  Lang,
  Me,
  Message,
  Page,
  Property,
  PropertyDetail,
  Purpose,
  Session,
  Slot,
  User,
} from './domain.js'
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
  }
}
export function queryString(filter: object) {
  return Object.entries(filter)
    .filter(([, v]) => v != null && String(v) !== '')
    .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v)))
    .join('&')
}
function identity(identifier: string) {
  return { destination: identifier.trim(), channel: identifier.includes('@') ? 'email' : 'sms' }
}
export const operationKey = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
export function createApi(
  origin: string,
  initial?: string | null,
  onUnauthorized?: () => void,
  onToken?: (newToken: string) => void,
) {
  const base = origin.replace(/\/$/, '')
  let token = initial
  let refreshing: Promise<string> | undefined
  const asset = (path: string) =>
    !path || /^https?:\/\//.test(path) ? path : base.replace(/\/api\/v1$/, '') + path
  async function send<T>(
    path: string,
    method = 'GET',
    body?: unknown,
    key?: string,
    refresh = true,
    inquiryVersion?: string,
  ): Promise<T> {
    const prior = token
    const headers: Record<string, string> = { Accept: 'application/json' }
    if ((prior && !path.startsWith('/auth/')) || (prior && path.startsWith('/auth/logout')))
      headers.Authorization = 'Bearer ' + prior
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (key) headers['Idempotency-Key'] = key
    if (inquiryVersion) headers['X-Inquiry-Version'] = inquiryVersion
    const res = await fetch(base + path, {
      credentials: 'include',
      headers,
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (
      res.status === 401 &&
      refresh &&
      prior &&
      (!path.startsWith('/auth/') || path.startsWith('/auth/logout'))
    ) {
      try {
        if (token === prior) await renew()
      } catch (e) {
        onUnauthorized?.()
        throw e
      }
      return send<T>(path, method, body, key, false, inquiryVersion)
    }
    if (!res.ok) {
      const { error } = (await res.json().catch(() => ({}))) as {
        error?: { code: string; message: string; details?: unknown }
      }
      const detail = Array.isArray(error?.details) ? error.details[0] : null
      throw new ApiError(
        error?.code || 'network',
        res.status,
        (error?.message || 'HTTP ' + res.status) +
          (detail ? ' · ' + [detail.field, detail.message].filter(Boolean).join(' ') : ''),
        error?.details,
      )
    }
    return res.json() as Promise<T>
  }
  async function renew() {
    if (!refreshing)
      refreshing = send<{ accessToken: string }>('/auth/refresh', 'POST', {}, undefined, false)
        .then((r) => {
          token = r.accessToken
          onToken?.(token)
          return token
        })
        .finally(() => {
          refreshing = undefined
        })
    return refreshing
  }
  const get = <T>(path: string) => send<T>(path)
  const post = <T = unknown>(path: string, data: unknown = {}, key?: string) =>
    send<T>(path, 'POST', data, key)
  const patch = <T = unknown>(path: string, data: unknown) => send<T>(path, 'PATCH', data)
  async function list<T>(path: string, cursor?: string) {
    return get<Page<T>>(
      path + (cursor ? (path.includes('?') ? '&' : '?') + 'cursor=' + encodeURIComponent(cursor) : ''),
    )
  }
  let snapshot: Promise<Catalog> | undefined
  let expires = 0
  function discover(fresh = false) {
    if (fresh || !snapshot || Date.now() > expires) {
      expires = Date.now() + 60000
      snapshot = get<Inventory>('/discovery')
        .then(unpackInventory)
        .catch((error) => {
          snapshot = undefined
          throw error
        })
    }
    return snapshot
  }
  async function all<T>(path: string) {
    // The full map must not page through 185 separate listing searches.
    if (path === '/properties?mode=all&limit=50') return (await discover()).homes as T[]
    const rows: T[] = []
    let cursor: string | undefined
    do {
      const res = await list<T>(path, cursor)
      rows.push(...res.items)
      cursor = res.nextCursor ?? undefined
    } while (cursor)
    return rows
  }
  async function upload(file: Blob, purpose: Purpose, mime = file.type) {
    const { fileKey, uploadUrl } = await post<{ fileKey: string; uploadUrl: string }>('/files/presign', {
      purpose,
      mime,
      size: file.size,
    })
    const r = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': mime },
      body: file,
      credentials: 'omit',
    })
    if (!r.ok) throw new ApiError('file', r.status, '文件上传失败')
    return post<{ fileKey: string; url?: string }>('/files/' + fileKey + '/complete')
  }
  function subscribe(threadId: string, onChange: () => void) {
    let closed = false,
      ws: WebSocket | undefined,
      poll: ReturnType<typeof setInterval> | undefined,
      reconnect: ReturnType<typeof setTimeout> | undefined
    const fallback = () => {
      if (!closed && !poll) poll = setInterval(onChange, 5000)
    }
    const connect = () => {
      if (closed) return
      fallback()
      try {
        const wsBase = (base.startsWith('/') ? globalThis.location.origin + base : base).replace(
          /^http/,
          'ws',
        )
        ws = new WebSocket(wsBase + '/ws')
        ws.onopen = () => ws?.send(JSON.stringify({ accessToken: token }))
        ws.onmessage = (e) => {
          const event = JSON.parse(String(e.data))
          if (event.type === 'ready') {
            clearInterval(poll)
            poll = undefined
            onChange()
          }
          if (event.type === 'message' && event.threadId === threadId) onChange()
        }
        ws.onclose = () => {
          if (!closed) {
            fallback()
            reconnect = setTimeout(connect, 10000)
          }
        }
        ws.onerror = () => ws?.close()
      } catch {
        fallback()
      }
    }
    connect()
    return () => {
      closed = true
      clearTimeout(reconnect)
      clearInterval(poll)
      ws?.close()
    }
  }
  return {
    base,
    discover,
    personalJourney: async () => {
      const [viewings, applications, inquiries] = await Promise.all([
        all<import('./domain.js').Viewing>('/me/viewings?limit=50'),
        all<import('./domain.js').Application>('/me/applications?limit=50'),
        all<Inquiry>('/me/inquiries?limit=50'),
      ])
      return { viewings, applications, inquiries }
    },
    asset,
    get,
    send,
    post,
    patch,
    list,
    all,
    upload,
    subscribe,
    renew,
    features: () => get<Features>('/system/features'),
    requestCode: (id: string) => post<{ expiresInSec: number }>('/auth/codes', identity(id)),
    login: (id: string, code: string, locale: Lang, totp?: string) =>
      post<Session>('/auth/verify', { ...identity(id), code, locale, totp: totp || undefined }),
    google: (idToken: string, locale: Lang, totp?: string) =>
      post<Session>('/auth/google', { idToken, locale, totp: totp || undefined }),
    me: async () => {
      const me = await get<Me>('/me')
      return { ...me.user, agent: me.agent }
    },
    saveProfile: async (input: unknown) => (await patch<{ user: User }>('/me', input)).user,
    properties: async (filter: Filter = {}) => {
      if (
        Object.keys(filter).every((k) => ['limit', 'sort', 'agentId'].includes(k)) &&
        (!filter.sort || filter.sort === 'newest')
      ) {
        const { homes } = await discover(true)
        return filter.agentId ? homes.filter((p) => p.agentId === filter.agentId) : homes
      }
      return all<Property>('/properties?' + queryString(filter))
    },
    detail: (id: string) => get<PropertyDetail>('/properties/' + id),
    property: async (id: string) => (await get<PropertyDetail>('/properties/' + id)).property,
    rate: () => get<Rate>('/rates/cny'),
    roommates: () => get<Roommates>('/roommates'),
    saveRoommate: (input: RoommateInput) => send<Roommates>('/roommates/me', 'PUT', input),
    hello: (id: string, text: string) => post<Roommates>('/roommates/' + id + '/hello', { text }),
    answerHello: (id: string, accept: boolean) =>
      post<Roommates>('/roommates/' + id + '/answer', { accept }),
    searches: async () => (await get<{ items: SearchAlert[] }>('/me/searches')).items,
    saveSearch: (input: { name: string; query: string; frequency?: Frequency }) =>
      post<SearchAlert>('/me/searches', input),
    editSearch: (id: string, input: { name?: string; frequency?: Frequency }) =>
      patch<SearchAlert>('/me/searches/' + id, input),
    removeSearch: (id: string) => send('/me/searches/' + id, 'DELETE'),
    lists: async () => (await get<{ items: SharedBrief[] }>('/me/lists')).items,
    shareList: (title: string, propertyIds: string[]) =>
      post<{ id: string }>('/me/lists', { title, propertyIds }),
    editList: (id: string, title: string, propertyIds: string[]) =>
      send<{ id: string }>('/me/lists/' + id, 'PUT', { title, propertyIds }),
    removeList: (id: string) => send('/me/lists/' + id, 'DELETE'),
    sharedList: (id: string) => get<SharedList>('/shared/' + id),
    rateHome: (id: string, input: RateInput) => post<SharedList>('/shared/' + id + '/notes', input),
    around: (id: string) => get<Around>('/properties/' + id + '/around'),
    costs: (id: string) => get<Breakdown>('/properties/' + id + '/costs'),
    favorite: (id: string, save: boolean) =>
      send<{ isFavorite: boolean }>('/properties/' + id + '/favorite', save ? 'PUT' : 'DELETE'),
    favorites: () => all<Property>('/me/favorites'),
    translate: (id: string, lang: Lang) =>
      post<{ text: string; cached: boolean }>('/translations', {
        targetType: 'property',
        targetId: id,
        field: 'description',
        targetLocale: lang,
      }),
    inquire: (id: string, message?: string, contact?: Contact, key = operationKey()) =>
      post<{ threadId: string; inquiry: { id: string } }>(
        '/properties/' + id + '/inquiries',
        { message: message || undefined, contact },
        key,
      ),
    outcome: (
      q: Pick<Inquiry, 'id' | 'updatedAt'>,
      body: { outcome: Exclude<Inquiry['userOutcome'], 'pending'>; bypassReported: boolean; note?: string },
    ) => send('/me/inquiries/' + q.id + '/outcome', 'POST', body, undefined, true, q.updatedAt),
    reserve: (
      id: string,
      candidateSlots: Slot[],
      method: Channel,
      value: string,
      mode: 'onsite' | 'online',
      note?: string,
      key = operationKey(),
    ) =>
      post(
        '/properties/' + id + '/viewings',
        { mode, candidateSlots, contact: { method, value }, note: note || undefined },
        key,
      ),
    apply: (id: string, data: unknown, key = operationKey()) =>
      post<{ application: { id: string } }>('/properties/' + id + '/applications', data, key),
    messages: async (id: string, afterId?: string) => {
      const path = '/threads/' + id + '/messages?limit=50' + (afterId ? '&afterId=' + afterId : '')
      if (afterId) return all<Message>(path)
      let batch = await list<Message>(path)
      const messages = batch.items.slice()
      while (batch.nextCursor) {
        batch = await list<Message>(path, batch.nextCursor)
        messages.unshift(...batch.items)
      }
      return messages
    },
    url: async (key: string) => (await get<{ url: string }>('/files/' + key + '/url')).url,
  }
}
export type Client = ReturnType<typeof createApi>
