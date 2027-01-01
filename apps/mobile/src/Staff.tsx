import { useState } from 'react'
import { Text, View, Switch } from './native'
import {
  statusLabel,
  suspicionText,
  jstDate,
  tokyoTime,
  yen,
  type AgencyStats,
  type AdminStats,
  type PrivateAgent,
  type Property,
  type Statement,
  type StatementDetail,
  type Report,
  type PlatformSettings,
  type Row,
} from '@iesora/shared'
import { useApp, useLoad, ui, Pair, Field, Chip, Button, Wait } from './base'
import { Attachment, Command, List, SelectFile, Submit } from './Common'
import { Editor } from './Editor'

export function Staff({ tab, admin }: { tab: string; admin: boolean }) {
  const { api, t, lang, navigate, route } = useApp()
  const path = admin ? '/admin' : '/partner'
  const [entry, edit] = useState(''),
    [q, search] = useState(''),
    [status, filter] = useState('')
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (status) params.set('status', status)
  const src = path + '/properties' + (params.toString() ? '?' + params : '')
  if (tab === 'addHome' && !admin) return <Editor id={route.id} copy={route.q === 'copy'} />
  if (tab === 'inventory' || tab === 'properties')
    return (
      <>
        <Field
          label={t('search')}
          value={entry}
          onChangeText={edit}
          maxLength={120}
          onSubmitEditing={() => search(entry.trim())}
        />
        <View style={ui.row}>
          <Button mode="soft" label={t('search')} action={() => search(entry.trim())} />
          <Button
            mode="link"
            label={t('seeAll')}
            action={() => {
              filter('')
              edit('')
              search('')
            }}
          />
        </View>
        <View style={ui.row}>
          {['in_review', 'published', 'draft', 'rejected', 'hidden', 'rented'].map((k) => (
            <Chip
              key={k}
              label={statusLabel(k, lang)}
              selected={status === k}
              action={() => filter(status === k ? '' : k)}
            />
          ))}
        </View>
        <List<Property> key={src} path={src}>
          {(p) => {
            const link = '/properties/' + p.id
            return (
              <>
                <Text style={ui.h3}>
                  {p.title} · {statusLabel(p.status, lang)}
                </Text>
                <Text style={ui.text}>
                  {p.addressFull} · {p.layout} · {p.sizeSqm} m² · {yen(p.rent)}
                </Text>
                <Text style={ui.muted}>{p.description}</Text>
                {p.photos.map((f) => (
                  <Attachment key={f.fileKey} image fileKey={f.fileKey} />
                ))}
                {p.rejectReason && <Text style={ui.note}>{p.rejectReason}</Text>}
                {suspicionText(p.suspicion, lang).map((x) => (
                  <Text key={x} style={ui.note}>
                    {x}
                  </Text>
                ))}
                <View style={ui.row}>
                  {admin ? (
                    p.status === 'in_review' && (
                      <>
                        <Command label={t('accept')} path={path + link + '/approve'} input="reason" />
                        <Command label={t('reject')} path={path + link + '/reject'} input="reason" />
                      </>
                    )
                  ) : (
                    <>
                      <Button
                        mode="soft"
                        label={t('change')}
                        action={() => navigate({ tab: 'manage', sub: 'addHome', id: p.id })}
                      />
                      <Button
                        mode="soft"
                        label={t('copyUnit')}
                        action={() => navigate({ tab: 'manage', sub: 'addHome', id: p.id, q: 'copy' })}
                      />
                      {['draft', 'rejected'].includes(p.status) && (
                        <Command label={t('submitReview')} path={link + '/submit'} />
                      )}
                      {['rented', 'hidden'].includes(p.status) && (
                        <Command label={t('restore')} path={link + '/republish'} />
                      )}
                      {p.status === 'published' && (
                        <>
                          <Submit
                            label={t('available')}
                            work={() => api.post(link + '/confirm-available')}
                          />
                          <Command
                            label={t('hide')}
                            path={link + '/hide'}
                            input="note"
                            body={{ reason: 'withdrawn' }}
                          />
                          <Command
                            label={t('markRented')}
                            path={link + '/rent-out'}
                            body={{ reason: 'leased' }}
                          />
                        </>
                      )}
                      <Command label={t('removeListing')} work={() => api.send(link, 'DELETE')} />
                    </>
                  )}
                </View>
              </>
            )
          }}
        </List>
      </>
    )
  if (tab === 'statements') return <Bills admin={admin} />
  if (tab === 'agreements') return <Agreements />
  if (admin && tab === 'settings') return <Rules />
  if (admin && tab === 'verification')
    return (
      <List<PrivateAgent> path="/admin/agents">
        {(a) => (
          <>
            <Text style={ui.h3}>
              {a.company} · {a.verifyStatus}
            </Text>
            <Text style={ui.text}>
              {a.licenseNo} · {a.representative} · {a.phone}
            </Text>
            <Attachment fileKey={a.licenseFileKey} />
            <View style={ui.row}>
              {a.verifyStatus === 'pending' ? (
                <>
                  <Command label={t('accept')} path={'/admin/agents/' + a.id + '/approve'} input="reason" />
                  <Command label={t('reject')} path={'/admin/agents/' + a.id + '/reject'} input="reason" />
                </>
              ) : (
                a.verifyStatus === 'approved' && (
                  <Command label={t('revoke')} path={'/admin/agents/' + a.id + '/revoke'} input="reason" />
                )
              )}
            </View>
          </>
        )}
      </List>
    )
  if (admin && tab === 'reports')
    return (
      <List<Report> path="/admin/reports">
        {(r) => (
          <>
            <Text style={ui.h3}>
              {statusLabel(r.reason, lang)} · {statusLabel(r.status, lang)}
            </Text>
            <Text style={ui.text}>{r.note}</Text>
            {r.evidenceKeys.map((k) => (
              <Attachment key={k} fileKey={k} />
            ))}
            {r.status === 'open' ? (
              <Command
                label={t('investigating')}
                path={'/admin/reports/' + r.id + '/investigate'}
                input="result"
              />
            ) : r.status === 'investigating' ? (
              <>
                <Command
                  label={t('acceptReport')}
                  path={'/admin/reports/' + r.id + '/resolve'}
                  input="result"
                />
                <Command label={t('reject')} path={'/admin/reports/' + r.id + '/dismiss'} input="result" />
              </>
            ) : (
              <Text>{r.result}</Text>
            )}
          </>
        )}
      </List>
    )
  if (admin && ['alerts', 'claims', 'auditLogs'].includes(tab))
    return (
      <List<
        Row & {
          action: string
          type: string
          status: string
          reason: string
          result?: string
          targetId?: string
          inquiryId?: string
        }
      >
        path={'/admin/' + (tab === 'auditLogs' ? 'audit-logs' : tab)}
      >
        {(r) => (
          <>
            <Text style={ui.h3}>{r.action || (r.type ? statusLabel(r.type, lang) : r.reason)}</Text>
            <Text style={ui.muted}>
              {tokyoTime(r.createdAt)} · {r.status ? statusLabel(r.status, lang) : r.targetId} {r.inquiryId}
            </Text>
            {tab === 'alerts' && r.status === 'open' && (
              <Command label={t('resolved')} path={'/admin/alerts/' + r.id + '/resolve'} input="result" />
            )}
            {tab === 'claims' && r.status === 'pending' && (
              <>
                <Command label={t('accept')} path={'/admin/claims/' + r.id + '/approve'} input="note" />
                <Command label={t('reject')} path={'/admin/claims/' + r.id + '/reject'} input="note" />
              </>
            )}
          </>
        )}
      </List>
    )
  return <Overview path={path} />
}
function Overview({ path }: { path: string }) {
  const { t, lang } = useApp()
  const r = useLoad(path, (a) => a.get<AdminStats | AgencyStats>(path + '/overview'))
  if (!r.data) return <Wait {...r} />
  const s = r.data
  return (
    <View style={ui.box}>
      <Pair bold label={t('published')} value={String(s.liveListings)} />
      <Pair label={t('inquiries')} value={String(s.inquiries)} />
      <Pair label={t('signedCount')} value={String(s.signed)} />
      {'pending' in s ? (
        Object.entries(s.pending).map(([k, n]) => (
          <Pair key={k} label={statusLabel(k, lang)} value={String(n)} />
        ))
      ) : (
        <>
          <Pair label={t('conversion')} value={s.conversionRate / 100 + '%'} />
          <Pair label={t('statements')} value={String(s.pendingStatements)} />
          <Pair bold label={t('credit')} value={String(s.creditScore)} />
          {s.creditBreakdown.map((l) => (
            <Pair
              key={l.code}
              label={statusLabel(l.code, lang) + ' × ' + l.count}
              value={String(l.delta)}
            />
          ))}
        </>
      )}
    </View>
  )
}
function Bills({ admin }: { admin: boolean }) {
  const { api, t, lang, route, navigate } = useApp()
  const prefix = (admin ? '/admin' : '/partner') + '/statements'
  const [month, set] = useState(jstDate().slice(0, 7))
  const r = useLoad(prefix + route.id, (a) =>
    route.id ? a.get<StatementDetail>(prefix + '/' + route.id) : Promise.resolve(null),
  )
  const cfg = useLoad('bill-preferences', (a) =>
    admin ? a.get<PlatformSettings>('/admin/settings') : Promise.resolve(null),
  )
  if (!route.id)
    return (
      <>
        {admin && (
          <>
            <Field label={t('period')} value={month} onChangeText={set} />
            <Submit label={t('generate')} work={() => api.post(prefix + '/generate', { month })} />
          </>
        )}
        <List<Statement> path={prefix}>
          {(s) => (
            <>
              <Text style={ui.h3}>
                {s.month} · {s.agent.company}
              </Text>
              <Text style={ui.text}>
                {t('inquiries')} {s.inquiryCount} · {t('deals')} {s.dealCount}
              </Text>
              <Pair bold label={statusLabel(s.status, lang)} value={yen(s.amount)} />
              <Button
                mode="soft"
                label={t('detailsLink')}
                action={() => navigate({ tab: 'manage', sub: 'statements', id: s.id })}
              />
            </>
          )}
        </List>
      </>
    )
  if (!r.data) return <Wait {...r} />
  const { statement: s, lines } = r.data
  const path = prefix + '/' + s.id
  return (
    <View style={ui.box}>
      <Button
        mode="link"
        label={t('backList')}
        action={() => navigate({ tab: 'manage', sub: 'statements' })}
      />
      <Text style={ui.h3}>
        {s.month} · {s.agent.company}
      </Text>
      <Pair bold label={statusLabel(s.status, lang)} value={yen(s.amount)} />
      <Text style={ui.muted}>{s.disputeNote}</Text>
      {lines.map((l) => (
        <Pair key={l.id} label={l.inquiry.no + ' · ' + statusLabel(l.kind, lang)} value={yen(l.amount)} />
      ))}
      {!admin && s.status === 'sent' && (
        <>
          <Command label={t('confirm')} path={path + '/confirm'} />
          <Command label={t('dispute')} path={path + '/dispute'} input="note" />
        </>
      )}
      {admin && (
        <>
          {['generated', 'disputed'].includes(s.status) && (
            <Command label={t('sendBill')} path={path + '/send'} />
          )}
          {s.status === 'disputed' && <Command label={t('regenerate')} path={path + '/regenerate'} />}
          {cfg.data?.billing.enabled && (
            <>
              {s.status === 'confirmed' && <Command label={t('invoice')} path={path + '/mark-invoiced'} />}
              {s.status === 'invoiced' && (
                <Command label={t('markOverdue')} path={path + '/mark-overdue'} />
              )}
              {['invoiced', 'overdue'].includes(s.status) && (
                <Command label={t('markPaid')} path={path + '/mark-paid'} />
              )}
            </>
          )}
        </>
      )}
    </View>
  )
}

