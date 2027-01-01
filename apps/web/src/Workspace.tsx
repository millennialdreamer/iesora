import { useState } from 'react'

import {
  jstDate,
  tokyoTime,
  yen,
  type AdminStats,
  type AgencyStats,
  type Label,
  type PrivateAgent,
  type Property,
  type PlatformSettings,
  type Report,
  type Row,
  type Statement,
  type StatementDetail,
  type Inquiry,
  suspicionText,
} from '@iesora/shared'
import { useData, useShell, Loading, Empty, useAction } from './state'
import {
  Action,
  ConfirmAction,
  FileField,
  PrivateFile,
  Reason,
  RecordsList,
  Status,
  statusLabel,
  textOf,
} from './Controls'
import { Applications, Inquiries, Viewings } from './Records'
import { ListingEditor } from './ListingEditor'
import { ContractPanel } from './Lease'
import { useCover } from './atlas/Gallery'
const partnerTabs = [
  ['', 'overview'],
  ['properties', 'inventory'],
  ['inquiries', 'ledger'],
  ['viewings', 'viewList'],
  ['applications', 'applications'],
  ['statements', 'statements'],
  ['agreements', 'agreements'],
] as const
const adminTabs = [
  ['', 'overview'],
  ['agents', 'verification'],
  ['properties', 'inventory'],
  ['inquiries', 'ledger'],
  ['alerts', 'alerts'],
  ['reports', 'reports'],
  ['claims', 'claims'],
  ['statements', 'statements'],
  ['settings', 'settings'],
  ['audit-logs', 'auditLogs'],
] as const
export default function Workspace({
  side,
  tab,
  id,
  action,
}: {
  side: 'admin' | 'partner'
  tab: string
  id: string
  action: string
}) {
  const { t, user } = useShell()
  const admin = side === 'admin'
  const tabs = admin ? adminTabs : partnerTabs
  return (
    <div className="flow">
      <div className="pagehead">
        <h1>
          {admin ? t('admin') : user?.agent?.company} · {t('manage')}
        </h1>
        <a className="link" href="/notifications">
          {t('notifications')}
        </a>
      </div>
      <div className="tabs">
        {tabs.map(([path, k]) => (
          <a
            key={k}
            href={'/' + side + (path ? '/' + path : '')}
            className={'chip' + (path === tab ? ' selected' : '')}
          >
            {t(k)}
          </a>
        ))}
      </div>
      <div className="workspace">
        {!tab ? (
          <Overview admin={admin} />
        ) : tab === 'inquiries' ? (
          <Inquiries side={side} />
        ) : tab === 'properties' ? (
          !admin && (id === 'new' || id === 'import' || action === 'edit') ? (
            <ListingEditor id={action === 'edit' ? id : undefined} importing={id === 'import'} />
          ) : (
            <Inventory admin={admin} />
          )
        ) : tab === 'statements' ? (
          id ? (
            <Bill id={id} admin={admin} />
          ) : (
            <Statements admin={admin} />
          )
        ) : admin ? (
          tab === 'settings' ? (
            <Rules />
          ) : (
            <Moderation tab={tab} />
          )
        ) : tab === 'viewings' ? (
          <Viewings partner />
        ) : tab === 'applications' ? (
          <Applications partner focus={id} />
        ) : tab === 'contracts' ? (
          <ContractPanel partner id={id} />
        ) : tab === 'agreements' ? (
          <Agreements />
        ) : (
          <Empty />
        )}
      </div>
    </div>
  )
}
function Overview({ admin }: { admin: boolean }) {
  const { t, lang } = useShell()
  const r = useData('overview', (api) =>
    api.get<AgencyStats | AdminStats>(admin ? '/admin/overview' : '/partner/overview'),
  )
  if (!r.data) return <Loading {...r} />
  const stats = r.data
  const metrics: [string, number | string][] = [
    [t('published'), stats.liveListings],
    [t('inquiries'), stats.inquiries],
    [t('signedCount'), stats.signed],
  ]
  if ('conversionRate' in stats)
    metrics.push(
      [t('conversion'), stats.conversionRate / 100 + '%'],
      [t('statements'), stats.pendingStatements],
      [t('credit'), stats.creditScore],
    )
  return (
    <div className="flow">
      <div className="metrics">
        {metrics.map(([name, value]) => (
          <div className="box" key={name}>
            <small>{name}</small>
            <h2>{value}</h2>
          </div>
        ))}
      </div>
      {'pending' in stats ? (
        <div className="directory">
          {Object.entries(stats.pending).map(([k, v]) => (
            <a key={k} className="box head" href={'/admin/' + (k === 'disputes' ? 'statements' : k)}>
              <b>
                {t(
                  ((
                    { agents: 'verification', properties: 'inventory', disputes: 'dispute' } as Record<
                      string,
                      string
                    >
                  )[k] as Label) || (k as Label),
                )}
              </b>
              <strong>{v} →</strong>
            </a>
          ))}
        </div>
      ) : (
        <section className="box flow">
          <div className="head">
            <h2>{t('credit')}</h2>
            <strong>{stats.creditScore} / 100</strong>
          </div>
          {stats.creditBreakdown.map((l) => (
            <div className="kv" key={l.code}>
              <span>
                {statusLabel(l.code, lang)} × {l.count}
              </span>
              <b>
                {l.delta > 0 ? '+' : ''}
                {l.delta}
              </b>
            </div>
          ))}
          <div className="actions">
            <a className="btn" href="/partner/properties/new">
              {t('addHome')}
            </a>
            <a className="soft" href="/partner/inquiries">
              {t('ledger')} →
            </a>
          </div>
        </section>
      )}
    </div>
  )
}
function Inventory({ admin }: { admin: boolean }) {
  const { lang, t, api } = useShell()
  const [status, pick] = useState('')
  const [entry, edit] = useState(''),
    [q, search] = useState('')
  const query = new URLSearchParams()
  if (status) query.set('status', status)
  if (q) query.set('q', q)
  const src = (admin ? '/admin' : '/partner') + '/properties' + (query.size ? '?' + query : '')
  return (
    <div className="flow">
      <div className="head">
        <select
          className="plainselect"
          aria-label={t('filter')}
          value={status}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">{t('seeAll')}</option>
          {(['draft', 'in_review', 'published', 'rejected', 'hidden', 'rented'] as const).map((k) => (
            <option value={k} key={k}>
              {t(k)}
            </option>
          ))}
        </select>
        {!admin && (
          <div className="actions">
            <a className="soft" href="/partner/properties/import">
              {t('importHome')}
            </a>
            <a className="btn" href="/partner/properties/new">
              ＋ {t('addHome')}
            </a>
          </div>
        )}
      </div>
      <form
        className="flex"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          search(entry.trim())
        }}
      >
        <input
          className="grow"
          aria-label={t('search')}
          value={entry}
          maxLength={120}
          onChange={(e) => edit(e.target.value)}
          placeholder={t('search')}
        />
        <button className="soft">{t('search')}</button>
        {q && (
          <button
            type="button"
            className="link"
            onClick={() => {
              edit('')
              search('')
            }}
          >
            {t('seeAll')}
          </button>
        )}
      </form>
      <RecordsList<Property> key={src} path={src}>
        {(p) => {
          const path = '/properties/' + p.id
          return (
            <>
              <div className="head">
                <div className="flex">
                  <Thumb p={p} />
                  <div>
                    <a href={'/rent/' + p.id}>
                      <h3>
                        {p.title}　{yen(p.rent)}
                      </h3>
                    </a>
                    <p className="muted">
                      {p.addressFull} · {p.layout} · {p.sizeSqm} m²
                    </p>
                    <small>
                      {p.agent.company} · {tokyoTime(p.availabilityConfirmedAt)}
                    </small>
                  </div>
                </div>
                <Status value={p.status} />
              </div>
              {p.photos.length > 0 && p.status !== 'published' && (
                <div className="chips">
                  {p.photos.map((f) => (
                    <PrivateFile key={f.fileKey} fileKey={f.fileKey} image />
                  ))}
                </div>
              )}
              {p.rejectReason && <p className="note">{p.rejectReason}</p>}
              {suspicionText(p.suspicion, lang).map((x) => (
                <p className="note" key={x}>
                  {x}
                </p>
              ))}
              {admin ? (
                p.status === 'in_review' && (
                  <div className="actions">
                    <Reason title={t('accept')} path={'/admin' + path + '/approve'} />
                    <Reason title={t('reject')} path={'/admin' + path + '/reject'} />
                  </div>
                )
              ) : (
                <div className="actions">
                  <a className="soft" href={'/partner' + path + '/edit'}>
                    {t('change')}
                  </a>
                  <a className="soft" href={'/partner/properties/new?copy=' + p.id}>
                    {t('copyUnit')}
                  </a>
                  {['draft', 'rejected'].includes(p.status) && (
                    <Action title={t('submitReview')} tone="btn" work={() => api.post(path + '/submit')} />
                  )}
                  {p.status === 'published' && (
                    <>
                      <Action title={t('available')} work={() => api.post(path + '/confirm-available')} />
                      <ConfirmAction
                        title={t('hide')}
                        work={(fd) =>
                          api.post(path + '/hide', {
                            reason: fd.get('reason'),
                            note: textOf(fd, 'note') || undefined,
                          })
                        }
                      >
                        <label>
                          {t('reason')}
                          <select name="reason" required defaultValue="">
                            <option value="">{t('choose')}</option>
                            <option value="withdrawn">撤回 / Withdrawn</option>
                            <option value="listing_error">录入错误 / Error</option>
                            <option value="other">{t('other')}</option>
                          </select>
                        </label>
                        <label>
                          {t('note')}
                          <input name="note" />
                        </label>
                      </ConfirmAction>
                      <ConfirmAction
                        title={t('markRented')}
                        work={(fd) =>
                          api.post(path + '/rent-out', {
                            reason: 'leased',
                            note: textOf(fd, 'note') || undefined,
                          })
                        }
                      >
                        <p>
                          {p.title} · {t('rented')}
                        </p>
                        <label>
                          {t('note')}
                          <input name="note" />
                        </label>
                      </ConfirmAction>
                    </>
                  )}
                  {['hidden', 'rented'].includes(p.status) && (
                    <Action title={t('restore')} work={() => api.post(path + '/republish')} />
                  )}
                  <ConfirmAction
                    title={t('removeListing')}
                    tone="link danger"
                    work={() => api.send(path, 'DELETE')}
                  />
                </div>
              )}
            </>
          )
        }}
      </RecordsList>
    </div>
  )
}

