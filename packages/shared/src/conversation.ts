import type { Client } from './client.js'
import type { Message } from './domain.js'
import type { ThreadActivity } from './offer.js'

type Observer = {
  stream: (rows: Message[]) => void
  activity: (activity: ThreadActivity) => void
  read: () => void
  error: (cause: unknown) => void
  visible?: () => boolean
}

/** One in-flight fetch per thread. Queue events received during a fetch instead of dropping them. */
export function watchConversation(api: Client, id: string, person: string, observer: Observer) {
  let disposed = false,
    busy = false,
    queued = false,
    needsRead = false,
    failed = false
  let cursor: string | undefined,
    snapshot = ''
  const messages = new Map<string, Message>()
  const path = '/threads/' + id
  const visible = () => !disposed && (observer.visible?.() ?? true)
  async function refresh() {
    if (!visible()) return
    if (busy) {
      queued = true
      return
    }
    busy = true
    try {
      const [rows, activity] = await Promise.all([
        api.messages(id, cursor),
        api.get<ThreadActivity>(path + '/activity'),
      ])
      if (disposed) return
      for (const row of rows) {
        messages.set(row.id, row)
        if (row.senderId !== person && !row.readAt) needsRead = true
      }
      cursor = rows.at(-1)?.id ?? cursor
      if (rows.length || failed) observer.stream([...messages.values()])
      const next = JSON.stringify(activity)
      if (next !== snapshot || failed) {
        snapshot = next
        observer.activity(activity)
      }
      failed = false
      if (needsRead && visible()) {
        await api.post(path + '/read')
        needsRead = false
        if (!disposed) observer.read()
      }
    } catch (cause) {
      if (!disposed && !failed) observer.error(cause)
      failed = true
    } finally {
      busy = false
      if (queued) {
        queued = false
        void refresh()
      }
    }
  }
  const off = api.subscribe(id, refresh)
  void refresh()
  // Appointment changes and read receipts also arrive when no text messages are sent.
  const every = setInterval(refresh, 8000)
  return {
    refresh,
    close: () => {
      disposed = true
      clearInterval(every)
      off()
    },
  }
}
const drafts = new WeakMap<Client, Map<string, string>>()
export function threadDraft(api: Client, id: string, value?: string) {
  let local = drafts.get(api)
  if (!local) {
    local = new Map()
    drafts.set(api, local)
  }
  if (value !== undefined) {
    if (value) local.set(id, value)
    else local.delete(id)
  }
  return local.get(id) ?? ''
}
