import { useMemo, useState } from 'react'
import { Copy, HandCoins, Star } from 'lucide-react'
import {
  askLabel,
  askLetter,
  firstMonth,
  firstMonthText,
  jstDate,
  negotiable,
  pick,
  rateText,
  savingStars,
  starsText,
  stayCost,
  stayDefaults,
  yen,
  yuanText,
  type Ask,
  type Breakdown,
  type Property,
} from '@iesora/shared'
import { Dialog, useData, useShell } from './state'

const spans = [12, 24, 48]
/** What living here really costs: a stay, the first partial month, yuan, and what can be asked for. */
export function MoneyPlan({ p, fees }: { p: Property; fees: Breakdown }) {
  const { lang } = useShell()
  const l = pick(lang)
  const [months, stay] = useState(12)
  const [date, enter] = useState(p.availableFrom?.slice(0, 10) ?? '')
  const [asking, ask] = useState(false)
  const rate = useData('rate', (a) => a.rate())
  const cny = (n: number) => rate.data && <small className="cny">{yuanText(n, rate.data, lang)}</small>
  const cost = stayCost(p, fees.items, months)
  const stars = savingStars(fees.items)
  const first = date ? firstMonth(p, date) : undefined
  const parts = [
    [l('房租和管理费', '家賃・管理費', 'Rent and management'), cost.rent],
    [l('入住时的一次性费用', '入居時の一時費用', 'One-time move-in charges'), cost.entry],
    [l('续约费', '更新料', 'Renewal fee'), cost.renewal],
    [l('保证公司续费', '保証会社の更新料', 'Guarantor renewal'), cost.guarantor],
    [l('火灾保险续保', '火災保険の更新', 'Insurance renewal'), cost.insurance],
  ] as const
  if (!fees.items.length) return null
  return (
    <div className="plan">
      <div className="plan-head">
        <h3>{l('住下来一共要多少', '住み続けた場合の総額', 'What a stay costs')}</h3>
        <div className="plan-span" role="group" aria-label={l('住多久', '居住期間', 'Length of stay')}>
          {spans.map((n) => (
            <button type="button" key={n} aria-pressed={months === n} onClick={() => stay(n)}>
              {l(n / 12 + ' 年', n / 12 + '年', n / 12 + (n === 12 ? ' year' : ' years'))}
            </button>
          ))}
        </div>
      </div>
      <p className="plan-total">
        <b>{yen(cost.average)}</b> / {l('月（平均）', '月（平均）', 'month on average')}
        {cny(cost.average)}
      </p>
      <div className="plan-bar" aria-hidden="true">
        {parts.map(([k, n], i) => n > 0 && <i key={k} data-n={i} style={{ flexGrow: n }} />)}
      </div>
      <dl>
        {parts.map(
          ([k, n], i) =>
            n > 0 && (
              <div className="kv" key={k}>
                <dt>
                  <i data-n={i} />
                  {k}
                </dt>
                <dd>{yen(n)}</dd>
              </div>
            ),
        )}
        <div className="kv total">
          <dt>{l('总共', '合計', 'Total')}</dt>
          <dd>
            {yen(cost.total)} {cny(cost.total)}
          </dd>
        </div>
      </dl>
      {cost.deposit > 0 && (
        <p className="small muted">
          {l(
            '押金 ' + yen(cost.deposit) + ' 另算，退租时退剩下的。',
            '敷金' + yen(cost.deposit) + 'は別途。退去時に精算されます。',
            'Deposit ' + yen(cost.deposit) + ' is separate and settled when you leave.',
          )}
        </p>
      )}
      {(cost.renewal > 0 || cost.guarantor > 0 || cost.insurance > 0) && (
        <p className="small muted">
          {l(
            '续约费按每 2 年 1 个月房租、保证公司每年 ' +
              yen(stayDefaults.guarantorYearly) +
              '、保险每 2 年 ' +
              yen(stayDefaults.insurance) +
              ' 估算，以合同为准。',
            '更新料は2年ごとに家賃1か月、保証会社は年' +
              yen(stayDefaults.guarantorYearly) +
              '、保険は2年' +
              yen(stayDefaults.insurance) +
              'で試算。契約書をご確認ください。',
            'Assumes one month’s rent every 2 years, ' +
              yen(stayDefaults.guarantorYearly) +
              ' a year for the guarantor and ' +
              yen(stayDefaults.insurance) +
              ' per 2 years of insurance. The lease decides.',
          )}
        </p>
      )}
      {!cost.complete && (
        <p className="small muted">
          {l(
            '有费用还没确认，实际会更多。',
            '未確認の費用があり、実際はさらに増えます。',
            'Some charges are unconfirmed, so the real total is higher.',
          )}
        </p>
      )}
      <div className="plan-first">
        <label>
          {l('打算哪天入住', '入居予定日', 'Move-in date')}
          <input type="date" value={date} min={jstDate()} onChange={(e) => enter(e.target.value)} />
        </label>
        {first && <p>{firstMonthText(first, lang)}</p>}
      </div>
      {stars.stars > 0 && (
        <p className="plan-stars">
          <span aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <Star key={n} size={16} fill={n <= stars.stars ? 'currentColor' : 'none'} />
            ))}
          </span>
          {l(
            '省钱 ' + stars.stars + ' 星：',
            '節約度' + stars.stars + '：',
            'Savings ' + stars.stars + '/3: ',
          )}
          {starsText(stars.stars, stars.reasons, lang)}
        </p>
      )}
      <button type="button" className="soft" onClick={() => ask(true)}>
        <HandCoins size={17} />
        {l('帮我写一段商量价钱的日文', '費用相談の文面を作る', 'Write a polite request in Japanese')}
      </button>
      {rate.data && <p className="small muted">{rateText(rate.data, lang)}</p>}
      {asking && <AskSheet p={p} fees={fees} close={() => ask(false)} />}
    </div>
  )
}
function AskSheet({ p, fees, close }: { p: Property; fees: Breakdown; close: () => void }) {
  const { lang, toast } = useShell()
  const l = pick(lang)
  const options = useMemo(() => negotiable(fees, p.rent), [fees, p.rent])
  const [keys, choose] = useState<Ask['key'][]>(() => options.slice(0, 2).map((a) => a.key))
  const letter = askLetter(p, keys)
  return (
    <Dialog title={l('商量价钱', '費用の相談', 'Ask for a better price')} close={close}>
      <div className="flow">
        <p className="muted">
          {l(
            '一次挑一两样最容易谈成。真想租时再发。',
            '1〜2点に絞ると通りやすくなります。',
            'Ask for one or two things, and only when you mean to rent.',
          )}
        </p>
        {options.map((a) => (
          <label className="check" key={a.key}>
            <input
              type="checkbox"
              checked={keys.includes(a.key)}
              onChange={(e) =>
                choose(e.target.checked ? [...keys, a.key] : keys.filter((k) => k !== a.key))
              }
            />
            {askLabel(a, lang)} {a.amount && <small>{yen(a.amount)}</small>}
          </label>
        ))}
        {keys.length > 0 && (
          <>
            <textarea readOnly rows={9} lang="ja" value={letter.ja} aria-label="日本語" />
            {lang === 'zh' && <p className="note">{letter.zh}</p>}
            <button
              type="button"
              className="btn"
              onClick={() =>
                void navigator.clipboard.writeText(letter.ja).then(
                  () => toast(l('复制好了，贴到聊天里就行', 'コピーしました', 'Copied')),
                  () => toast(l('请长按文字复制', '文章を長押ししてコピー', 'Press and hold to copy')),
                )
              }
            >
              <Copy size={16} />
              {l('复制日文', '日本語をコピー', 'Copy the Japanese')}
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}
