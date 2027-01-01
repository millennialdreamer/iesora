import { useState } from 'react'
import { Text, View } from './native'
import {
  applicationStage,
  pendingApplication,
  pick,
  yen,
  featureText,
  type Application,
  type ContractDetail,
  type CostInput,
} from '@iesora/shared'
import { useApp, useLoad, Field, Button, Wait, ui } from './base'
import { Attachment, Command, List, Select, SelectFile, Submit } from './Common'
import { Costs } from './Detail'
export function Lease({ partner = false }: { partner?: boolean }) {
  const { t, lang, navigate, route, api } = useApp()
  const path = partner ? '/partner/applications' : '/me/applications'
  const detail = useLoad('app/' + route.id, (a) =>
    route.id ? a.get<Application>(path + '/' + route.id) : Promise.resolve(null),
  )
  const show = (v: Application) => (
    <>
      <Text style={ui.h3}>
        {v.property.title} · {applicationStage(v.status, lang)}
      </Text>
      <Text style={ui.text}>
        {partner ? v.student.nickname : v.agent.company} · {v.desiredMoveInDate.slice(0, 10)} ·{' '}
        {t('occupants')} {v.occupants}
      </Text>
      {!!v.message && <Text style={ui.muted}>{v.message}</Text>}
      {!!v.decisionNote && <Text style={ui.note}>{v.decisionNote}</Text>}
      {!!v.supplement && (
        <Text style={ui.text}>
          {pick(lang)('补充资料', '追加情報', 'More details')} · {v.supplement}
        </Text>
      )}
      {v.feeSnapshot && (
        <View style={ui.box}>
          <Text style={ui.label}>
            {pick(lang)('提交时的费用', '申込時の費用', 'Costs when submitted')} ·{' '}
            {yen(v.feeSnapshot.rent + v.feeSnapshot.mgmtFee)} / {t('month')}
          </Text>
          <Costs value={v.feeSnapshot.costs} />
        </View>
      )}
      {partner && v.status === 'pending' && (
        <Command
          label={pick(lang)('受理申请', '審査を開始', 'Start review')}
          path={path + '/' + v.id + '/review'}
        />
      )}
      {!partner && v.status === 'needs_info' && (
        <Command
          label={pick(lang)('补充资料', '情報を補足', 'Provide details')}
          input="reason"
          path={path + '/' + v.id + '/supplement'}
        >
          <Text style={ui.note}>{v.decisionNote}</Text>
        </Command>
      )}
      {partner && v.status === 'reviewing' && (
        <View style={ui.row}>
          <Command
            label={pick(lang)('要求补件', '追加情報を依頼', 'Request details')}
            input="reason"
            path={path + '/' + v.id + '/request-info'}
          />
          <Command
            label={pick(lang)('进入待签约', '契約へ進む', 'Select for contract')}
            work={async () => {
              const r = await api.post<{ contract: { id: string } }>(path + '/' + v.id + '/approve')
              navigate({ tab: 'manage', sub: 'contract', id: r.contract.id })
            }}
          >
            <Text style={ui.note}>
              {pick(lang)(
                '仅此申请进入待签约。同房源的其他在审申请将自动结束，并收到结果。',
                'この申込だけ契約へ進み、他の申込者には見送りが通知されます。',
                'Only this applicant proceeds. Other open applications will close and their applicants will be notified.',
              )}
            </Text>
          </Command>
        </View>
      )}
      {partner && ['pending', 'reviewing', 'needs_info'].includes(v.status) && (
        <Command label={t('reject')} path={path + '/' + v.id + '/reject'} input="reason" />
      )}
      {!partner && pendingApplication(v.status) && (
        <Command label={t('withdraw')} path={path + '/' + v.id + '/withdraw'} />
      )}
      {v.contract && !route.id && (
        <Button
          label={t('contract')}
          action={() =>
            navigate(
              partner
                ? { tab: 'manage', sub: 'contract', id: v.contract!.id }
                : { tab: 'me', sub: 'leases', id: v.id },
            )
          }
        />
      )}
    </>
  )
  if (!route.id) return <List<Application> path={path}>{show}</List>
  if (!detail.data) return <Wait {...detail} />
  return (
    <>
      {show(detail.data)}
      {detail.data.contract && <MobileContract id={detail.data.contract.id} />}
    </>
  )
}
function Amend({ detail }: { detail: ContractDetail }) {
  const { t, lang, api } = useApp()
  const { contract: c, costs } = detail
  const [note, set] = useState(c.note ?? '')
  const [terms, edit] = useState(c.terms)
  const [items, update] = useState<CostInput[]>(
    costs.items.map(({ code, amount, months, label, confirmed, refundable }) => ({
      code,
      amount,
      months,
      label,
      confirmed,
      refundable,
    })),
  )
  return (
    <Command
      label={t('change')}
      work={() =>
        api.send('/partner/contracts/' + c.id, 'PUT', {
          version: c.version,
          costItems: items,
          note,
          terms: terms.filter((x) => x.value !== ''),
        })
      }
    >
      <Text style={ui.note}>
        {t('version')} {c.version} → {c.version + 1}
      </Text>
      {items.map((v, i) => (
        <Field
          label={v.label || t(v.code)}
          key={i}
          keyboardType="numeric"
          value={String(v.amount ?? '')}
          onChangeText={(x) =>
            update((all) =>
              all.map((a, n) =>
                n === i ? { ...a, months: null, amount: x ? Number(x) : null, confirmed: !!x } : a,
              ),
            )
          }
        />
      ))}
      {[
        'renewalFee',
        'moveOutCleaning',
        'noticeMonths',
        'pets',
        'instruments',
        'deductionRule',
        'other',
      ].map((code) => {
        const term = terms.find((k) => k.code === code)
        return (
          <Field
            label={featureText(code, lang)}
            key={code}
            value={String(term?.value ?? '')}
            onChangeText={(value) =>
              edit((current) => [...current.filter((k) => k.code !== code), { ...term, code, value }])
            }
          />
        )
      })}
      <Field label={t('note')} multiline value={note} onChangeText={set} />
    </Command>
  )
}
export function MobileContract({ id, partner = false }: { id: string; partner?: boolean }) {
  const { t, lang, api, user, refresh } = useApp()
  const path = '/contracts/' + id
  const r = useLoad(path, (a) => a.get<ContractDetail>(path))
  const [phase, pick] = useState('move_in'),
    [key, file] = useState(''),
    [caption, write] = useState(''),
    [stars, rate] = useState('5')
  if (!r.data) return <Wait {...r} />
  const { contract: c, costs, files, photos, reviews } = r.data
  const editable = ['draft', 'agent_confirmed'].includes(c.status)
  return (
    <>
      <View style={ui.box}>
        <Text style={ui.h2}>
          {t('contract')} · v{c.version}
        </Text>
        <Text style={ui.note}>{featureText(c.status, lang)}</Text>
        <Costs value={costs} />
        {c.terms.map((v, i) => (
          <Text key={i} style={ui.text}>
            {featureText(v.code, lang)} · {String(v.value)} {v.note}
          </Text>
        ))}
        {!!c.note && <Text style={ui.note}>{c.note}</Text>}
        {files.map((f) => (
          <Attachment fileKey={f.fileKey} key={f.id} />
        ))}
        {c.status !== 'cancelled' && (
          <SelectFile
            label={t('attachment')}
            purpose="contract"
            onReady={async (fileKey) => {
              await api.post(path + '/files', { fileKey })
              refresh()
            }}
          />
        )}
        {partner && editable && <Amend key={c.version} detail={r.data} />}
        {!!files.length && (partner ? c.status === 'draft' : c.status === 'agent_confirmed') && (
          <Command
            label={t(partner ? 'confirm' : 'signContract')}
            path={(partner ? '/partner' : '/me') + path + '/confirm'}
            body={{ version: c.version }}
          >
            <Text style={ui.note}>
              {t('version')} {c.version} · {t('safety')}
            </Text>
          </Command>
        )}
        {editable && <Command label={t('cancelContract')} path={path + '/cancel'} input="reason" />}
        {c.status === 'signed' && (
          <Command label={t('endContract')} path={path + '/terminate'} input="reason" />
        )}
      </View>
      {['signed', 'terminated'].includes(c.status) && (
        <>
          <View style={ui.box}>
            {photos.map((p) => (
              <View key={p.id}>
                <Attachment fileKey={p.fileKey} image />
                <Text>
                  {featureText(p.phase, lang)} · {p.caption}
                </Text>
              </View>
            ))}
            {!partner && (
              <>
                <Select options={['move_in', 'move_out']} selected={phase} change={pick} />
                <SelectFile
                  label={t('photos') + (key ? ' ✓' : '')}
                  purpose="evidence"
                  images
                  onReady={file}
                />
                <Field label={t('note')} value={caption} onChangeText={write} />
                <Text style={ui.muted}>{t('appendOnly')}</Text>
                <Submit
                  label={t('submit')}
                  disabled={!key}
                  work={async () => {
                    await api.post('/me' + path + '/photos', { phase, items: [{ fileKey: key, caption }] })
                    file('')
                    write('')
                  }}
                />
              </>
            )}
          </View>
          <View style={ui.box}>
            <Text style={ui.muted}>{t('reviewHint')}</Text>
            {reviews.map((r) => (
              <Text style={ui.text} key={r.id}>
                {'★'.repeat(r.stars)} · {r.body}
              </Text>
            ))}
            {!reviews.some((r) => r.reviewerId === user?.id) && (
              <Command
                label={t('postReview')}
                input="note"
                work={(body) => api.post(path + '/reviews', { stars: Number(stars), body })}
              >
                <Select
                  options={['1', '2', '3', '4', '5']}
                  label={t('rating')}
                  selected={stars}
                  change={rate}
                />
              </Command>
            )}
          </View>
        </>
      )}
    </>
  )
}
