import { useEffect, useRef, useState } from 'react'
import { AppState, Platform, type ScrollView as Scroller } from 'react-native'
import { Text, View, Pressable, ScrollView, TextInput } from './native'
import {
  noticeLabel,
  noticePath,
  noticeText,
  phrases,
  jstDate,
  tokyoTime,
  watchConversation,
  threadDraft,
  applicationStage,
  pick,
  statusLabel,
  yen,
  pendingApplication,
  type Message,
  type Thread,
  type Notice,
  type ThreadActivity,
  type Breakdown,
} from '@iesora/shared'
import { useApp, useWork, useLoad, ui, Chip, Button, Sheet, Ionicons } from './base'
import { Attachment, Command, List, SelectFile, Submit } from './Common'
import { ApplicationForm, Booking } from './Detail'
import { ViewingRow } from './ViewingRow'
import { QuoteCard, QuoteForm } from './Offer'
import { NativeAtlasPhoto } from './NativeAtlasPhoto'

export function Messages() {
  const { user, route, t, login, navigate, refresh, lang, api } = useApp(),
    l = pick(lang)
  useEffect(() => {
    if (!user || route.id) return
    const timer = setInterval(() => {
      if (Platform.OS === 'web' || AppState.currentState === 'active') refresh()
    }, 10000)
    return () => clearInterval(timer)
  }, [user, route.id, refresh])
  if (!user)
    return (
      <View style={ui.stack}>
        <Text style={ui.h1}>{t('messages')}</Text>
        <Text style={ui.muted}>
          {l(
            '登录后，在这里查看中介回复和看房安排。',
            'ログインして返信と内見日程を確認しましょう。',
            'Sign in to see agent replies and appointments.',
          )}
        </Text>
        <Button label={t('login')} action={login} />
      </View>
    )
  if (route.id) return <Chat id={route.id} />
  return (
    <>
      <View style={ui.between}>
        <Text style={ui.h1}>{t('messages')}</Text>
        <Button
          icon="notifications-outline"
          mode="link"
          label={t('notifications')}
          action={() => navigate({ tab: 'me', sub: 'notifications' })}
        />
      </View>
      <List<Thread> path="/threads">
        {(q) => {
          const latest = q.messages[0],
            draft = threadDraft(api, q.id)
          const who =
            user.id === q.inquiry.student.id ? q.inquiry.agent.company : q.inquiry.student.nickname
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigate({ tab: 'messages', id: q.id })}
              style={ui.between}
            >
              <View
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '--tint',
                }}
              >
                <Text style={[ui.h3, { color: '--link' }]}>{who.slice(0, 1)}</Text>
              </View>
              <View style={[ui.flex, ui.tight]}>
                <View style={ui.between}>
                  <Text style={[ui.h3, ui.flex]} numberOfLines={1}>
                    {who}
                  </Text>
                  <Text style={[ui.muted, { fontSize: 11 }]}>{tokyoTime(q.lastMessageAt)}</Text>
                </View>
                <Text style={ui.label} numberOfLines={1}>
                  {q.inquiry.property.title}
                </Text>
                <View style={ui.between}>
                  <Text numberOfLines={1} style={[ui.muted, ui.flex]}>
                    {draft
                      ? l('草稿 · ', '下書き · ', 'Draft · ') + draft
                      : latest?.body || (latest?.fileKey ? t('photos') : t('chat'))}
                  </Text>
                  {q.unreadCount > 0 && (
                    <Text
                      style={{
                        backgroundColor: '--brand',
                        color: '--on',
                        borderRadius: 12,
                        paddingHorizontal: 7,
                        overflow: 'hidden',
                      }}
                    >
                      {q.unreadCount}
                    </Text>
                  )}
                </View>
              </View>
            </Pressable>
          )
        }}
      </List>
    </>
  )
}
function Chat({ id }: { id: string }) {
  const { user, t, lang, navigate, api, open, refresh, revision } = useApp(),
    { busy, run } = useWork(),
    l = pick(lang)
  const [messages, set] = useState<Message[]>([]),
    [body, edit] = useState(() => threadDraft(api, id)),
    [activity, change] = useState<ThreadActivity>(),
    [failed, fail] = useState(false)
  const [sheet, show] = useState<'quick' | 'booking' | 'view' | 'apply' | 'quote' | 'more'>()
  const channel = useRef<ReturnType<typeof watchConversation> | null>(null)
  const stream = useRef<Scroller>(null),
    nearEnd = useRef(true)
  const partner = user?.role === 'agent'
  const property = activity?.inquiry.property
  const info = useLoad('chat-home-' + property?.id, (a) =>
    property ? a.detail(property.id) : Promise.resolve(null),
  )
  const p = info.data?.property
  const v = activity?.viewing,
    a = activity?.application
  const ongoing = !!v && ['requested', 'confirmed', 'rescheduling'].includes(v.status)
  const current = !!a && pendingApplication(a.status)
  const close = () => show(undefined)
  const write = (s: string) => edit(threadDraft(api, id, s))
  useEffect(() => {
    const listener = watchConversation(api, id, user!.id, {
      stream: set,
      activity: (act) => {
        change(act)
        fail(false)
      },
      read: refresh,
      error: () => fail(true),
      visible: () =>
        Platform.OS === 'web'
          ? typeof document === 'undefined' || !document.hidden
          : AppState.currentState !== 'background',
    })
    channel.current = listener
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void listener.refresh()
    })
    return () => {
      sub.remove()
      listener.close()
      channel.current = null
    }
  }, [api, id, user?.id, refresh])
  useEffect(() => {
    void channel.current?.refresh()
  }, [revision])
  async function send(data: unknown) {
    await api.post('/threads/' + id + '/messages', data)
    nearEnd.current = true
    void channel.current?.refresh()
  }
  const lastQuote = messages
    .slice()
    .reverse()
    .find((m) => !!m.quote)?.quote
  const other = activity && (partner ? activity.inquiry.student.nickname : activity.inquiry.agent.company)
  return (
    <View style={[ui.flex, { alignSelf: 'center', width: '100%', maxWidth: 800 }]}>
      <View style={[ui.between, { paddingHorizontal: 14, paddingVertical: 10 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          hitSlop={12}
          onPress={() => navigate({ tab: 'messages' })}
        >
          <Ionicons name="chevron-back" size={26} color="--ink" />
        </Pressable>
        <Pressable style={[ui.between, ui.flex]} accessibilityRole="button" onPress={() => p && open(p)}>
          {p && (
            <View style={{ width: 48, height: 45, borderRadius: 10, overflow: 'hidden' }}>
              <NativeAtlasPhoto p={p} tiny />
            </View>
          )}
          <View style={ui.flex}>
            <Text numberOfLines={1} style={ui.h3}>
              {other || t('messages')}
            </Text>
            <Text numberOfLines={1} style={ui.muted}>
              {property?.title} {p && '· ' + yen(p.monthly)}
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('settings')}
          hitSlop={12}
          onPress={() => show('more')}
        >
          <Ionicons name="ellipsis-horizontal" size={22} color="--ink" />
        </Pressable>
      </View>
      {failed && <Button mode="soft" label={t('retry')} action={() => void channel.current?.refresh()} />}
      {info.error && <Text style={ui.note}>{info.error}</Text>}
      <ScrollView
        style={[ui.flex, { backgroundColor: '--paper' }]}
        contentContainerStyle={{ gap: 14, padding: 16, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        ref={stream}
        onScroll={(e) => {
          const x = e.nativeEvent
          nearEnd.current = x.contentSize.height - x.layoutMeasurement.height - x.contentOffset.y < 100
        }}
        scrollEventThrottle={100}
        onContentSizeChange={() => {
          if (nearEnd.current) stream.current?.scrollToEnd({ animated: false })
        }}
      >
        <Text style={[ui.muted, { fontSize: 12, textAlign: 'center' }]}>{t('safety')}</Text>
        {messages.map((m, i) => {
          const otherQuote =
            m.quote &&
            messages
              .slice(0, i)
              .reverse()
              .find((v) => v.quote)?.quote
          return (
            <Bubble
              key={m.id}
              m={m}
              seen={!!activity?.readThrough && activity.readThrough >= m.createdAt}
              original={otherQuote?.costs ?? info.data?.costs}
              previous={!!otherQuote}
            />
          )
        })}
        {!messages.length && activity && (
          <View style={[ui.tight, { padding: 16 }]}>
            <Text style={ui.h3}>
              {partner
                ? l('等待学生提问', '質問を待っています', 'Waiting for a question')
                : l('有想确认的事吗？', '確認したいことはありますか？', 'What would you like to know?')}
            </Text>
            {!partner && (
              <Text style={ui.muted}>
                {l(
                  '选择下方常用语，可以编辑后再发送。',
                  '定型文を選んでから編集できます。',
                  'Choose a quick question and edit before sending.',
                )}
              </Text>
            )}
          </View>
        )}
      </ScrollView>
      <View style={{ gap: 8, paddingHorizontal: 12, paddingTop: 9, paddingBottom: 8 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 7 }}
        >
          {v && (
            <Chip
              label={t('viewings') + ' · ' + statusLabel(v.status, lang)}
              selected={ongoing}
              action={() => show('view')}
            />
          )}
          {!partner && !ongoing && p && <Chip label={t('reserve')} action={() => show('booking')} />}
          {a && (
            <Chip
              selected={current}
              label={applicationStage(a.status, lang)}
              action={() =>
                navigate(
                  partner
                    ? { tab: 'manage', sub: 'applications', id: a.id }
                    : { tab: 'me', sub: 'leases', id: a.id },
                )
              }
            />
          )}
          {partner && info.data && (
            <Chip label={l('发送报价', '見積もり', 'Quote')} action={() => show('quote')} />
          )}
          {!partner && !current && p && <Chip label={t('leaseApply')} action={() => show('apply')} />}
          {!partner && <Chip label={l('常用语', '定型文', 'Quick phrases')} action={() => show('quick')} />}
        </ScrollView>
        <View style={[ui.between, { alignItems: 'flex-end' }]}>
          <SelectFile
            compact
            label={t('photos')}
            images
            purpose="chat"
            onReady={(fileKey) => send({ type: 'image', fileKey })}
          />
          <TextInput
            style={[
              ui.flex,
              ui.text,
              { backgroundColor: '--paper', borderRadius: 18, padding: 11, minHeight: 44, maxHeight: 115 },
            ]}
            multiline
            editable={!busy}
            placeholder={t('messages')}
            accessibilityLabel={t('messages')}
            value={body}
            onChangeText={write}
            maxLength={4000}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('send')}
            disabled={busy || !body.trim()}
            style={{
              opacity: busy || !body.trim()?.length ? 0.45 : 1,
              width: 44,
              height: 44,
              backgroundColor: '--brand',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 22,
            }}
            onPress={() =>
              run(async () => {
                await send({ type: 'text', body: body.trim() })
                write('')
              })
            }
          >
            <Ionicons name="arrow-up" color="--on" size={22} />
          </Pressable>
        </View>
      </View>
      {sheet === 'quick' && (
        <Sheet title={l('常用语', '定型文', 'Quick phrases')} close={close}>
          {phrases(lang).map((q) => (
            <Pressable
              key={q.show}
              accessibilityRole="button"
              onPress={() => {
                write(body ? body + '\n' + q.send : q.send)
                close()
              }}
              style={[ui.box, ui.tight]}
            >
              <Text style={ui.label}>{q.show}</Text>
              {q.show !== q.send && <Text style={ui.muted}>{q.send}</Text>}
            </Pressable>
          ))}
        </Sheet>
      )}
      {sheet === 'view' && v && (
        <Sheet title={t('viewings')} close={close}>
          <ViewingRow partner={partner} v={v} />
        </Sheet>
      )}
      {sheet === 'booking' && p && (
        <Booking p={p} ask={false} close={close} booked={() => void channel.current?.refresh()} />
      )}
      {sheet === 'quote' && info.data && (
        <QuoteForm
          original={lastQuote?.costs ?? info.data.costs}
          id={id}
          close={close}
          done={() => void channel.current?.refresh()}
        />
      )}
      {sheet === 'apply' && p && <ApplicationForm p={p} close={close} />}
      {sheet === 'more' && (
        <Sheet title={other ?? t('messages')} close={close}>
          <Text style={ui.muted}>{t('safety')}</Text>
          {p && (
            <Button
              label={p.title}
              action={() => {
                close()
                open(p)
              }}
            />
          )}
          <Button
            mode="soft"
            label={t('inquiries')}
            action={() => {
              close()
              navigate(partner ? { tab: 'manage', sub: 'ledger' } : { tab: 'me', sub: 'inquiries' })
            }}
          />
          <Button
            mode="soft"
            label={t('notifications')}
            action={() => {
              close()
              navigate({ tab: 'me', sub: 'notifications' })
            }}
          />
        </Sheet>
      )}
    </View>
  )
}
function Bubble({
  m,
  seen,
  original,
  previous,
}: {
  m: Message
  seen: boolean
  original?: Breakdown
  previous: boolean
}) {
  const { user, lang, t, api } = useApp(),
    { run, busy } = useWork(),
    l = pick(lang)
  const mine = m.senderId === user?.id
  const [translated, set] = useState(''),
    [more, show] = useState(false)
  return (
    <View
      style={{
        maxWidth: '90%',
        width: m.fileKey || m.quote ? '85%' : undefined,
        alignSelf: mine ? 'flex-end' : 'flex-start',
        gap: 3,
      }}
    >
      <Pressable
        onLongPress={() => show(!more)}
        style={{
          backgroundColor: mine ? '--tint' : '--panel',
          padding: 13,
          gap: 7,
          borderRadius: 18,
          borderBottomLeftRadius: mine ? 18 : 4,
          borderBottomRightRadius: mine ? 4 : 18,
        }}
      >
        {m.quote ? (
          <QuoteCard quote={m.quote} original={original} previous={previous} />
        ) : m.fileKey ? (
          <Attachment image fileKey={m.fileKey} />
        ) : (
          <Text selectable style={ui.text}>
            {m.body}
          </Text>
        )}
        {!!translated && <Text style={[ui.muted, ui.line]}>{translated}</Text>}
      </Pressable>
      <View style={[ui.row, { justifyContent: mine ? 'flex-end' : 'flex-start' }]}>
        <Text style={[ui.muted, { fontSize: 11 }]}>
          {tokyoTime(m.createdAt).replace(jstDate() + ' ', '')}{' '}
          {mine && seen ? l('已读', '既読', 'Read') : ''}
        </Text>
        {!mine && !!m.body && !m.quote && (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            hitSlop={5}
            onPress={() =>
              translated
                ? set('')
                : run(async () => {
                    const r = await api.post<{ text: string }>('/translations', {
                      targetType: 'message',
                      targetId: m.id,
                      field: 'body',
                      targetLocale: lang,
                    })
                    set(r.text)
                  })
            }
          >
            <Text style={[ui.muted, { color: '--link' }]}>
              {translated ? l('原文', '原文', 'Original') : t('translate')}
            </Text>
          </Pressable>
        )}
        {!mine && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('report')}
            hitSlop={6}
            onPress={() => show(!more)}
          >
            <Ionicons name="ellipsis-horizontal" size={16} color="--muted" />
          </Pressable>
        )}
      </View>
      {more && !mine && (
        <Command
          label={t('report')}
          input="note"
          path="/reports"
          body={{ targetType: 'message', targetId: m.id, reason: 'other' }}
        />
      )}
    </View>
  )
}
export function Notifications() {
  const { user, t, api, navigate, lang, open } = useApp()
  const partner = user?.role === 'agent'
  return (
    <>
      <Submit label={t('markRead')} work={() => api.post('/notifications/read', { all: true })} />
      <List<Notice> path="/notifications">
        {(n) => (
          <>
            <Text style={ui.h3}>
              {noticeLabel(n.type, lang)} {n.readAt ? '' : '•'}
            </Text>
            <Text style={ui.text}>
              {noticeText(n, lang) ?? (n.params.title || n.params.reason || n.params.month)}
            </Text>
            <Text style={ui.muted}>{tokyoTime(n.createdAt)}</Text>
            <Submit
              soft
              label={t('detailsLink')}
              work={async () => {
                await api.post('/notifications/read', { ids: [n.id] })
                const p = n.params
                const [, area, id] = (noticePath(n) ?? '').split(/[/?]/)
                if (area === 'rent' && n.type === 'search.new')
                  navigate({ tab: 'rentals', query: p.query ?? '' })
                else if (area === 'rent' && id) open({ id })
                else if (area === 'shared' && id) navigate({ tab: 'me', sub: 'shared', id })
                else if (area === 'me' && id) navigate({ tab: 'me', sub: id })
                else if (p.threadId) navigate({ tab: 'messages', id: p.threadId })
                else
                  navigate({
                    tab: partner ? 'manage' : 'me',
                    sub: p.statementId
                      ? 'statements'
                      : p.applicationId
                        ? partner
                          ? 'applications'
                          : 'leases'
                        : p.viewingId
                          ? 'viewings'
                          : p.reportId
                            ? 'reports'
                            : p.propertyId && partner
                              ? 'properties'
                              : 'inquiries',
                    id: p.statementId || (!partner ? p.applicationId : undefined),
                  })
              }}
            />
          </>
        )}
      </List>
    </>
  )
}