function Agreements() {
  const { api, t } = useApp()
  const [key, attach] = useState(''),
    [date, set] = useState(jstDate())
  return (
    <>
      <SelectFile label={t('attachment') + (key ? ' ✓' : '')} purpose="contract" onReady={attach} />
      <Field label={t('date')} value={date} onChangeText={set} />
      <Submit
        label={t('submit')}
        disabled={!key}
        work={async () => {
          await api.post('/partner/agreements', { fileKey: key, startsOn: date })
          attach('')
        }}
      />
      <List<Row & { fileKey: string; startsOn: string }> path="/partner/agreements">
        {(a) => (
          <>
            <Text style={ui.text}>{a.startsOn.slice(0, 10)}</Text>
            <Attachment fileKey={a.fileKey} />
          </>
        )}
      </List>
    </>
  )
}
function Rules() {
  const r = useLoad('rules', (a) => a.get<PlatformSettings>('/admin/settings'))
  return r.data ? <Options initial={r.data} /> : <Wait {...r} />
}
function Options({ initial }: { initial: PlatformSettings }) {
  const { t, api, toast, lang } = useApp()
  const [s, change] = useState(initial)
  return (
    <View style={ui.box}>
      <View style={ui.between}>
        <Text style={ui.label}>{t('billingEnabled')}</Text>
        <Switch
          value={s.billing.enabled}
          onValueChange={(enabled) => change({ ...s, billing: { enabled } })}
        />
      </View>
      <Field
        label="费率 / Rate (bp)"
        value={String(s.serviceFeeRateBp)}
        keyboardType="number-pad"
        onChangeText={(v) => change({ ...s, serviceFeeRateBp: Number(v) })}
      />
      <Field
        label={t('days')}
        value={String(s.followupDays)}
        keyboardType="number-pad"
        onChangeText={(v) => change({ ...s, followupDays: Number(v) })}
      />
      <Text style={ui.h3}>{t('credit')}</Text>
      {Object.entries(s.credit).map(([k, n]) => (
        <Field
          key={k}
          label={statusLabel(k, lang)}
          defaultValue={String(n)}
          onChangeText={(v) => change({ ...s, credit: { ...s.credit, [k]: Number(v) } })}
        />
      ))}
      <Text style={ui.h3}>P2 · {t('coming')}</Text>
      {Object.entries(s.features).map(([k, v]) => (
        <View key={k} style={ui.between}>
          <Text style={ui.label}>{k}</Text>
          <Switch
            value={v}
            onValueChange={(value) => change({ ...s, features: { ...s.features, [k]: value } })}
          />
        </View>
      ))}
      <Submit
        label={t('save')}
        work={async () => {
          await api.patch('/admin/settings', s)
          toast(t('saved'))
        }}
      />
    </View>
  )
}
