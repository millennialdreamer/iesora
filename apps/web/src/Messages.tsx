import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Bell, CalendarDays, Languages, MessageCircle, Send, ShieldCheck } from 'lucide-react'
import {
  applicationStage,
  editableFees,
  feeDiff,
  jstDate,
  noticeLabel,
  noticePath,
  noticeText,
  phrases,
  pick,
  pendingApplication,
  statusLabel,
  tokyoTime,
  threadDraft,
  watchConversation,
  yen,
  type AgentQuote,
  type Breakdown,
  type Message,
  type Notice,
  type Thread,
  type ThreadActivity,
} from '@iesora/shared'
import { canTranslate, languageOf, translate } from './translator'
import { go, Dialog, Loading, Empty, useAction, useData, useShell } from './state'
import { ContactDialog, Costs } from './Detail'
import { Action, FileField, PrivateFile, RecordsList, ReportAction } from './Controls'
import { ViewingRow } from './Records'
import { PreviewArt } from './atlas/AtlasCard'
import './explore/messages.css'

export function Messages({ id }: { id: string }) {
  const { t, api, user, lang } = useShell(),
    l = pick(lang)
  const res = useData('threads', (a) => a.all<Thread>('/threads'))
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) res.reload()
    }, 12000)
    return () => clearInterval(timer)
  }, [api])
  if (!res.data) return <Loading {...res} />
  const active = res.data.find((q) => q.id === id)
  if (id && !active) return <Empty>404</Empty>
  const name = (q: Thread) =>
    q.inquiry.student.id === user?.id ? q.inquiry.agent.company : q.inquiry.student.nickname
  return (
    <div className={'im-shell' + (active ? ' im-open' : '')}>
      <aside className="im-inbox">
        <div className="head">
          <h1>{t('messages')}</h1>
          <a aria-label={t('notifications')} className="iv-more" href="/notifications">
            <Bell size={19} />
            {t('notifications')}
          </a>
        </div>
        {res.data.length ? (
          res.data.map((q) => {
            const draft = threadDraft(api, q.id),
              m = q.messages[0]
            return (
              <a
                key={q.id}
                className="im-peer"
                aria-current={q === active ? 'page' : undefined}
                href={'/messages/' + q.id}
              >
                <span>{name(q).slice(0, 1)}</span>
                <div>
                  <div className="head">
                    <h3>{name(q)}</h3>
                    <small>{tokyoTime(q.lastMessageAt)}</small>
                  </div>
                  <b>{q.inquiry.property.title}</b>
                  <p>
                    {draft
                      ? l('草稿 · ', '下書き · ', 'Draft · ') + draft
                      : (m?.body ?? (m?.fileKey ? t('photos') : t('chat')))}
                  </p>
                </div>
                {q.unreadCount > 0 && <i>{q.unreadCount}</i>}
              </a>
            )
          })
        ) : (
          <div className="iv-zero">
            <MessageCircle size={32} />
            <p>
              {l(
                '还没有会话。从房源页联系中介后，可以在这里继续沟通。',
                '物件の問い合わせはこちらに表示されます。',
                'Your conversations will appear here.',
              )}
            </p>
            <a href="/" className="iv-more">
              {t('browse')}
            </a>
          </div>
        )}
      </aside>
      {active && <Chat key={active.id} thr={active} name={name(active)} />}
    </div>
  )
}

