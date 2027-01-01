import { applicationStage } from '@iesora/shared'
import { Costs } from './Detail'
import { useState } from 'react'
import {
  localTime,
  pick,
  tokyoTime,
  yen,
  type Viewing,
  type Inquiry,
  type Application,
} from '@iesora/shared'
import { useShell, go } from './state'
import {
  Action,
  ConfirmAction,
  Reason,
  RecordsList,
  ReportAction,
  SlotFields,
  readSlots,
  slotText,
  Status,
  textOf,
} from './Controls'

function DealTerms({ q }: { q: Inquiry }) {
  const { t } = useShell()
  if (!q.awaitingTenant || !q.markedSignedAt || !q.markedRent) return null
  return (
    <div className="note">
      <b>
        {t('dealRent')} · {yen(q.markedRent)}
      </b>
      <div>
        {t('signedOn')} · {tokyoTime(q.markedSignedAt)}
      </div>
    </div>
  )
}
function InquiryActions({ q }: { q: Inquiry }) {
  const { t, api } = useShell()
  const [choice, setChoice] = useState('looking')
  if (q.status === 'signed' || q.signedAt) return null
  return (
    <>
      {q.awaitingTenant && (
        <ConfirmAction
          title={t('confirmDeal')}
          confirm={t('yesDeal')}
          work={() => api.outcome(q, { outcome: 'signed', bypassReported: false })}
        >
          <strong>
            {q.propertySnapshot.title} · {q.agent.company}
          </strong>
          <DealTerms q={q} />
          <p>{t('confirmCopy')}</p>
        </ConfirmAction>
      )}
      <ConfirmAction
        title={t('feedback')}
        confirm={q.awaitingTenant && choice === 'signed' ? t('sendDealFeedback') : t('sendFeedback')}
        work={(fd) =>
          api.outcome(q, {
            outcome: choice === 'signed' || choice === 'none' ? choice : 'looking',
            bypassReported: fd.has('bypass'),
            note: textOf(fd, 'note') || undefined,
          })
        }
      >
        <strong>
          {q.propertySnapshot.title} · {q.agent.company}
        </strong>
        <DealTerms q={q} />
        <label>
          {t('result')}
          <select name="outcome" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="looking">{t('looking')}</option>
            <option value="signed">{t('signed')}</option>
            <option value="none">{t('noDeal')}</option>
          </select>
        </label>
        <p>
          {q.awaitingTenant ? t(choice === 'signed' ? 'confirmCopy' : 'declineNote') : t('followupNote')}
        </p>
        <label className="check">
          <input type="checkbox" name="bypass" />
          {t('bypass')}
        </label>
        <label>
          {t('note')}
          <textarea name="note" />
        </label>
      </ConfirmAction>
    </>
  )
}
export function Inquiries({ side = 'me' }: { side?: 'me' | 'partner' | 'admin' }) {
  const { t, api } = useShell()
  const [month, period] = useState(''),
    [status, filter] = useState('')
  const agent = side === 'partner',
    student = side === 'me'
  const path =
    '/' + side + '/inquiries?' + (month ? 'month=' + month + '&' : '') + (status ? 'status=' + status : '')
  return (
    <div className="flow">
      {!student && (
        <div className="chips">
          <label>
            {t('period')}
            <input type="month" value={month} onChange={(e) => period(e.target.value)} />
          </label>
          <label>
            {t('filter')}
            <select value={status} onChange={(e) => filter(e.target.value)}>
              <option value="">{t('seeAll')}</option>
              {(['new', 'contacted', 'viewing', 'lost', 'closed', 'signed'] as const).map((v) => (
                <option value={v} key={v}>
                  {t(v)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <RecordsList<Inquiry> path={path}>
        {(q) => {
          const prefix = '/partner/inquiries/' + q.id
          const active = ['new', 'contacted', 'viewing'].includes(q.status)
          return (
            <>
              <div className="head">
                <h3>{q.propertySnapshot.title}</h3>
                <Status value={q.awaitingTenant ? 'awaitingTenant' : q.status} />
              </div>
              <small>
                {q.no} · {tokyoTime(q.createdAt)} · {yen(q.propertySnapshot.rent)}
              </small>
              <p>
                {q.agent.company} · {q.student.nickname}{' '}
                {q.contact && ' · ' + t(q.contact.method) + ' ' + q.contact.value}
              </p>
              <DealTerms q={q} />
              {q.status === 'signed' && q.signedRent && q.signedAt && (
                <b>
                  {t('dealRent')} · {yen(q.signedRent)} · {tokyoTime(q.signedAt)} JST
                </b>
              )}
              {q.thread?.messages[0]?.body && <p className="note">{q.thread.messages[0].body}</p>}
              {student && (
                <>
                  <div className="actions">
                    <a className="btn compact" href={'/messages/' + q.threadId}>
                      {t('chat')}
                    </a>
                    <a className="soft" href={'/rent/' + q.propertyId}>
                      {t('cta')}
                    </a>
                    <InquiryActions key={q.updatedAt} q={q} />
                  </div>
                  {q.followupSentAt && ['pending', 'looking'].includes(q.userOutcome) && active && (
                    <span className="tag fit">{t('followup')}</span>
                  )}
                  <ReportAction targetType="inquiry" targetId={q.id} />
                </>
              )}
              {agent && (
                <div className="actions">
                  <a className="btn compact" href={'/messages/' + q.threadId}>
                    {t('chat')}
                  </a>
                  {['new', 'contacted', 'lost'].includes(q.status) && (
                    <Action
                      title={q.status === 'contacted' ? t('viewing') : t('contacted')}
                      work={() =>
                        api.post(prefix + '/status', {
                          status: q.status === 'contacted' ? 'viewing' : 'contacted',
                        })
                      }
                    />
                  )}
                  {active &&
                    (['lost', 'closed'] as const).map((s) => (
                      <ConfirmAction
                        title={t(s)}
                        key={s}
                        work={(fd) =>
                          api.post(prefix + '/status', { status: s, note: textOf(fd, 'note') || undefined })
                        }
                      >
                        <label>
                          {t('note')}
                          <input name="note" />
                        </label>
                      </ConfirmAction>
                    ))}
                  {active && !q.awaitingTenant && (
                    <ConfirmAction
                      title={t('markSigned')}
                      work={(fd) =>
                        api.post(prefix + '/mark-signed', {
                          signedAt: new Date(textOf(fd, 'signedAt') + ':00+09:00').toISOString(),
                          monthlyRent: Number(fd.get('monthlyRent')),
                        })
                      }
                    >
                      <p className="note">{t('markNote')}</p>
                      <label>
                        {t('signedOn')}
                        <input
                          type="datetime-local"
                          name="signedAt"
                          defaultValue={tokyoTime(new Date().toISOString()).replace(' ', 'T')}
                          required
                        />
                      </label>
                      <label>
                        {t('dealRent')}
                        <input
                          type="number"
                          name="monthlyRent"
                          min={1000}
                          required
                          defaultValue={q.propertySnapshot.rent}
                        />
                      </label>
                    </ConfirmAction>
                  )}
                  {q.claimStatus ? (
                    <span>
                      {t('claims')} <Status value={q.claimStatus} />
                    </span>
                  ) : (
                    <Reason title={t('claim')} path={prefix + '/claims'} />
                  )}
                </div>
              )}
              {side === 'admin' && q.status === 'signed' && (
                <Reason title={t('revokeSigned')} path={'/admin/inquiries/' + q.id + '/revoke-signed'} />
              )}
            </>
          )
        }}
      </RecordsList>
    </div>
  )
}
export function Viewings({ partner = false }: { partner?: boolean }) {
  return (
    <RecordsList<Viewing> path={partner ? '/partner/viewings' : '/me/viewings'}>
      {(v) => <ViewingRow v={v} partner={partner} />}
    </RecordsList>
  )
}
export function ViewingRow({ v, partner }: { v: Viewing; partner: boolean }) {
  const { t, api, lang } = useShell()
  const prefix = '/partner/viewings/' + v.id
  const confirm = partner && v.status === 'requested',
    accept = !partner && v.status === 'rescheduling'
  return (
    <>
      <div className="head">
        <h3>{v.property.title}</h3>
        <Status value={v.status} />
      </div>
      <p>
        {t(v.mode)} · {partner ? v.student.nickname : v.agent.company} · {t(v.contactMethod)}{' '}
        {v.contactValue}
      </p>
      {(v.confirmedSlot ? [v.confirmedSlot] : v.candidateSlots).map((slot, i) => (
        <div className="head" key={i}>
          <b>
            {slotText(slot)}
            {!partner && localTime(slot.startAt, lang) && <small>{localTime(slot.startAt, lang)}</small>}
          </b>
          {confirm ? (
            <ConfirmAction
              title={t('confirm')}
              work={(fd) =>
                api.post(prefix + '/confirm', {
                  slotIndex: i,
                  meetingPlace: textOf(fd, 'meetingPlace') || undefined,
                })
              }
            >
              <p>{slotText(slot)}</p>
              <label>
                {t('meeting')}
                <input name="meetingPlace" />
              </label>
            </ConfirmAction>
          ) : accept ? (
            <Action
              title={t('accept')}
              work={() => api.post('/me/viewings/' + v.id + '/accept', { slotIndex: i })}
            />
          ) : null}
        </div>
      ))}
      {v.meetingPlace && (
        <p>
          {t('meeting')} · {v.meetingPlace}
        </p>
      )}
      {v.note && <p>{v.note}</p>}
      {!partner && v.mode === 'online' && v.status === 'confirmed' && v.meetingPlace && (
        <p className="muted">
          {pick(lang)(
            '把上面的链接发给家人，可以一起看。',
            '上のリンクを家族に送れば一緒に見られます。',
            'Send the link above to family and they can join.',
          )}
        </p>
      )}
      {v.recordingUrl && (
        <a className="soft fit" href={v.recordingUrl} target="_blank" rel="noreferrer">
          {pick(lang)('看录像', '録画を見る', 'Watch the recording')}
        </a>
      )}
      <div className="actions">
        {partner && ['confirmed', 'completed'].includes(v.status) && (
          <ConfirmAction
            title={pick(lang)('留下录像', '録画を共有', 'Add recording')}
            work={(fd) => api.post(prefix + '/recording', { url: textOf(fd, 'url') })}
          >
            <label>
              {pick(lang)('录像链接（https 开头）', '録画のリンク（https）', 'Recording link (https)')}
              <input name="url" type="url" required pattern="https://.*" maxLength={500} />
            </label>
          </ConfirmAction>
        )}
        {!partner && ['confirmed', 'rescheduling'].includes(v.status) && (
          <ConfirmAction
            title={pick(lang)('申请改期', '日程を変更', 'Reschedule')}
            work={(fd) => api.post('/me/viewings/' + v.id + '/reschedule', { slots: readSlots(fd) })}
          >
            <SlotFields />
          </ConfirmAction>
        )}
        {partner && ['requested', 'confirmed'].includes(v.status) && (
          <ConfirmAction
            title={t('propose')}
            work={(fd) => api.post(prefix + '/propose', { slots: readSlots(fd) })}
          >
            <SlotFields />
          </ConfirmAction>
        )}
        {partner && v.status === 'confirmed' && (
          <>
            <Action title={t('complete')} work={() => api.post(prefix + '/complete')} />
            <ConfirmAction title={t('noShow')} work={() => api.post(prefix + '/no-show')} />
          </>
        )}
        {['requested', 'rescheduling', 'confirmed'].includes(v.status) && (
          <Reason title={t('cancel')} path={'/viewings/' + v.id + '/cancel'} />
        )}
        {!partner && v.status === 'confirmed' && (
          <a className="link" href={'/rent/' + v.propertyId + '/apply'}>
            {t('apply')}
          </a>
        )}
      </div>
      {v.cancelReason && <small>{v.cancelReason}</small>}
    </>
  )
}
export function Applications({ partner = false, focus }: { partner?: boolean; focus?: string }) {
  const { t, api, lang } = useShell()
  return (
    <RecordsList<Application> focus={focus} path={partner ? '/partner/applications' : '/me/applications'}>
      {(v) => (
        <>
          <div className="head">
            <h3>{v.property.title}</h3>
            <span className="badge">{applicationStage(v.status, lang)}</span>
          </div>
          <p>
            {partner ? v.student.nickname : v.agent.company} · {t('moveIn')}{' '}
            {v.desiredMoveInDate.slice(0, 10)} · {t('occupants')} {v.occupants}
          </p>
          {v.message && <p>{v.message}</p>}
          {v.decisionNote && <p className="note">{v.decisionNote}</p>}
          {v.supplement && (
            <p>
              {pick(lang)('补充资料', '追加情報', 'More details')} · {v.supplement}
            </p>
          )}
          {v.feeSnapshot && (
            <details>
              <summary>{pick(lang)('提交时的费用', '申込時の費用', 'Costs when submitted')}</summary>
              <Costs fees={v.feeSnapshot.costs} />
            </details>
          )}
          <div className="actions">
            {!partner ? (
              <a className="btn compact" href={'/me/leases/' + v.id}>
                {t('detailsLink')}
              </a>
            ) : v.contract ? (
              <a className="btn compact" href={'/partner/contracts/' + v.contract.id}>
                {t('contract')}
              </a>
            ) : ['pending', 'reviewing', 'needs_info'].includes(v.status) ? (
              <>
                {v.status === 'pending' && (
                  <ConfirmAction
                    title={pick(lang)('受理申请', '審査を開始', 'Start review')}
                    work={() => api.post('/partner/applications/' + v.id + '/review')}
                  />
                )}
                {v.status === 'reviewing' && (
                  <>
                    <Reason
                      title={pick(lang)('要求补件', '追加情報を依頼', 'Request details')}
                      path={'/partner/applications/' + v.id + '/request-info'}
                    />
                    <ConfirmAction
                      title={pick(lang)('进入待签约', '契約へ進む', 'Select for contract')}
                      work={async () => {
                        const r = await api.post<{ contract: { id: string } }>(
                          '/partner/applications/' + v.id + '/approve',
                        )
                        go('/partner/contracts/' + r.contract.id)
                      }}
                    >
                      <p className="note">
                        {pick(lang)(
                          '只有此申请进入待签约，其他申请会自动结束并收到通知。',
                          'この申込だけ契約へ進み、他の申込者には見送りが通知されます。',
                          'This closes all other open applications and notifies those applicants.',
                        )}
                      </p>
                    </ConfirmAction>
                  </>
                )}
                <Reason title={t('reject')} path={'/partner/applications/' + v.id + '/reject'} />
              </>
            ) : null}
          </div>
        </>
      )}
    </RecordsList>
  )
}
