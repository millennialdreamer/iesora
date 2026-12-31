import { useEffect, useState } from 'react'
import { Text, View, Pressable, ScrollView } from './native'
import {
  noticeLabel,
  noticePath,
  noticeText,
  phrases,
  tokyoTime,
  type Message,
  type Thread,
  type Notice,
} from '@iesora/shared'
import { useApp, useWork, ui, Chip, Field, Button } from './base'
import { Attachment, Command, List, SelectFile, Submit } from './Common'

export function Messages() {
  const { user, route, t, login, navigate, refresh } = useApp()
  useEffect(() => {
    if (!user || route.id) return
    const timer = setInterval(refresh, 5000)
    return () => clearInterval(timer)
  }, [user, route.id, refresh])
  if (!user) return <Button label={t('login')} action={login} />
  if (route.id) return <Chat id={route.id} />
  return (
    <>
      <View style={ui.between}>
        <Text style={ui.h1}>{t('messages')}</Text>
        <Button
          mode="link"
          label={t('notifications')}
          action={() => navigate({ tab: 'me', sub: 'notifications' })}
        />
      </View>
      <List<Thread> path="/threads">
        {(q) => (
          <Pressable
            style={ui.stack}
            accessibilityRole="button"
            onPress={() => navigate({ tab: 'messages', id: q.id })}
          >
            <Text style={ui.h3}>
              {q.inquiry.property.title} ·{' '}
              {user.id === q.inquiry.student.id ? q.inquiry.agent.company : q.inquiry.student.nickname}
            </Text>
            <Text numberOfLines={2} style={ui.text}>
              {q.messages[0]?.body || t('chat')}
            </Text>
            <Text style={ui.muted}>
              {tokyoTime(q.lastMessageAt)}　{t('unread')} {q.unreadCount}
            </Text>
          </Pressable>
        )}
      </List>
    </>
  )
}
function Chat({ id }: { id: string }) {
  const { user, t, lang, navigate, api, toast } = useApp(),
    { run, busy } = useWork()
  const [messages, set] = useState<Message[]>([]),
    [body, write] = useState(''),
    [serial, reload] = useState(0)
  useEffect(() => {
    let active = true,
      last: string | undefined,
      running = false
    async function sync() {
      if (running) return
      running = true
      try {
        const items = await api.messages(id, last)
        if (!active || !items.length) return
        last = items.at(-1)?.id
        set((prev) => Array.from(new Map([...prev, ...items].map((x) => [x.id, x])).values()))
        if (items.some((m) => m.senderId !== user?.id && !m.readAt))
          await api.post('/threads/' + id + '/read')
      } catch {
        if (active) toast(t('error'))
      } finally {
        running = false
      }
    }
    void sync()
    const off = api.subscribe(id, sync)
    return () => {
      active = false
      off()
    }
  }, [id, api, user?.id, serial])
  async function send(data: unknown) {
    await api.post('/threads/' + id + '/messages', data)
    reload((n) => n + 1)
  }
  return (
    <>
      <Button
        label={t('messages')}
        action={() => navigate({ tab: 'messages' })}
        mode="link"
        icon="arrow-back"
      />
      <Text style={ui.note}>{t('safety')}</Text>
      <View style={ui.box}>
        {user?.role === 'student' && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {phrases(lang).map((q) => (
              <Chip key={q.show} label={q.show} action={() => write(q.send)} />
            ))}
          </ScrollView>
        )}
        <Field label={t('messages')} value={body} multiline={body.includes('\n')} onChangeText={write} />
        <View style={ui.row}>
          <Button
            label={t('send')}
            disabled={busy || !body.trim()}
            action={() =>
              run(async () => {
                await send({ type: 'text', body })
                write('')
              })
            }
          />
          <SelectFile
            label={t('sendImage')}
            images
            purpose="chat"
            onReady={(fileKey) => send({ type: 'image', fileKey })}
          />
        </View>
      </View>
      {messages
        .slice()
        .reverse()
        .map((m) => (
          <View
            style={[ui.box, { backgroundColor: m.senderId === user?.id ? '#e7f5ee' : '#f5f7f9' }]}
            key={m.id}
          >
            {m.fileKey ? <Attachment image fileKey={m.fileKey} /> : <Text style={ui.text}>{m.body}</Text>}
            <Text style={ui.muted}>{tokyoTime(m.createdAt)}</Text>
            {m.senderId !== user?.id && (
              <Command
                label={t('report')}
                input="note"
                path="/reports"
                body={{ targetType: 'message', targetId: m.id, reason: 'other' }}
              />
            )}
          </View>
        ))}
    </>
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