function Statements({ admin }: { admin: boolean }) {
  const { t, api, update } = useShell()
  const [month, set] = useState('')
  const path = admin ? '/admin/statements' : '/partner/statements'
  return (
    <div className="flow">
      <div className="head">
        <label>
          {t('period')}
          <input type="month" value={month} onChange={(e) => set(e.target.value)} />
        </label>
        {admin && (
          <ConfirmAction
            title={t('generate')}
            tone="btn"
            work={async (fd) => {
              const m = textOf(fd, 'month')
              await api.post(path + '/generate', { month: m })
              set(m)
              update()
            }}
          >
            <label>
              {t('period')}
              <input required type="month" name="month" defaultValue={month || jstDate().slice(0, 7)} />
            </label>
          </ConfirmAction>
        )}
      </div>
      <RecordsList<Statement> path={path + (month ? '?month=' + month : '')}>
        {(s) => (
          <>
            <div className="head">
              <h3>
                {s.month} · {s.agent.company}
              </h3>
              <Status value={s.status} />
            </div>
            <div className="head">
              <p>
                {t('inquiries')} {s.inquiryCount}　{t('signedCount')} {s.dealCount}　<b>{yen(s.amount)}</b>
              </p>
              <a href={path + '/' + s.id} className="link">
                {t('detailsLink')} →
              </a>
            </div>
          </>
        )}
      </RecordsList>
    </div>
  )
}
function Bill({ admin, id }: { admin: boolean; id: string }) {
  const { t, api, lang } = useShell()
  const path = (admin ? '/admin' : '/partner') + '/statements/' + id
  const r = useData(path, (a) => a.get<StatementDetail>(path))
  const config = useData('billing-' + admin, async (a) =>
    admin ? (await a.get<PlatformSettings>('/admin/settings')).billing.enabled : false,
  )
  if (!r.data) return <Loading {...r} />
  const { statement: s, lines } = r.data
  const ops: [string, Label][] = []
  if (admin) {
    if (s.status === 'generated' || s.status === 'disputed') ops.push(['send', 'sendBill'])
    if (s.status === 'disputed') ops.push(['regenerate', 'regenerate'])
    if (config.data) {
      if (s.status === 'confirmed') ops.push(['mark-invoiced', 'invoice'])
      if (s.status === 'invoiced') ops.push(['mark-overdue', 'markOverdue'])
      if (['overdue', 'invoiced'].includes(s.status)) ops.push(['mark-paid', 'markPaid'])
    }
  } else if (s.status === 'sent') ops.push(['confirm', 'confirm'])
  return (
    <div className="box flow">
      <a className="link" href={admin ? '/admin/statements' : '/partner/statements'}>
        ← {t('statements')}
      </a>
      <div className="head">
        <h2>
          {s.month} · {s.agent.company}
        </h2>
        <Status value={s.status} />
      </div>
      <p>
        {t('inquiries')} {s.inquiryCount}　{t('signedCount')} {s.dealCount}　<b>{yen(s.amount)}</b>
      </p>
      {s.disputeNote && <p className="note">{s.disputeNote}</p>}
      {lines.map((line) => (
        <div key={line.id} className="kv">
          <span>
            {statusLabel(line.kind, lang)} · {line.inquiry.propertySnapshot.title}
            <br />
            <small>{line.inquiry.no}</small>
          </span>
          <b>{yen(line.amount)}</b>
        </div>
      ))}
      <div className="actions">
        {ops.map(([op, label]) => (
          <ConfirmAction key={op} tone="btn" title={t(label)} work={() => api.post(path + '/' + op)}>
            <p>
              {s.month} · {yen(s.amount)}
            </p>
          </ConfirmAction>
        ))}
        {!admin && s.status === 'sent' && (
          <Reason path={path + '/dispute'} field="note" title={t('dispute')} />
        )}
      </div>
    </div>
  )
}
function Agreements() {
  const { t, api } = useShell()
  const [key, set] = useState('')
  return (
    <div className="flow">
      <ConfirmAction
        title={t('agreements') + ' ＋'}
        work={async (fd) => {
          await api.post('/partner/agreements', {
            fileKey: key,
            startsOn: fd.get('startsOn'),
            endsOn: textOf(fd, 'endsOn') || undefined,
            note: textOf(fd, 'note') || undefined,
          })
          set('')
        }}
      >
        <FileField
          purpose="contract"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          label={t('attachment')}
          required
          onReady={set}
        />
        <label>
          {t('date')}
          <input type="date" name="startsOn" required />
        </label>
        <label>
          {t('date')} · {t('optional')}
          <input type="date" name="endsOn" />
        </label>
        <label>
          {t('note')}
          <textarea name="note" />
        </label>
      </ConfirmAction>
      <RecordsList<
        Row & { fileKey: string; startsOn: string; endsOn: string | null; note: string | null }
      > path="/partner/agreements">
        {(r) => (
          <>
            <h3>
              {r.startsOn.slice(0, 10)} – {r.endsOn?.slice(0, 10) || '…'}
            </h3>
            <p>{r.note}</p>
            <PrivateFile fileKey={r.fileKey} />
          </>
        )}
      </RecordsList>
    </div>
  )
}