function Chat({ thr, name }: { thr: Thread; name: string }) {
  const { api, t, lang, user, update, revision } = useShell(),
    { run, pending } = useAction(),
    l = pick(lang)
  const { inquiry, id } = thr
  const [body, setBody] = useState(() => threadDraft(api, id))
  const write = (value: string) => setBody(threadDraft(api, id, value))
  const [messages, set] = useState<Message[]>([]),
    [activity, change] = useState<ThreadActivity>()
  const [dialog, show] = useState<'book' | 'visit' | 'quote'>(),
    close = () => show(undefined)
  const [failed, fail] = useState(false)
  const live = useRef<ReturnType<typeof watchConversation> | null>(null)
  const contents = useRef<HTMLDivElement>(null),
    tracking = useRef(true)
  const detail = useData('chat-home/' + inquiry.property.id, (a) => a.detail(inquiry.property.id))
  const p = detail.data?.property,
    partner = user?.role === 'agent',
    v = activity?.viewing,
    a = activity?.application
  const quote = messages
    .slice()
    .reverse()
    .find((m) => m.quote)?.quote
  useEffect(() => {
    const channel = watchConversation(api, id, user!.id, {
      stream: set,
      activity: (v) => {
        change(v)
        fail(false)
      },
      read: update,
      error: () => fail(true),
      visible: () => !document.hidden,
    })
    live.current = channel
    const sync = () => void channel.refresh()
    document.addEventListener('visibilitychange', sync)
    return () => {
      channel.close()
      live.current = null
      document.removeEventListener('visibilitychange', sync)
    }
  }, [api, id, update, user?.id])
  useEffect(() => {
    void live.current?.refresh()
  }, [revision])
  useEffect(() => {
    const el = contents.current
    if (el && tracking.current) el.scrollTop = el.scrollHeight
  }, [messages.length])
  async function send(data: unknown) {
    await api.post('/threads/' + id + '/messages', data)
    tracking.current = true
    void live.current?.refresh()
  }
  const other = partner ? 'zh' : 'ja'
  const current = a && pendingApplication(a.status)
  const ongoing = v && ['confirmed', 'requested', 'rescheduling'].includes(v.status)
  return (
    <section className="im-room">
      <div className="im-head">
        <a className="link" aria-label={t('messages')} href="/messages">
          <ArrowLeft size={20} />
        </a>
        {p && (
          <a className="iv-image" href={'/rent/' + p.id}>
            <PreviewArt p={p} />
          </a>
        )}
        <div>
          <h2>{name}</h2>
          <a className="link" href={'/rent/' + inquiry.property.id}>
            {inquiry.property.title} {p && ' · ' + yen(p.monthly)}
          </a>
        </div>
        {!partner && <ReportAction targetType="inquiry" targetId={inquiry.id} />}
      </div>
      <div
        className="im-stream"
        aria-live="polite"
        ref={contents}
        onScroll={(e) => {
          const el = e.currentTarget
          tracking.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90
        }}
      >
        <p className="im-safe">
          <ShieldCheck size={16} /> {t('safety')}
        </p>
        {failed && (
          <button className="soft" onClick={() => void live.current?.refresh()}>
            {t('retry')}
          </button>
        )}
        {detail.error && <small>{detail.error}</small>}
        {!messages.length && activity && !partner && (
          <div className="iv-zero">
            <MessageCircle size={30} />
            <b>{l('有想确认的事吗？', '確認したいことはありますか？', 'What would you like to know?')}</b>
            <small>
              {l(
                '点下方常用问题，编辑后再发送。',
                '定型文を選んで編集できます。',
                'Select a quick question, edit, then send.',
              )}
            </small>
          </div>
        )}
        {messages.map((m, i) => {
          const mine = m.senderId === user?.id
          const previous =
            m.quote &&
            messages
              .slice(0, i)
              .reverse()
              .find((x) => x.quote)?.quote
          return (
            <div
              className={'im-bubble' + (mine ? ' im-mine' : '') + (m.quote ? ' im-bill' : '')}
              key={m.id}
            >
              <div>
                {m.quote ? (
                  <QuoteDetails
                    quote={m.quote}
                    original={previous?.costs ?? detail.data?.costs}
                    previous={!!previous}
                  />
                ) : m.fileKey ? (
                  <PrivateFile fileKey={m.fileKey} image />
                ) : (
                  <Said text={m.body || ''} id={m.id} mine={mine} />
                )}
              </div>
              <small>
                {tokyoTime(m.createdAt)}{' '}
                {mine ? (
                  activity?.readThrough && m.createdAt <= activity.readThrough && l('已读', '既読', 'Read')
                ) : (
                  <ReportAction targetType="message" targetId={m.id} />
                )}
              </small>
            </div>
          )
        })}
      </div>
      <div className="im-tools">
        <div
          className="im-quick"
          role="group"
          aria-label={l('常用问题', 'よく使う質問', 'Common questions')}
        >
          {v && (
            <button onClick={() => show('visit')}>
              <CalendarDays size={15} />
              {t('viewings')} · {statusLabel(v.status, lang)}
            </button>
          )}
          {p && !partner && !ongoing && <button onClick={() => show('book')}>{t('reserve')}</button>}
          {partner && detail.data && (
            <button onClick={() => show('quote')}>{l('发送报价', '見積もりを送る', 'Send quote')}</button>
          )}
          {a && (
            <a href={partner ? '/partner/applications/' + a.id : '/me/leases/' + a.id}>
              {applicationStage(a.status, lang)}
            </a>
          )}
          {p && !current && !partner && <a href={'/rent/' + p.id + '/apply'}>{t('leaseApply')}</a>}
          {!partner &&
            phrases(lang).map((q) => (
              <button key={q.show} onClick={() => write((body ? body + '\n' : '') + q.send)}>
                {q.show}
              </button>
            ))}
        </div>
        <form
          className="im-compose"
          onSubmit={(e) => {
            e.preventDefault()
            if (!body.trim()) return
            void run(async () => {
              await send({ type: 'text', body: body.trim() })
              write('')
            })
          }}
        >
          <FileField
            label={t('sendImage')}
            purpose="chat"
            onReady={(fileKey) => send({ type: 'image', fileKey })}
          />
          <textarea
            rows={Math.min(4, body.split('\n').length)}
            value={body}
            onChange={(e) => write(e.target.value)}
            disabled={pending}
            aria-label={t('messages')}
            maxLength={4000}
            placeholder={t('question')}
            onKeyDown={(e) => {
              if (!e.nativeEvent.isComposing && (e.ctrlKey || e.metaKey) && e.key === 'Enter')
                e.currentTarget.form?.requestSubmit()
            }}
          />
          {canTranslate() && body.trim() && languageOf(body) !== other && (
            <button
              type="button"
              aria-label={t('translate')}
              disabled={pending}
              onClick={() =>
                void run(async () =>
                  write((await translate(body, other, languageOf(body))) + '\n（' + body + '）'),
                )
              }
            >
              <Languages size={18} />
            </button>
          )}
          <button className="iv-primary" disabled={pending || !body.trim()} aria-label={t('send')}>
            <Send size={18} />
            <span>{t('send')}</span>
          </button>
        </form>
      </div>
      {dialog === 'visit' && v && (
        <Dialog title={t('viewings')} close={close}>
          <div className="flow">
            <ViewingRow v={v} partner={partner} />
          </div>
        </Dialog>
      )}
      {dialog === 'book' && p && (
        <ContactDialog p={p} kind="viewing" close={close} booked={() => void live.current?.refresh()} />
      )}
      {dialog === 'quote' && detail.data && (
        <QuoteForm
          id={id}
          original={quote?.costs ?? detail.data.costs}
          close={close}
          done={() => void live.current?.refresh()}
        />
      )}
    </section>
  )
}
function Said({ text, id, mine }: { text: string; id: string; mine: boolean }) {
  const { api, lang, t } = useShell(),
    { run, pending } = useAction()
  const [other, show] = useState<string>()
  const from = languageOf(text)
  return (
    <>
      <p>{text}</p>
      {other && <p className="said">{other}</p>}
      {!mine && (
        <button
          type="button"
          className="iv-more"
          disabled={pending}
          onClick={() =>
            other
              ? show(undefined)
              : void run(async () => {
                  if (canTranslate() && from !== lang) {
                    try {
                      show(await translate(text, lang, from))
                      return
                    } catch {
                      /* Fall back to the protected adapter below. */
                    }
                  }
                  const response = await api.post<{ text: string }>('/translations', {
                    targetType: 'message',
                    targetId: id,
                    field: 'body',
                    targetLocale: lang,
                  })
                  show(response.text)
                })
          }
        >
          {other ? pick(lang)('原文', '原文', 'Original') : t('translate')}
        </button>
      )}
    </>
  )
}
function QuoteForm({
  id,
  original,
  close,
  done,
}: {
  id: string
  original: Breakdown
  close: () => void
  done: () => void
}) {
  const { api, t, lang } = useShell(),
    l = pick(lang),
    { run, pending } = useAction()
  const [items, edit] = useState(() => editableFees(original))
  const total = items.reduce((sum, x) => sum + (x.amount ?? 0), 0)
  return (
    <Dialog title={l('发送报价', '見積もりを送る', 'Send quote')} close={close}>
      <form
        className="iv-picker"
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          void run(async () => {
            await api.post('/partner/threads/' + id + '/quote', {
              items,
              startDate: form.get('startDate'),
              overseas: form.get('overseas'),
              note: String(form.get('note') ?? '').trim() || undefined,
            })
            done()
            close()
          })
        }}
      >
        <p className="note">
          {l(
            '日元，免收的项目填 0。仅本次咨询可见。',
            '円単位、無料は 0。この相談内にのみ送信します。',
            'Enter yen or 0 for waived charges. Only this conversation will see the quote.',
          )}
        </p>
        <div className="iv-pair">
          {items.map((item, i) => (
            <label key={i}>
              {item.label || t(item.code)}
              <input
                type="number"
                name={item.code}
                value={item.amount ?? ''}
                min={item.code === 'firstRent' ? 1000 : 0}
                max={100000000}
                step={1}
                required
                inputMode="numeric"
                onChange={(e) => {
                  const v = e.target.value
                  edit((rows) => rows.map((x, j) => (i === j ? { ...x, amount: v ? Number(v) : null } : x)))
                }}
              />
            </label>
          ))}
        </div>
        <label>
          {l('起租日', '契約開始日', 'Lease start')}
          <input name="startDate" min={jstDate()} required type="date" />
        </label>
        <label>
          {l('海外审查', '海外審査', 'Apply from abroad')}
          <select name="overseas" defaultValue="unknown">
            <option value="unknown">{t('askAgent')}</option>
            <option value="yes">{l('可以', '可能', 'Yes')}</option>
            <option value="no">{l('不可以', '不可', 'No')}</option>
          </select>
        </label>
        <label>
          {t('note')}
          <textarea name="note" maxLength={500} />
        </label>
        <button className="iv-primary" disabled={pending}>
          {l('发送报价', '見積もりを送る', 'Send quote')} · {yen(total)}
        </button>
      </form>
    </Dialog>
  )
}
function QuoteDetails({
  quote,
  original,
  previous,
}: {
  quote: AgentQuote
  original?: Breakdown
  previous: boolean
}) {
  const { t, lang } = useShell(),
    l = pick(lang)
  const diff = original ? feeDiff(original, quote.costs) : []
  return (
    <div className="flow">
      <b>
        {l('中介报价', '見積もり', 'Agent quote')} · {quote.startDate}
      </b>
      <h2>{yen(quote.costs.total)}</h2>
      <p>
        {yen(quote.rent + quote.mgmtFee)} / {t('month')} · {l('海外审查', '海外審査', 'From abroad')}{' '}
        {quote.overseas === 'yes'
          ? l('可以', '可能', 'Yes')
          : quote.overseas === 'no'
            ? l('不可', '不可', 'No')
            : t('askAgent')}
      </p>
      {quote.note && <p>{quote.note}</p>}
      <details>
        <summary>{t('viewCosts')}</summary>
        {original && (
          <p>
            {previous
              ? l('与上次报价对比', '前回との比較', 'Vs. prior quote')
              : l('与房源标价对比', '掲載価格と比較', 'Vs. listing')}
          </p>
        )}
        {original && !diff.length && <small>{l('金额无变化', '金額の変更なし', 'No changes')}</small>}
        {diff.map(({ before, after, item }, i) => (
          <p key={i}>
            {item.label || t(item.code)} · {before === null ? '—' : yen(before)} →{' '}
            {after === null ? '—' : yen(after)}
          </p>
        ))}
        <Costs fees={quote.costs} />
      </details>
    </div>
  )
}

