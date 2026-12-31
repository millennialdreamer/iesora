import { useState } from 'react'
import { Switch, Image, Linking } from 'react-native'
import { Text, View, ScrollView } from './native'
import {
  creditNote,
  localTime,
  pick,
  noReviews,
  statusLabel,
  tokyoTime,
  yen,
  type Agent,
  type Inquiry,
  type Label,
  type PrivateAgent,
  type Property,
  type Report,
  type Viewing,
} from '@iesora/shared'
import { useApp, useLoad, useWork, Button, Field, Chip, Pair, Wait, ui } from './base'
import { Command, List, Select, SelectFile, Submit, useTimes, timeRange } from './Common'
import { Profile } from './Auth'
import { Card } from './Browse'
import { Notifications } from './Messages'
import { Alerts } from './NativePlans'
import { copyOut } from './HomeLife'
import { JourneyLine, Prepare, Roommates } from './Prepare'
import { SavedHomes, SharedHomes } from './Together'
import { saveDevice, useDevice } from './device'
import { Lease, MobileContract } from './Lease'
import { Staff } from './Staff'

export function Account() {
  const { user, route, api, lang, t, login, signOut, navigate } = useApp()
  const tab = route.sub ?? ''
  if (tab === 'agents') return <AgentInfo id={route.id} />
  if (!user)
    return (
      <>
        <Button label={t('login')} action={login} />
        <Look />
      </>
    )
  const items: Label[] =
    user.role === 'student'
      ? [
          'inquiries',
          'viewings',
          'favorites',
          'searches',
          'prepare',
          'roommates',
          'leases',
          'reports',
          'notifications',
          'profile',
          'settings',
          'agentApply',
          'agents',
        ]
      : ['notifications', 'profile', 'settings', 'reports']
  const chips = [...items]
    .sort((x, y) => Number(y === tab) - Number(x === tab))
    .map((k) => (
      <Chip key={k} label={t(k)} selected={tab === k} action={() => navigate({ tab: 'me', sub: k })} />
    ))
  return (
    <>
      <View style={ui.between}>
        <Text style={ui.h1}>{user.nickname}</Text>
        <Button mode="link" label={t('logout')} action={signOut} />
      </View>
      {tab ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: 8 }}
        >
          <Chip label={'‹ ' + t('me')} action={() => navigate({ tab: 'me' })} />
          {chips}
        </ScrollView>
      ) : (
        <View style={ui.row}>{chips}</View>
      )}
      {!tab ? (
        <>
          {user.role === 'student' && <JourneyLine />}
          <View style={ui.box}>
            {user.avatarUrl && (
              <Image
                style={{ width: 55, height: 55, borderRadius: 28 }}
                source={{ uri: api.asset(user.avatarUrl) }}
              />
            )}
            <Text style={ui.text}>{user.email || user.phone}</Text>
            <Button mode="soft" label={t('messages')} action={() => navigate({ tab: 'messages' })} />
            <Button
              mode="soft"
              label={t('notifications')}
              action={() => navigate({ tab: 'me', sub: 'notifications' })}
            />
          </View>
        </>
      ) : tab === 'inquiries' ? (
        <Inquiries />
      ) : tab === 'viewings' ? (
        <Viewings />
      ) : tab === 'leases' ? (
        <Lease />
      ) : tab === 'profile' ? (
        <Profile person={user} />
      ) : tab === 'notifications' ? (
        <Notifications />
      ) : tab === 'favorites' ? (
        <SavedHomes />
      ) : tab === 'searches' ? (
        <Alerts />
      ) : tab === 'prepare' ? (
        <Prepare />
      ) : tab === 'roommates' ? (
        <Roommates />
      ) : tab === 'shared' && route.id ? (
        <SharedHomes id={route.id} />
      ) : tab === 'agentApply' ? (
        <ApplyAgent />
      ) : tab === 'reports' ? (
        <List<Report> path="/me/reports">
          {(r) => (
            <>
              <Text style={ui.h3}>{r.note || statusLabel(r.reason, lang)}</Text>
              <Text style={ui.text}>
                {statusLabel(r.status, lang)} · {r.result}
              </Text>
            </>
          )}
        </List>
      ) : (
        <Preferences />
      )}
    </>
  )
}
function AgentInfo({ id }: { id?: string }) {
  const { t, lang, navigate } = useApp()
  const details = useLoad('agents' + id, (api) =>
    id ? api.get<Agent>('/agents/' + id) : Promise.resolve(null),
  )
  const a = details.data
  if (id)
    return a ? (
      <>
        <Text style={ui.h1}>{a.company}</Text>
        <Text style={ui.text}>{a.licenseNo}</Text>
        <Pair label={t('deals')} value={String(a.dealCount)} />
        <Pair label={t('rating')} value={String(a.rating || '—')} />
        <Pair label={t('credit')} value={String(a.creditScore)} />
        <Text style={ui.muted}>{creditNote[lang]}</Text>
        {!a.reviewCount && <Text style={ui.note}>{noReviews[lang]}</Text>}
        <Button label={t('agents')} mode="link" action={() => navigate({ tab: 'me', sub: 'agents' })} />
        <List<Property> path={'/properties?agentId=' + id}>{(p) => <Card p={p} />}</List>
      </>
    ) : (
      <Wait {...details} />
    )
  return (
    <>
      <Text style={ui.h1}>{t('agents')}</Text>
      <List<Agent> path="/agents">
        {(a) => (
          <>
            <Text style={ui.h3}>
              {a.company} · {a.dealCount} {t('deals')}
            </Text>
            <Button
              mode="link"
              label={t('agentProfile')}
              action={() => navigate({ tab: 'me', sub: 'agents', id: a.id })}
            />
          </>
        )}
      </List>
    </>
  )
}
/** Day, night, or whatever the phone is set to. */
export function Look() {
  const { lang } = useApp()
  const { theme } = useDevice()
  const l = pick(lang)
  return (
    <View style={ui.tight}>
      <Text style={ui.label}>{l('外观', '表示', 'Appearance')}</Text>
      <View style={ui.row}>
        {(
          [
            [undefined, l('跟随手机', '端末に合わせる', 'Match phone')],
            ['light', l('白天', 'ライト', 'Light')],
            ['dark', l('夜间', 'ダーク', 'Dark')],
          ] as const
        ).map(([v, name]) => (
          <Chip key={name} label={name} selected={theme === v} action={() => saveDevice({ theme: v })} />
        ))}
      </View>
    </View>
  )
}
function Preferences() {
  const { api, t, signOut, refresh } = useApp(),
    { run } = useWork()
  const p = useLoad('preferences', (a) => a.get<{ notify: boolean; privacy: boolean }>('/me/preferences'))
  if (!p.data) return <Wait {...p} />
  return (
    <View style={ui.box}>
      <Look />
      {(['notify', 'privacy'] as const).map((k) => (
        <View key={k} style={ui.between}>
          <Text style={ui.label}>{t(k === 'notify' ? 'notifyPref' : 'privacyPref')}</Text>
          <Switch
            value={p.data![k]}
            onValueChange={(v) =>
              run(async () => {
                await api.patch('/me/preferences', { [k]: v })
                refresh()
              })
            }
          />
        </View>
      ))}
      <Command
        label={t('logoutAll')}
        work={async () => {
          await api.post('/auth/logout-all')
          signOut()
        }}
      />
      <Command
        label={t('deleteAccount')}
        work={async () => {
          await api.send('/me', 'DELETE')
          signOut()
        }}
      >
        <Text style={ui.note}>{t('deleteWarning')}</Text>
      </Command>
    </View>
  )
}
function ApplyAgent() {
  const { t, api, lang } = useApp()
  const [data, set] = useState<Record<string, string>>({}),
    [consent, agree] = useState(false),
    [fileKey, attach] = useState('')
  const info = useLoad('applicant', (a) => a.get<PrivateAgent>('/me/agent'))
  if (!info.data) return <Wait {...info} />
  return (
    <View style={ui.box}>
      <Text style={ui.text}>
        {statusLabel(info.data.verifyStatus, lang)} {info.data.rejectReason}
      </Text>
      {['none', 'rejected'].includes(info.data.verifyStatus) && (
        <>
          {(['company', 'licenseNo', 'representative', 'phone'] as const).map((k) => (
            <Field
              key={k}
              label={t(k)}
              value={data[k] ?? ''}
              onChangeText={(v) => set({ ...data, [k]: v })}
            />
          ))}
          <SelectFile label={t('licenseFile') + (fileKey ? ' ✓' : '')} purpose="license" onReady={attach} />
          <View style={ui.row}>
            <Switch value={consent} onValueChange={agree} />
            <Text style={[ui.text, ui.flex]}>{t('agentConsent')}</Text>
          </View>
          <Submit
            label={t('agentApply')}
            disabled={!consent || !fileKey}
            work={() => api.post('/agents/apply', { ...data, consent, licenseFileKey: fileKey })}
          />
        </>
      )}
    </View>
  )
}
function DealTerms({ q }: { q: Inquiry }) {
  const { t } = useApp()
  if (!q.awaitingTenant || !q.markedSignedAt || !q.markedRent) return null
  return (
    <Text style={ui.note}>
      {t('dealRent')} · {yen(q.markedRent)}
      {'\n'}
      {t('signedOn')} · {tokyoTime(q.markedSignedAt)}
    </Text>
  )
}
function Outcome({ q }: { q: Inquiry }) {
  const { t, api } = useApp()
  const [choice, choose] = useState('looking'),
    [bypass, set] = useState(false),
    [note, write] = useState(''),
    [file, key] = useState('')
  return (
    <>
      {q.awaitingTenant && (
        <Command
          label={t('confirmDeal')}
          confirm={t('yesDeal')}
          work={() => api.outcome(q, { outcome: 'signed', bypassReported: false })}
        >
          <Text style={ui.label}>
            {q.propertySnapshot.title} · {q.agent.company}
          </Text>
          <DealTerms q={q} />
          <Text style={ui.text}>{t('confirmCopy')}</Text>
        </Command>
      )}
      {q.status !== 'signed' && !q.signedAt && (
        <Command
          label={t('feedback')}
          confirm={q.awaitingTenant && choice === 'signed' ? t('sendDealFeedback') : t('sendFeedback')}
          work={() =>
            api.outcome(q, {
              outcome: choice === 'noDeal' ? 'none' : choice === 'signed' ? 'signed' : 'looking',
              bypassReported: bypass,
              note: note || undefined,
            })
          }
        >
          <Text style={ui.label}>
            {q.propertySnapshot.title} · {q.agent.company}
          </Text>
          <DealTerms q={q} />
          <Select options={['looking', 'signed', 'noDeal']} selected={choice} change={choose} />
          <Text style={ui.text}>
            {q.awaitingTenant ? t(choice === 'signed' ? 'confirmCopy' : 'declineNote') : t('followupNote')}
          </Text>
          <View style={ui.row}>
            <Switch value={bypass} onValueChange={set} />
            <Text style={[ui.flex, ui.text]}>{t('bypass')}</Text>
          </View>
          <Field label={t('note')} value={note} onChangeText={write} />
        </Command>
      )}
      <Command
        label={t('outside')}
        input="note"
        work={(value) =>
          api.post('/reports', {
            targetType: 'inquiry',
            targetId: q.id,
            reason: 'bypass',
            note: value,
            evidenceKeys: file ? [file] : [],
          })
        }
      >
        <SelectFile label={t('evidence') + (file ? ' ✓' : '')} purpose="evidence" onReady={key} />
      </Command>
    </>
  )
}
function Signed({ q }: { q: Inquiry }) {
  const { t, api } = useApp()
  const [rent, set] = useState(String(q.propertySnapshot.rent))
  const [time, setTime] = useState(() => tokyoTime(new Date().toISOString()))
  return (
    <Command
      label={t('markSigned')}
      work={() =>
        api.post('/partner/inquiries/' + q.id + '/mark-signed', {
          signedAt: new Date(time.trim().replace(' ', 'T') + ':00+09:00').toISOString(),
          monthlyRent: Number(rent),
        })
      }
    >
      <Text style={ui.note}>{t('markNote')}</Text>
      <Field value={time} onChangeText={setTime} label={t('signedOn')} placeholder="YYYY-MM-DD HH:mm" />
      <Field value={rent} onChangeText={set} label={t('dealRent')} keyboardType="number-pad" />
    </Command>
  )
}
export function Inquiries({ side = 'me' }: { side?: 'me' | 'partner' | 'admin' }) {
  const { t, api, lang, navigate } = useApp()
  return (
    <List<Inquiry> path={'/' + side + '/inquiries'}>
      {(q) => {
        const path = '/partner/inquiries/' + q.id
        const active = ['new', 'contacted', 'viewing'].includes(q.status)
        return (
          <>
            <Text style={ui.h3}>
              {q.propertySnapshot.title} ·{' '}
              {q.awaitingTenant ? t('awaitingTenant') : statusLabel(q.status, lang)}
            </Text>
            <Text style={ui.muted}>
              {q.no} · {tokyoTime(q.createdAt)}
            </Text>
            <Text style={ui.text}>
              {q.agent.company} · {q.student.nickname}{' '}
              {q.contact && t(q.contact.method) + ' ' + q.contact.value}
            </Text>
            <DealTerms q={q} />
            {q.status === 'signed' && !!q.signedRent && q.signedAt && (
              <Text style={ui.label}>
                {t('dealRent')} · {yen(q.signedRent)} · {tokyoTime(q.signedAt)} JST
              </Text>
            )}
            {side === 'me' &&
              active &&
              q.followupSentAt &&
              ['pending', 'looking'].includes(q.userOutcome) && (
                <Text style={ui.note}>{t('followup')}</Text>
              )}
            {q.thread?.messages[0]?.body && <Text style={ui.note}>{q.thread.messages[0].body}</Text>}
            {side !== 'admin' && (
              <Button label={t('chat')} action={() => navigate({ tab: 'messages', id: q.threadId })} />
            )}
            {side === 'me' ? (
              <Outcome key={q.updatedAt} q={q} />
            ) : side === 'partner' ? (
              <>
                <View style={ui.row}>
                  {['new', 'lost', 'contacted'].includes(q.status) && (
                    <Submit
                      soft
                      label={t(q.status === 'contacted' ? 'viewing' : 'contacted')}
                      work={() =>
                        api.post(path + '/status', {
                          status: q.status === 'contacted' ? 'viewing' : 'contacted',
                        })
                      }
                    />
                  )}
                  {active &&
                    (['lost', 'closed'] as const).map((s) => (
                      <Command key={s} label={t(s)} path={path + '/status'} body={{ status: s }} />
                    ))}
                </View>
                {active && !q.awaitingTenant && <Signed q={q} />}
                {!q.claimStatus && <Command label={t('claim')} path={path + '/claims'} input="reason" />}
              </>
            ) : (
              q.status === 'signed' && (
                <Command
                  label={t('revokeSigned')}
                  path={'/admin/inquiries/' + q.id + '/revoke-signed'}
                  input="reason"
                />
              )
            )}
          </>
        )
      }}
    </List>
  )
}