function Moderation({ tab }: { tab: string }) {
  const { t, lang } = useShell()
  const path = '/admin/' + tab
  if (tab === 'agents')
    return (
      <RecordsList<PrivateAgent> path={path}>
        {(a) => (
          <>
            <div className="head">
              <h3>{a.company}</h3>
              <Status value={a.verifyStatus} />
            </div>
            <p>
              {a.licenseNo}　{a.representative}　{a.phone}
            </p>
            <PrivateFile label={t('licenseFile')} fileKey={a.licenseFileKey} />
            <div className="actions">
              {a.verifyStatus === 'pending' ? (
                <>
                  <Reason title={t('accept')} path={path + '/' + a.id + '/approve'} />
                  <Reason title={t('reject')} path={path + '/' + a.id + '/reject'} />
                </>
              ) : a.verifyStatus === 'approved' ? (
                <Reason title={t('revoke')} path={path + '/' + a.id + '/revoke'} />
              ) : (
                a.rejectReason
              )}
            </div>
          </>
        )}
      </RecordsList>
    )
  if (tab === 'reports')
    return (
      <RecordsList<Report> path={path}>
        {(r) => (
          <>
            <div className="head">
              <h3>
                {r.reason} · {r.targetType}
              </h3>
              <Status value={r.status} />
            </div>
            <small>{r.targetId}</small>
            <p>{r.note || r.result}</p>
            {r.evidenceKeys.map((key) => (
              <PrivateFile fileKey={key} key={key} />
            ))}
            <div className="actions">
              {r.status === 'open' ? (
                <Reason
                  title={t('investigating')}
                  path={path + '/' + r.id + '/investigate'}
                  field="result"
                />
              ) : r.status === 'investigating' ? (
                <>
                  <Reason title={t('acceptReport')} path={path + '/' + r.id + '/resolve'} field="result" />
                  <Reason title={t('reject')} path={path + '/' + r.id + '/dismiss'} field="result" />
                </>
              ) : (
                r.result
              )}
            </div>
          </>
        )}
      </RecordsList>
    )
  if (tab === 'claims' || tab === 'alerts')
    return (
      <RecordsList<
        Row & {
          type: string
          note: string
          agent?: { company: string }
          reason: string
          status: string
          inquiry?: Inquiry
          result?: string
          adminNote?: string
        }
      >
        path={path}
      >
        {(r) => (
          <>
            <div className="head">
              <h3>{r.type ? statusLabel(r.type, lang) : r.reason}</h3>
              <Status value={r.status} />
            </div>
            <p>
              {r.agent?.company} · {r.inquiry?.propertySnapshot.title} {r.inquiry?.no}
            </p>
            <small>{tokyoTime(r.createdAt)}</small>
            <p>{suspicionText(r.note, lang).join(' · ') || r.note || r.result || r.adminNote}</p>
            <div className="actions">
              {tab === 'claims' && r.status === 'pending' ? (
                <>
                  <Reason title={t('accept')} path={path + '/' + r.id + '/approve'} field="note" />
                  <Reason title={t('reject')} path={path + '/' + r.id + '/reject'} field="note" />
                </>
              ) : tab === 'alerts' && r.status === 'open' ? (
                <Reason title={t('resolved')} path={path + '/' + r.id + '/resolve'} field="result" />
              ) : null}
            </div>
          </>
        )}
      </RecordsList>
    )
  if (tab === 'audit-logs')
    return (
      <RecordsList<Row & { actorId: string; action: string; targetId: string; after: unknown }> path={path}>
        {(a) => (
          <>
            <div className="head">
              <b>{a.action}</b>
              <small>{tokyoTime(a.createdAt)}</small>
            </div>
            <small>
              {a.actorId || 'system'} → {a.targetId}
            </small>
            <code>{JSON.stringify(a.after)}</code>
          </>
        )}
      </RecordsList>
    )
  return <Empty />
}
function Rules() {
  const { api, t, lang, toast, update } = useShell(),
    { run, pending } = useAction()
  const data = useData('settings', (a) => a.get<PlatformSettings>('/admin/settings'))
  if (!data.data) return <Loading {...data} />
  const s = data.data
  return (
    <form
      className="box flow"
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        void run(async () => {
          await api.patch('/admin/settings', {
            billing: { enabled: fd.has('billing') },
            serviceFeeRateBp: Number(fd.get('rate')),
            followupDays: Number(fd.get('days')),
            features: Object.fromEntries(Object.keys(s.features).map((k) => [k, fd.has(k)])),
            credit: Object.fromEntries(Object.keys(s.credit).map((k) => [k, Number(fd.get(k))])),
          })
          update()
          toast(t('saved'))
        })
      }}
    >
      <label className="check">
        <input type="checkbox" name="billing" defaultChecked={s.billing.enabled} />
        {t('billingEnabled')}
      </label>
      <div className="editorgrid">
        <label>
          费率 / 料率 / Rate (bp · 3000 = 30%)
          <input name="rate" type="number" required min={0} max={10000} defaultValue={s.serviceFeeRateBp} />
        </label>
        <label>
          {t('days')}
          <input name="days" type="number" required min={1} max={365} defaultValue={s.followupDays} />
        </label>
      </div>
      <h3>{t('credit')}</h3>
      <div className="editorgrid">
        {Object.entries(s.credit).map(([k, v]) => (
          <label key={k}>
            {statusLabel(k, lang)}
            <input name={k} type="number" min={-100} max={100} required defaultValue={v} />
          </label>
        ))}
      </div>
      <h3>P2 · {t('coming')}</h3>
      <div className="chips">
        {Object.entries(s.features).map(([k, v]) => (
          <label className="check" key={k}>
            <input type="checkbox" name={k} defaultChecked={v} />
            {statusLabel(k, lang)}
          </label>
        ))}
      </div>
      <button className="btn fit" disabled={pending}>
        {t('save')}
      </button>
    </form>
  )
}
function Thumb({ p }: { p: Property }) {
  const cover = useCover(p)
  return <img className="list-thumb" alt="" src={cover.src} onError={cover.onError} />
}
