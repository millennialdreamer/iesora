import { useState } from 'react'
import { enums, type CostInput } from '@iesora/shared'
import { useShell } from './state'
import { textOf } from './Controls'
const base = enums.CostCode.filter((k) => k !== 'other')
export function FeeFields({ items = [] }: { items?: CostInput[] }) {
  const { t } = useShell()
  const [extras, more] = useState(() => items.filter((i) => i.code === 'other').length)
  const list: CostInput[] = [
    ...base.map((code) => items.find((i) => i.code === code) ?? { code }),
    ...Array.from(
      { length: extras },
      (_, i) => items.filter((x) => x.code === 'other')[i] ?? { code: 'other' as const },
    ),
  ]
  return (
    <fieldset className="flow">
      <legend>{t('fees')}</legend>
      <p className="small muted">
        {t('askAgent')} · {t('optional')} · ¥ / {t('month')}
      </p>
      {list.map((item, i) => (
        <div className="fee-line" key={i}>
          <input type="hidden" name="costCode" value={item.code} />
          {item.code === 'other' ? (
            <input name={'label' + i} placeholder={t('other')} defaultValue={item.label ?? ''} required />
          ) : (
            <b>{t(item.code)}</b>
          )}
          <input
            type="number"
            min={0}
            step="any"
            name={'money' + i}
            placeholder={
              item.code === 'firstRent' ? t('rent') : item.code === 'mgmtFee' ? t('mgmtFee') : t('askAgent')
            }
            aria-label={t(item.code)}
            defaultValue={item.months ?? item.amount ?? ''}
          />
          <select
            name={'unit' + i}
            aria-label={t(item.code) + ' ¥'}
            defaultValue={item.months != null ? 'months' : 'amount'}
          >
            <option value="amount">¥</option>
            <option value="months">{t('month')}</option>
          </select>
          <label className="check">
            <input name={'refund' + i} type="checkbox" defaultChecked={!!item.refundable} />
            {t('refundable')}
          </label>
          <label className="check">
            <input
              name={'uncertain' + i}
              type="checkbox"
              defaultChecked={item.confirmed === false && item.amount != null}
            />
            {t('askAgent')}
          </label>
        </div>
      ))}
      <button type="button" className="link fit" onClick={() => more((n) => n + 1)}>
        ＋ {t('other')}
      </button>
    </fieldset>
  )
}
export function readCosts(fd: FormData): CostInput[] {
  return fd.getAll('costCode').flatMap((v, i) => {
    const code = String(v) as CostInput['code'],
      value = textOf(fd, 'money' + i)
    if (!value && (code === 'firstRent' || code === 'mgmtFee')) return []
    return [
      {
        code,
        label: textOf(fd, 'label' + i) || undefined,
        refundable: fd.has('refund' + i),
        confirmed: !!value && !fd.has('uncertain' + i),
        [textOf(fd, 'unit' + i)]: value ? Number(value) : null,
      },
    ]
  })
}