function ViewingRow({ v, partner }: { v: Viewing; partner: boolean }) {
  const { t, api, lang } = useApp()
  const times = useTimes()
  const [place, set] = useState('')
  const [link, setLink] = useState('')
  const path = '/partner/viewings/' + v.id
  const choices = v.confirmedSlot ? [v.confirmedSlot] : v.candidateSlots
  return (
    <>
      <Text style={ui.h3}>
        {v.property.title} · {statusLabel(v.status, lang)}
      </Text>
      <Text style={ui.text}>
        {partner ? v.student.nickname : v.agent.company} · {t(v.mode)} · {t(v.contactMethod)}{' '}
        {v.contactValue}
      </Text>
      {v.meetingPlace && (
        <Text selectable style={ui.note}>
          {v.meetingPlace}
        </Text>
      )}
      {!partner && v.status === 'confirmed' && v.mode === 'online' && !!v.meetingPlace && (
        <Button
          mode="soft"
          icon="people-outline"
          label={pick(lang)('叫家人一起看', '家族も一緒に見る', 'Invite family')}
          action={() =>
            void copyOut(
              v.property.title +
                '\n' +
                (v.confirmedSlot ? timeRange(v.confirmedSlot) + '\n' : '') +
                v.meetingPlace,
            )
          }
        />
      )}
      {!!v.recordingUrl && (
        <Button
          mode="soft"
          icon="play-circle-outline"
          label={pick(lang)('看录像', '録画を見る', 'Watch the recording')}
          action={() => void Linking.openURL(v.recordingUrl!)}
        />
      )}
      {partner && ['confirmed', 'completed'].includes(v.status) && (
        <Command
          label={pick(lang)('留下录像', '録画を共有', 'Add recording')}
          work={() => api.post(path + '/recording', { url: link.trim() })}
        >
          <Field
            label={pick(lang)('录像链接（https 开头）', '録画のリンク（https）', 'Recording link (https)')}
            value={link}
            onChangeText={setLink}
          />
        </Command>
      )}
      {choices.map((s, i) => (
        <View style={ui.stack} key={i}>
          <Text style={ui.label}>{timeRange(s)}</Text>
          {!partner && !!localTime(s.startAt, lang) && (
            <Text style={ui.muted}>{localTime(s.startAt, lang)}</Text>
          )}
          {partner && v.status === 'requested' && (
            <Command
              label={t('confirm')}
              work={() => api.post(path + '/confirm', { slotIndex: i, meetingPlace: place || undefined })}
            >
              <Text style={ui.note}>{timeRange(s)}</Text>
              <Field label={t('meeting')} value={place} onChangeText={set} />
            </Command>
          )}
          {!partner && v.status === 'rescheduling' && (
            <Submit
              label={t('accept')}
              work={() => api.post('/me/viewings/' + v.id + '/accept', { slotIndex: i })}
            />
          )}
        </View>
      ))}
      {partner && v.status === 'requested' && (
        <Command label={t('propose')} work={() => api.post(path + '/propose', { slots: times.get() })}>
          {times.rows}
        </Command>
      )}
      {partner && v.status === 'confirmed' && (
        <View style={ui.row}>
          <Command label={t('complete')} path={path + '/complete'} />
          <Command label={t('noShow')} path={path + '/no-show'} />
        </View>
      )}
      {['requested', 'confirmed', 'rescheduling'].includes(v.status) && (
        <Command input="reason" label={t('cancel')} path={'/viewings/' + v.id + '/cancel'} />
      )}
    </>
  )
}
export function Viewings({ partner = false }: { partner?: boolean }) {
  return (
    <List<Viewing> path={partner ? '/partner/viewings' : '/me/viewings'}>
      {(v) => <ViewingRow v={v} partner={partner} />}
    </List>
  )
}
export function Workspace() {
  const { t, user, route, navigate } = useApp()
  const admin = user?.role === 'admin'
  const tabs: Label[] = admin
    ? [
        'overview',
        'verification',
        'inventory',
        'ledger',
        'alerts',
        'reports',
        'claims',
        'statements',
        'settings',
        'auditLogs',
      ]
    : ['overview', 'inventory', 'addHome', 'ledger', 'viewings', 'applications', 'statements', 'agreements']
  const tab = route.sub || 'overview'
  return (
    <>
      <Text style={ui.h1}>{t('manage')}</Text>
      <View style={ui.row}>
        {tabs.map((k) => (
          <Chip
            label={t(k)}
            key={k}
            selected={tab === k}
            action={() => navigate({ tab: 'manage', sub: k })}
          />
        ))}
      </View>
      {tab === 'inquiries' || tab === 'ledger' ? (
        <Inquiries side={admin ? 'admin' : 'partner'} />
      ) : tab === 'viewings' ? (
        <Viewings partner />
      ) : tab === 'applications' ? (
        <Lease partner />
      ) : tab === 'contract' && route.id ? (
        <MobileContract partner id={route.id} />
      ) : (
        <Staff tab={tab} admin={admin} />
      )}
    </>
  )
}
