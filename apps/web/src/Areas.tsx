import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  areaPatch,
  areaText,
  areaWishes,
  localized,
  pick,
  pickAreas,
  rentSource,
  ROOM_JO,
  wishText,
  type AreaWish,
  type Patch,
  type School,
} from '@iesora/shared'
import { Dialog, useShell } from './state'

/** For renters who do not know Tokyo yet: four answers, three areas, each with its reasons. */
export function AreaGuide({
  schools,
  schoolId,
  count,
  apply,
  close,
}: {
  schools: School[]
  schoolId?: string
  count?: (patch: Patch) => { all: number }
  apply: (patch: Patch) => void
  close: () => void
}) {
  const { lang } = useShell()
  const l = pick(lang)
  const [id, setSchool] = useState(schoolId ?? '')
  const [rentMax, setRent] = useState(80000)
  const [tripMax, setTrip] = useState(40)
  const [wish, want] = useState<AreaWish>('cheap')
  const school = schools.find((s) => s.id === id)
  const [step, go] = useState(0)
  const answer = step > 3 && school && { school, rentMax, tripMax, wish }
  const areas = answer ? pickAreas(answer) : []
  const row = <T extends string | number>(
    name: string,
    all: readonly T[],
    now: T,
    set: (v: T) => void,
    text: (v: T) => string,
  ) => (
    <fieldset className="lk-ask" key={name}>
      <legend>{name}</legend>
      <div>
        {all.map((v) => (
          <button
            type="button"
            key={v}
            aria-pressed={now === v}
            onClick={() => {
              set(v)
              go(step + 1)
            }}
          >
            {text(v)}
          </button>
        ))}
      </div>
    </fieldset>
  )
  const [more, showMore] = useState(false)
  const questions = [
    () => {
      const near = schools.slice(0, 7)
      const all = more || (school && !near.includes(school)) ? schools : near
      return (
        <>
          {row(
            l('你在哪所学校？', '学校はどこですか？', 'Which school?'),
            all.map((s) => s.id),
            id,
            setSchool,
            (x) =>
              localized(
                schools.find((s) => s.id === x)!,
                lang,
              ),
          )}
          {all.length < schools.length && (
            <button type="button" className="link" onClick={() => showMore(true)}>
              {l(
                '全部 ' + schools.length + ' 所学校',
                '全' + schools.length + '校',
                'All ' + schools.length + ' schools',
              )}
            </button>
          )}
        </>
      )
    },
    () =>
      row(
        l('每月最多付多少？', '家賃はいくらまで？', 'How much a month?'),
        [50000, 60000, 70000, 80000, 100000],
        rentMax,
        setRent,
        (n) => l(n / 10000 + ' 万', n / 10000 + '万円', '¥' + n / 1000 + 'k'),
      ),
    () =>
      row(
        l('到学校最多多久？', '通学は何分まで？', 'How long to campus?'),
        [20, 30, 40, 60],
        tripMax,
        setTrip,
        (n) => l(n + ' 分', n + '分', n + ' min'),
      ),
    () =>
      row(l('最看重什么？', '重視することは？', 'What matters most?'), areaWishes, wish, want, (w) =>
        wishText(w, lang),
      ),
  ]
  return (
    <Dialog wide title={l('帮我选住哪一带', '住むエリアを選ぶ', 'Help me choose an area')} close={close}>
      <div className="lk-progress">
        <button
          type="button"
          disabled={!step}
          aria-label={l('上一题', '前の質問', 'Previous question')}
          onClick={() => go(step - 1)}
        >
          ‹
        </button>
        <i>
          <i style={{ width: (Math.min(step, 4) / 4) * 100 + '%' }} />
        </i>
      </div>
      {questions[step]?.()}
      {answer && (
        <div className="area-list" aria-live="polite">
          {areas.map((a, i) => {
            const text = areaText(a, answer, lang)
            const homes = count?.(areaPatch(a, answer)).all
            return (
              <button
                type="button"
                className="area-card"
                key={a.name}
                onClick={() => {
                  apply(areaPatch(a, answer))
                  close()
                }}
              >
                <i>{i + 1}</i>
                <span>
                  <b>
                    {text.title} <small>{text.ward}</small>
                  </b>
                  <strong>{text.rent}</strong>
                  <ul>
                    {text.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  <em>
                    {homes === undefined
                      ? l('看这一带的房', 'この周辺の物件を見る', 'See homes here')
                      : !homes
                        ? l(
                            '附近暂时没有房，点进去可以让我们有房时告诉你',
                            '周辺に物件はまだありません。開いて新着通知を設定できます',
                            'Nothing nearby yet. Open it to get alerts',
                          )
                        : l('附近现有 ' + homes + ' 套', '周辺に' + homes + '件', homes + ' homes nearby')}
                  </em>
                </span>
                <ChevronRight size={18} />
              </button>
            )
          })}
          <p className="small muted">
            {l(
              '房租按 ' + ROOM_JO + ' 叠的小房间、所在市区平均估算。统计里有住了多年的人，新租通常更高。',
              '家賃は' +
                ROOM_JO +
                '畳の部屋を市区の平均で試算。長く住む人も含む統計のため、新規の募集は高めです。',
              'Rent assumes an ' +
                ROOM_JO +
                '-tatami room at the local average, which includes long-standing tenants. New leases usually cost more.',
            )}{' '}
            <a href={rentSource} target="_blank" rel="noreferrer">
              {l(
                '来源：日本总务省 2023 年住宅统计',
                '出典：総務省 令和5年住宅・土地統計調査',
                'Source: Statistics Bureau of Japan, 2023 housing survey',
              )}
            </a>
          </p>
        </div>
      )}
    </Dialog>
  )
}