export function Notifications() {
  const { t, api, lang, user, update } = useShell()
  const partner = user?.role === 'agent'
  return (
    <div className="narrow flow">
      <div className="head">
        <h1>{t('notifications')}</h1>
        <Action work={() => api.post('/notifications/read', { all: true })} title={t('markRead')} />
      </div>
      <RecordsList<Notice> path="/notifications">
        {(n) => {
          const p = n.params
          const dest =
            n.type === 'followup'
              ? '/me/inquiries'
              : noticePath(n)
                ? noticePath(n)!
                : p.threadId
                  ? '/messages/' + p.threadId
                  : p.applicationId
                    ? partner
                      ? '/partner/applications'
                      : '/me/leases/' + p.applicationId
                    : p.statementId
                      ? '/partner/statements/' + p.statementId
                      : p.viewingId
                        ? (partner ? '/partner' : '/me') + '/viewings'
                        : p.reportId
                          ? '/me/reports'
                          : n.type.startsWith('agent.')
                            ? '/agent/apply'
                            : n.type.startsWith('property.')
                              ? '/partner/properties'
                              : partner
                                ? '/partner/inquiries'
                                : '/me/inquiries'
          return (
            <>
              <div className="head">
                <b>{noticeLabel(n.type, lang)}</b>
                {!n.readAt && <span className="tag">{t('unread')}</span>}
              </div>
              <p>{noticeText(n, lang) ?? (p.title || p.reason || p.result || p.month)}</p>
              <div className="head">
                <small>{tokyoTime(n.createdAt)}</small>
                <button
                  className="link"
                  onClick={async () => {
                    if (!n.readAt) await api.post('/notifications/read', { ids: [n.id] })
                    update()
                    go(dest)
                  }}
                >
                  {t('detailsLink')} →
                </button>
              </div>
            </>
          )
        }}
      </RecordsList>
    </div>
  )
}
