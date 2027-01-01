import { useState } from 'react'
import {
  applicationStage,
  pendingApplication,
  pick,
  tokyoTime,
  yen,
  statusLabel,
  type Application,
  type ContractDetail,
} from '@iesora/shared'
import { useShell, useData, useAction, Loading } from './state'
import { ConfirmAction, FileField, PrivateFile, Reason, Status, textOf } from './Controls'
import { FeeFields, readCosts } from './FeeFields'
import { Costs } from './Detail'
const documents = 'image/jpeg,image/png,image/webp,application/pdf'
export default function Lease({ id }: { id: string }) {
  const { t, api, lang } = useShell()
  const res = useData('lease/' + id, (a) => a.get<Application>('/me/applications/' + id))
  if (!res.data) return <Loading {...res} />
  const app = res.data
  return (
    <div className="narrow flow">
      <a className="link" href="/me/leases">
        ← {t('leases')}
      </a>
      <div className="head">
        <h1>{app.property.title}</h1>
        <span className="badge">{applicationStage(app.status, lang)}</span>
      </div>
      <p>
        {app.agent.company} · {t('moveIn')} {app.desiredMoveInDate.slice(0, 10)} · {t('occupants')}{' '}
        {app.occupants}
      </p>
      {app.decisionNote && <p className="note">{app.decisionNote}</p>}
      {app.supplement && (
        <p>
          {pick(lang)('补充资料', '追加情報', 'More details')} · {app.supplement}
        </p>
      )}
      {app.status === 'needs_info' && (
        <Reason
          title={pick(lang)('补充资料', '情報を補足', 'Provide details')}
          path={'/me/applications/' + id + '/supplement'}
        />
      )}
      {app.feeSnapshot && (
        <details>
          <summary>
            {pick(lang)('申请时的费用', '申込時の費用', 'Costs when submitted')} ·{' '}
            {yen(app.feeSnapshot.costs.total)}
          </summary>
          <Costs fees={app.feeSnapshot.costs} />
        </details>
      )}
      {pendingApplication(app.status) && (
        <ConfirmAction
          title={t('withdraw')}
          work={() => api.post('/me/applications/' + id + '/withdraw')}
        />
      )}
      {app.contract && <ContractPanel id={app.contract.id} />}
    </div>
  )
}
export function ContractPanel({ id, partner = false }: { id: string; partner?: boolean }) {
  const { t, api, update, user, lang } = useShell()
  const { run, pending } = useAction()
  const res = useData('contract/' + id, (a) => a.get<ContractDetail>('/contracts/' + id))
  const [adding, set] = useState(false)
  const [picture, setPicture] = useState('')
  if (!res.data) return <Loading {...res} />
  const { contract: c, costs, files, photos, reviews } = res.data
  const path = '/contracts/' + id
  const editable = ['draft', 'agent_confirmed'].includes(c.status)
  const reviewed = reviews.some((r) => r.reviewerId === user?.id)
  const eligible = partner ? c.status === 'draft' : c.status === 'agent_confirmed'
  return (
    <div className="flow">
      <div className="box flow">
        <div className="head">
          <h2>
            {t('contract')} · {t('version')} {c.version}
          </h2>
          <Status value={c.status} />
        </div>
        <p>
          {t('rent')} {yen(c.monthlyRent)} · {t('mgmtFee')} {yen(c.mgmtFee)}
        </p>
        {c.terms.map((term, i) => (
          <p key={i}>
            {statusLabel(term.code, lang)} · {String(term.value)} {term.note}
          </p>
        ))}
        {c.note && <p className="prose">{c.note}</p>}
        {c.endReason && <p>{c.endReason}</p>}
        <Costs fees={costs} />
        {partner && editable && (
          <button className="soft" onClick={() => set(!adding)}>
            {t('change')}
          </button>
        )}
        {adding && partner && editable && (
          <form
            className="flow"
            key={c.version}
            onSubmit={(e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget)
              const terms = fd.getAll('termCode').flatMap((code, i) => {
                const value = textOf(fd, 'termValue' + i)
                return value ? [{ code, value, note: textOf(fd, 'termNote' + i) || undefined }] : []
              })
              void run(async () => {
                await api.send('/partner' + path, 'PUT', {
                  costItems: readCosts(fd),
                  terms,
                  note: textOf(fd, 'note'),
                  version: c.version,
                })
                set(false)
                update()
              })
            }}
          >
            <FeeFields items={costs.items} />
            {[
              'renewalFee',
              'moveOutCleaning',
              'noticeMonths',
              'pets',
              'instruments',
              'deductionRule',
              'other',
            ].map((code, i) => {
              const term = c.terms.find((v) => v.code === code)
              return (
                <div key={code} className="editorgrid">
                  <input type="hidden" name="termCode" value={code} />
                  <label>
                    {statusLabel(code, lang)}
                    <input name={'termValue' + i} defaultValue={String(term?.value ?? '')} />
                  </label>
                  <label>
                    {t('note')}
                    <input name={'termNote' + i} defaultValue={term?.note} />
                  </label>
                </div>
              )
            })}
            <label>
              {t('note')}
              <textarea name="note" defaultValue={c.note ?? ''} />
            </label>
            <button className="btn" disabled={pending}>
              {t('save')} · v{c.version + 1}
            </button>
          </form>
        )}
      </div>
      <section className="box flow">
        <h3>{t('attachment')}</h3>
        {files.map((f) => (
          <PrivateFile
            key={f.id}
            fileKey={f.fileKey}
            label={t('contract') + ' v' + f.version + ' · ' + tokyoTime(f.createdAt)}
          />
        ))}
        {c.status !== 'cancelled' && (
          <FileField
            purpose="contract"
            label={t('attachment')}
            accept={documents}
            onReady={async (fileKey) => {
              await api.post(path + '/files', { fileKey })
              update()
            }}
          />
        )}
        <div className="actions">
          {eligible && files.length > 0 && (
            <ConfirmAction
              title={t(partner ? 'confirm' : 'signContract')}
              tone="btn"
              work={() =>
                api.post((partner ? '/partner' : '/me') + path + '/confirm', { version: c.version })
              }
            >
              <p>
                {t('version')} {c.version} · {yen(costs.total)}
              </p>
              <p>{t('safety')}</p>
            </ConfirmAction>
          )}
          {editable && <Reason title={t('cancelContract')} path={path + '/cancel'} />}
          {c.status === 'signed' && <Reason title={t('endContract')} path={path + '/terminate'} />}
        </div>
      </section>
      {['signed', 'terminated'].includes(c.status) && (
        <>
          <section className="box flow">
            <h3>
              {t('move_in')} / {t('move_out')}
            </h3>
            {photos.map((p) => (
              <div key={p.id}>
                <PrivateFile image fileKey={p.fileKey} />
                <p>
                  {t(p.phase === 'move_in' ? 'move_in' : 'move_out')} · {p.caption}
                </p>
              </div>
            ))}
            {!partner && (
              <form
                className="flow"
                onSubmit={(e) => {
                  e.preventDefault()
                  const fd = new FormData(e.currentTarget)
                  void run(async () => {
                    await api.post('/me' + path + '/photos', {
                      phase: fd.get('phase'),
                      items: [{ fileKey: picture, caption: textOf(fd, 'caption') }],
                    })
                    setPicture('')
                    update()
                  })
                }}
              >
                <label>
                  <select name="phase">
                    <option value="move_in">{t('move_in')}</option>
                    <option value="move_out">{t('move_out')}</option>
                  </select>
                </label>
                <FileField label={t('photos')} purpose="evidence" onReady={setPicture} />
                <input name="caption" placeholder={t('note')} />
                <small>{t('appendOnly')}</small>
                <button className="btn" disabled={!picture || pending}>
                  {t('submit')}
                </button>
              </form>
            )}
          </section>
          <section className="box flow">
            <h3>{t('rating')}</h3>
            <small>{t('reviewHint')}</small>
            {reviews.map((r) => (
              <p className="note" key={r.id}>
                {'★'.repeat(r.stars)} · {r.body}
              </p>
            ))}
            {!reviewed && (
              <ConfirmAction
                title={t('postReview')}
                work={(fd) =>
                  api.post(path + '/reviews', { stars: Number(fd.get('stars')), body: textOf(fd, 'body') })
                }
              >
                <label>
                  {t('rate')}
                  <select name="stars">
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {'★'.repeat(n)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t('note')}
                  <textarea name="body" required />
                </label>
              </ConfirmAction>
            )}
          </section>
        </>
      )}
    </div>
  )
}
