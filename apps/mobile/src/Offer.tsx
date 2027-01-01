import { useState } from 'react'
import {
  editableFees,
  feeDiff,
  isCalendarDate,
  jstDate,
  pick,
  yen,
  type AgentQuote,
  type Breakdown,
} from '@iesora/shared'
import { Button, Chip, Field, Pair, Sheet, ui, useApp, useWork } from './base'
import { Text, View } from './native'
import { DateEntry } from './Common'
import { Costs } from './Detail'

export function QuoteForm({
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
  const { lang, api, t } = useApp(),
    { busy, run } = useWork(),
    l = pick(lang)
  const [items, edit] = useState(() => editableFees(original))
  const [date, setDate] = useState(''),
    [abroad, abroadIs] = useState('unknown'),
    [note, write] = useState('')
  const total = items.reduce((sum, x) => sum + (x.amount ?? 0), 0)
  const ready =
    items.every((x) => x.amount !== null && x.amount <= 100000000) &&
    (items[0]?.amount ?? 0) >= 1000 &&
    isCalendarDate(date) &&
    date >= jstDate()
  return (
    <Sheet
      title={l('发送报价', '見積もりを送る', 'Send quote')}
      close={close}
      foot={
        <Button
          mode="accent"
          disabled={busy || !ready}
          wide
          label={l('发送报价', '見積もりを送る', 'Send quote') + ' · ' + yen(total)}
          action={() =>
            run(async () => {
              await api.post('/partner/threads/' + id + '/quote', {
                items,
                startDate: date,
                overseas: abroad,
                note: note.trim() || undefined,
              })
              done()
              close()
            })
          }
        />
      }
    >
      <Text style={ui.note}>
        {l(
          '日元，免收的项目填 0。仅本次咨询可见。',
          '円単位、無料は 0。この相談内にのみ送信します。',
          'Enter yen or 0 for waived charges. Only this conversation will see the quote.',
        )}
      </Text>
      {items.map((x, i) => (
        <Field
          key={i}
          label={x.label || t(x.code)}
          value={String(x.amount ?? '')}
          keyboardType="number-pad"
          onChangeText={(v) => {
            if (/^\d{0,9}$/.test(v))
              edit((prev) =>
                prev.map((item, n) => (n === i ? { ...item, amount: v ? Number(v) : null } : item)),
              )
          }}
        />
      ))}
      <DateEntry label={l('起租日', '契約開始日', 'Lease start')} value={date} onChange={setDate} />
      <Text style={ui.label}>{l('海外审查', '海外審査', 'Apply from abroad')}</Text>
      <View style={ui.row}>
        {(['yes', 'no', 'unknown'] as const).map((k, i) => (
          <Chip
            key={k}
            selected={abroad === k}
            label={l(
              ['可以', '不可以', '待确认'][i]!,
              ['可能', '不可', '要確認'][i]!,
              ['Yes', 'No', 'Check first'][i]!,
            )}
            action={() => abroadIs(k)}
          />
        ))}
      </View>
      <Field label={t('note')} value={note} onChangeText={write} multiline maxLength={500} />
    </Sheet>
  )
}
export function QuoteCard({
  quote: q,
  original,
  previous,
}: {
  quote: AgentQuote
  original?: Breakdown
  previous: boolean
}) {
  const { lang, t } = useApp(),
    l = pick(lang)
  const [visible, toggle] = useState(false)
  const diff = original ? feeDiff(original, q.costs) : []
  return (
    <View style={ui.tight}>
      <Text style={ui.label}>
        {l('中介报价', '見積もり', 'Agent quote')} · {q.startDate}
      </Text>
      <Text style={ui.price}>{yen(q.costs.total)}</Text>
      <Text style={ui.text}>
        {yen(q.rent + q.mgmtFee)} / {t('month')}
      </Text>
      <Text style={ui.muted}>
        {l('海外审查', '海外審査', 'From abroad')} ·{' '}
        {q.overseas === 'yes'
          ? l('可以', '可能', 'Yes')
          : q.overseas === 'no'
            ? l('不可以', '不可', 'No')
            : t('askAgent')}
      </Text>
      {!!q.note && <Text style={ui.text}>{q.note}</Text>}
      <Button
        label={l('核对明细', '内訳を確認', 'View breakdown')}
        mode="soft"
        action={() => toggle(true)}
      />
      {visible && (
        <Sheet title={t('fees')} close={() => toggle(false)}>
          {!!original && (
            <View style={ui.tight}>
              <Text style={ui.h3}>
                {previous
                  ? l('与上次报价对比', '前回の見積もりと比較', 'Compared with previous quote')
                  : l('与房源标价对比', '掲載価格と比較', 'Compared with listing')}
              </Text>
              {diff.length ? (
                diff.map(({ item, before, after }, i) => (
                  <Pair
                    key={i}
                    label={item.label || t(item.code)}
                    value={
                      (before === null ? '—' : yen(before)) + ' → ' + (after === null ? '—' : yen(after))
                    }
                  />
                ))
              ) : (
                <Text style={ui.muted}>{l('金额无变化', '金額の変更なし', 'No changes')}</Text>
              )}
            </View>
          )}
          <Costs value={q.costs} />
        </Sheet>
      )}
    </View>
  )
}
