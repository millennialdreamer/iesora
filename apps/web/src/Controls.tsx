import { Calendar } from './looks/parts'
import { useEffect, useState, type ReactNode } from 'react'
import { UploadCloud } from 'lucide-react'
import {
  pick,
  channels,
  statusLabel,
  jstDate,
  makeSlot,
  slotTimes,
  tokyoTime,
  type Channel,
  type Contact,
  type Purpose,
  type Slot,
} from '@iesora/shared'
import { Dialog, Empty, Loading, useAction, useData, useShell } from './state'

export const textOf = (fd: FormData, key: string) => String(fd.get(key) ?? '').trim()
export { statusLabel }
export function Status({ value }: { value: string }) {
  const { lang } = useShell()
  return <span className={'status ' + value}>{statusLabel(value, lang)}</span>
}
export function RecordsList<T extends { id: string }>({
  path,
  focus,
  children,
}: {
  focus?: string
  path: string
  children: (item: T) => ReactNode
}) {
  const { lang } = useShell(),
    l = pick(lang)
  const listing = /^\/(partner|admin)\/properties(\?|$)/.test(path)
  const [page, change] = useState<{ path: string; history: string[] }>({ path, history: [] })
  const cursors = page.path === path ? page.history : []
  const cursor = cursors.at(-1)
  const data = useData(path + (focus || cursor || ''), async (a) =>
    focus
      ? { items: [await a.get<T>(path + '/' + encodeURIComponent(focus))], nextCursor: null }
      : listing
        ? a.list<T>(path + (path.includes('?') ? '&' : '?') + 'limit=15', cursor)
        : { items: await a.all<T>(path), nextCursor: null },
  )
  return !data.data ? (
    <Loading {...data} />
  ) : (
    <div className="records flow">
      {!data.data.items.length && <Empty />}
      {listing && (
        <div className="head">
          <button
            className="soft"
            disabled={!cursor}
            onClick={() => change({ path, history: cursors.slice(0, -1) })}
          >
            {l('上一页', '前へ', 'Previous')}
          </button>
          <span>{cursors.length + 1}</span>
          <button
            className="soft"
            disabled={!data.data.nextCursor}
            onClick={() => change({ path, history: [...cursors, data.data!.nextCursor!] })}
          >
            {l('下一页', '次へ', 'Next')}
          </button>
        </div>
      )}
      {data.data.items.map((row) => (
        <article key={row.id} className="record flow">
          {children(row)}
        </article>
      ))}
    </div>
  )
}
export function Action({
  title,
  work,
  tone = 'soft',
  disabled = false,
}: {
  title: string
  work: () => Promise<unknown>
  tone?: string
  disabled?: boolean
}) {
  const { pending, run } = useAction(),
    { t, toast, update } = useShell()
  return (
    <button
      type="button"
      className={tone}
      disabled={pending || disabled}
      onClick={() =>
        run(async () => {
          await work()
          update()
          toast(t('done'))
        })
      }
    >
      {title}
    </button>
  )
}
export function ConfirmAction({
  title,
  children,
  work,
  tone = 'soft',
  confirm,
}: {
  title: string
  children?: ReactNode
  work: (fd: FormData) => Promise<unknown>
  tone?: string
  confirm?: string
}) {
  const [open, set] = useState(false)
  const { pending, run } = useAction(),
    { t, toast, update } = useShell()
  return (
    <>
      <button type="button" className={tone} onClick={() => set(true)}>
        {title}
      </button>
      {open && (
        <Dialog title={title} close={() => set(false)}>
          <form
            className="flow"
            onSubmit={(e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget)
              void run(async () => {
                await work(fd)
                update()
                set(false)
                toast(t('done'))
              })
            }}
          >
            {children}
            <div className="actions">
              <button type="button" className="outline" onClick={() => set(false)}>
                {t('cancel')}
              </button>
              <button className="btn" disabled={pending}>
                {confirm ?? t('confirm')}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  )
}
export function Reason({
  title,
  path,
  field = 'reason',
  extra = {},
  required = true,
}: {
  title: string
  path: string
  field?: string
  extra?: object
  required?: boolean
}) {
  const { api, t } = useShell()
  return (
    <ConfirmAction
      title={title}
      work={(fd) => api.post(path, { [field]: textOf(fd, field) || undefined, ...extra })}
    >
      <label>
        {t(field === 'note' ? 'note' : field === 'result' ? 'result' : 'reason')}
        <textarea required={required} maxLength={1000} name={field} />
      </label>
    </ConfirmAction>
  )
}
export function PrivateFile({
  fileKey,
  label,
  image = false,
}: {
  fileKey: string
  label?: string
  image?: boolean
}) {
  const { t, api } = useShell()
  const [url, set] = useState('')
  const { run } = useAction()
  useEffect(() => {
    if (!image) return
    let alive = true
    const load = () =>
      api
        .url(fileKey)
        .then((v) => {
          if (alive) set(v)
        })
        .catch(() => {})
    void load()
    const timer = setInterval(load, 270000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [image, fileKey, api])
  if (image && url)
    return (
      <a target="_blank" rel="noreferrer" href={url}>
        <img loading="lazy" src={url} className="private-image" alt={label || t('attachment')} />
      </a>
    )
  return (
    <button
      type="button"
      className="link fit"
      onClick={() =>
        run(async () => {
          const signed = await api.url(fileKey)
          const a = document.createElement('a')
          a.href = signed
          a.target = '_blank'
          a.rel = 'noreferrer'
          a.click()
        })
      }
    >
      {label ?? t('attachment')} ↗
    </button>
  )
}
export function FileField({
  purpose,
  accept = 'image/jpeg,image/png,image/webp',
  onReady,
  label,
  required = false,
}: {
  purpose: Purpose
  accept?: string
  onReady: (key: string) => void | Promise<void>
  label: string
  required?: boolean
}) {
  const { t, api } = useShell(),
    { pending, run } = useAction()
  const [finished, set] = useState(false)
  return (
    <label className="filefield">
      <span className="flex">
        <UploadCloud size={17} />
        {label} {pending ? t('loading') : finished ? '✓' : ''}
      </span>
      <input
        type="file"
        required={required}
        disabled={pending}
        accept={accept}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (!file) return
          set(false)
          void run(async () => {
            const { fileKey } = await api.upload(
              file,
              purpose,
              file.name.toLowerCase().endsWith('.csv') ? 'text/csv' : file.type,
            )
            await onReady(fileKey)
            set(true)
          })
        }}
      />
    </label>
  )
}
export function ContactFields({ optional = false }: { optional?: boolean }) {
  const { user, t } = useShell()
  const [method, set] = useState<Channel>(user?.email ? 'email' : user?.phone ? 'phone' : 'wechat')
  const hint = optional
    ? ''
    : (user?.contacts?.find((c) => c.method === method)?.value ??
      (method === 'email' ? user?.email : method === 'phone' ? user?.phone : ''))
  return (
    <div className="flow">
      <label>
        {t('contact')} {optional && ' · ' + t('optional')}
        <select name="method" value={method} onChange={(e) => set(e.target.value as Channel)}>
          {channels.map((c) => (
            <option key={c} value={c}>
              {t(c)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t(method)}
        <input
          key={method}
          name="contact"
          defaultValue={hint ?? ''}
          required={!optional}
          type={method === 'email' ? 'email' : method === 'phone' ? 'tel' : 'text'}
        />
      </label>
      <small>{t('privateContact')}</small>
    </div>
  )
}
export function readContact(fd: FormData): Contact {
  return { method: textOf(fd, 'method') as Channel, value: textOf(fd, 'contact') }
}
export function SlotFields() {
  const { t } = useShell()
  const day = (n: number) => jstDate(new Date(Date.now() + n * 86400000))
  const [slots, set] = useState([day(1) + 'T14:00'])
  const [at, open] = useState(0)
  const [date = '', time = ''] = (slots[at] ?? slots[0]!).split('T')
  const edit = (value: string) => set((all) => all.map((x, i) => (i === at ? value : x)))
  return (
    <div className="flow lk-slots">
      <small>{t('slotHint')}</small>
      <div className="chips">
        {slots.map((x, i) => (
          <button type="button" className="chip" key={i} aria-pressed={i === at} onClick={() => open(i)}>
            {t('slot')} {i + 1} · {Number(x.slice(5, 7))}/{Number(x.slice(8, 10))} {x.slice(11)}
            <input type="hidden" name="slot" value={x} />
          </button>
        ))}
        {slots.length < 3 && (
          <button
            type="button"
            className="link"
            onClick={() => {
              set([...slots, day(Math.min(14, slots.length + 1)) + 'T14:00'])
              open(slots.length)
            }}
          >
            ＋ {t('addSlot')}
          </button>
        )}
        {slots.length > 1 && (
          <button
            type="button"
            className="link"
            aria-label={'− ' + t('slot') + ' ' + (at + 1)}
            onClick={() => {
              set(slots.filter((_, i) => i !== at))
              open(0)
            }}
          >
            −
          </button>
        )}
      </div>
      <Calendar key={at} value={date} min={day(1)} max={day(14)} set={(d) => edit(d + 'T' + time)} />
      <div className="chips">
        {slotTimes.map((x) => (
          <button
            type="button"
            className="chip"
            key={x}
            aria-pressed={x === time}
            onClick={() => edit(date + 'T' + x)}
          >
            {x}
          </button>
        ))}
      </div>
    </div>
  )
}
export const readSlots = (fd: FormData) => fd.getAll('slot').map((v) => makeSlot(String(v)))
export const slotText = (s: Slot) => tokyoTime(s.startAt) + ' – ' + tokyoTime(s.endAt).slice(11) + ' JST'
const reportText = (target: string, lang: 'zh' | 'ja' | 'en') =>
  target === 'property'
    ? { zh: '举报这套房源', ja: 'この物件を通報', en: 'Report this listing' }[lang]
    : undefined
export function ReportAction({
  targetType,
  targetId,
}: {
  targetType: 'agent' | 'property' | 'inquiry' | 'message' | 'user'
  targetId: string
}) {
  const { t, api, lang, user, login } = useShell()
  const [key, setKey] = useState('')
  if (!user)
    return (
      <button type="button" className="link" onClick={login}>
        {reportText(targetType, lang) ?? t('report')}
      </button>
    )
  const title = targetType === 'inquiry' ? t('outside') : (reportText(targetType, lang) ?? t('report'))
  return (
    <ConfirmAction
      title={title}
      tone="link"
      confirm={t('submitReport')}
      work={async (fd) => {
        await api.post('/reports', {
          targetType,
          targetId,
          reason: textOf(fd, 'reason'),
          note: textOf(fd, 'note'),
          evidenceKeys: key ? [key] : [],
        })
        setKey('')
      }}
    >
      <label>
        {t('reason')}
        <select name="reason">
          {['bypass', 'fake_listing', 'fraud', 'harassment', 'other'].map((k) => (
            <option key={k} value={k}>
              {k === 'bypass' ? t('outside') : statusLabel(k, lang)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('note')}
        <textarea name="note" />
      </label>
      <FileField
        purpose="evidence"
        label={t('evidence')}
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onReady={setKey}
      />
    </ConfirmAction>
  )
}
