import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Languages, MessageCircle, ShieldCheck, Send } from 'lucide-react'
import {
  noticeLabel,
  noticePath,
  noticeText,
  phrases,
  pick,
  tokyoTime,
  type Message,
  type Thread,
  type Notice,
} from '@iesora/shared'
import { canTranslate, languageOf, translate } from './translator'
import { useAction, useData, useShell, Loading, Empty, go } from './state'
import { Action, FileField, PrivateFile, RecordsList, ReportAction } from './Controls'
export function Messages({ id }: { id: string }) {
  const { t, api, user } = useShell()
  const res = useData('threads', (a) => a.all<Thread>('/threads'))
  useEffect(() => {
    if (id) return
    const timer = setInterval(res.reload, 5000)
    return () => clearInterval(timer)
  }, [id, api])
  if (!res.data) return <Loading {...res} />
  const thr = res.data.find((q) => q.id === id)
  if (id && !thr) return <Empty>404</Empty>
  const name = (q: Thread) =>
    q.inquiry.student.id === user?.id ? q.inquiry.agent.company : q.inquiry.student.nickname
  return (
    <div className="narrow flow">
      {thr ? (
        <>
          <a href="/messages" className="link fit">
            <ArrowLeft size={17} />
            {t('messages')}
          </a>
          <div className="head">
            <h2>{name(thr)}</h2>
            <a className="link" href={'/rent/' + thr.inquiry.property.id}>
              {thr.inquiry.property.title}
            </a>
          </div>
          <Chat id={id} inquiryId={thr.inquiry.id} />
        </>
      ) : (
        <>
          <h1>{t('messages')}</h1>
          {res.data.length ? (
            res.data.map((q) => (
              <a className="box flow" key={q.id} href={'/messages/' + q.id}>
                <div className="head">
                  <h3>
                    <MessageCircle size={16} /> {name(q)}　
                    {q.unreadCount > 0 && <span className="badge">{q.unreadCount}</span>}
                  </h3>
                  <small>{tokyoTime(q.lastMessageAt)}</small>
                </div>
                <strong>{q.inquiry.property.title}</strong>
                <p className="muted clip">
                  {q.messages[0]?.body ?? (q.messages[0]?.fileKey ? t('photos') : t('chat'))}
                </p>
              </a>
            ))
          ) : (
            <Empty />
          )}
        </>
      )}
    </div>
  )
}
function Chat({ id, inquiryId }: { id: string; inquiryId: string }) {
  const { lang, api, user, t, toast, update } = useShell()
  const [messages, set] = useState<Message[]>([])
  const [body, write] = useState('')
  const { pending, run } = useAction()
  const end = useRef<HTMLDivElement>(null),
    latest = useRef<string>(undefined)
  const sync = useCallback(async () => {
    const items = await api.messages(id, latest.current)
    if (!items.length) return
    set((prev) => Array.from(new Map([...prev, ...items].map((m) => [m.id, m])).values()))
    latest.current = items.at(-1)?.id
    if (items.some((m) => m.senderId !== user?.id && !m.readAt)) {
      await api.post('/threads/' + id + '/read')
      update()
    }
  }, [api, id, update, user?.id])
  useEffect(() => {
    let current = true
    const refresh = () =>
      void sync().catch(() => {
        if (current) toast(t('error'))
      })
    refresh()
    const off = api.subscribe(id, refresh)
    return () => {
      current = false
      off()
    }
  }, [sync, api, id, toast])
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' })
  }, [messages.length])
  async function send(data: unknown) {
    await api.post('/threads/' + id + '/messages', data)
    await sync()
  }
  return (
    <section className="chat-box box flow">
      <div className="safety">
        <ShieldCheck size={20} />
        {t('safety')}
      </div>
      <div className="scroll-messages" aria-live="polite">
        {messages.map((m) => (
          <div className={'bubble' + (m.senderId === user?.id ? ' mine' : '')} key={m.id}>
            {m.fileKey ? <PrivateFile fileKey={m.fileKey} image /> : <Said text={m.body ?? ''} />}
            <small>
              {tokyoTime(m.createdAt)}{' '}
              {m.senderId !== user?.id && <ReportAction targetType="message" targetId={m.id} />}
            </small>
          </div>
        ))}
        <div ref={end} />
      </div>
      {user?.role === 'student' && (
        <div
          className="phrases"
          role="group"
          aria-label={pick(lang)('常用问题', 'よく使う質問', 'Common questions')}
        >
          {phrases(lang).map((q) => (
            <button type="button" key={q.show} onClick={() => write(q.send)}>
              {q.show}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex"
        onSubmit={(e) => {
          e.preventDefault()
          void run(async () => {
            await send({ type: 'text', body })
            write('')
          })
        }}
      >
        <textarea
          rows={body.includes('\n') ? 3 : 1}
          maxLength={4000}
          value={body}
          onChange={(e) => write(e.target.value)}
          className="grow"
          aria-label={t('messages')}
          placeholder={t('question')}
        />
        {canTranslate() && body.trim() && languageOf(body) !== (user?.role === 'agent' ? 'zh' : 'ja') && (
          <button
            type="button"
            className="soft"
            disabled={pending}
            onClick={() =>
              void run(async () => {
                const other = user?.role === 'agent' ? 'zh' : 'ja'
                write((await translate(body, other, languageOf(body))) + '\n（' + body + '）')
              })
            }
          >
            <Languages size={16} />
            {pick(lang)(
              '加上日文',
              user?.role === 'agent' ? '中国語を付ける' : '日本語を付ける',
              'Add translation',
            )}
          </button>
        )}
        <button className="btn" disabled={pending || !body.trim()}>
          <Send size={16} />
          {t('send')}
        </button>
      </form>
      <div className="head">
        <FileField
          label={t('sendImage')}
          purpose="chat"
          onReady={(fileKey) => send({ type: 'image', fileKey })}
        />
        {user?.role === 'student' && <ReportAction targetType="inquiry" targetId={inquiryId} />}
      </div>
    </section>
  )
}
function Said({ text }: { text: string }) {
  const { lang, toast } = useShell()
  const [other, show] = useState<string>()
  const from = languageOf(text)
  useEffect(() => {
    show(undefined)
    if (!canTranslate() || from === lang) return
    let live = true
    void translate(text, lang, from).then(
      (x) => live && show(x),
      () => {},
    )
    return () => {
      live = false
    }
  }, [text, lang, from])
  return (
    <>
      {/* Your language leads; what was really written stays underneath. */}
      <p>{other ?? text}</p>
      {other && <p className="said">{text}</p>}
      {canTranslate() && from !== lang && !other && (
        <button
          type="button"
          className="link"
          onClick={() =>
            void translate(text, lang, from).then(show, () =>
              toast(
                pick(lang)(
                  '这台设备暂时翻不了',
                  'この端末では翻訳できません',
                  'This device cannot translate it',
                ),
              ),
            )
          }
        >
          {pick(lang)('翻译', '翻訳', 'Translate')}
        </button>
      )}
    </>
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
