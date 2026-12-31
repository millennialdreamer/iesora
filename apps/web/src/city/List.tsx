import { Check, TrainFront, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { pick, type Lang } from '@iesora/shared'
import { siteAsset } from '../sitePaths'
import { verdicts } from './detail'
import { photosOf } from './photos'
import { bargain, type Order, type Result, type Want } from './want'
import { facetName, orderName, say, shortYen, stopName } from './words'
import { layouts, world, type CityHome } from './world'

/** 2 fits, 1 nearly fits, 0 does not. */
export type Fit = 0 | 1 | 2
export const fitName = {
  2: ['符合', '条件どおり', 'Fit'],
  1: ['相对符合', 'ほぼ合う', 'Nearly fit'],
  0: ['不符合', '合わない', 'Do not fit'],
} as const satisfies Record<Fit, readonly [string, string, string]>
export const dotOf = (fit: Fit) => 'cy-dot' + ['  cy-gone', ' cy-ring', ''][fit]!

/** Every condition that was asked for. The ones this home does not meet are framed in red. */
export function Marks({
  h,
  r,
  want,
  lang,
  only,
}: {
  h: CityHome
  r: Result
  want: Want
  lang: Lang
  only?: boolean
}) {
  const all = verdicts(want, r, h, lang)
  const list = only ? all.filter((v) => !v.ok) : [...all].sort((a, b) => +a.ok - +b.ok)
  if (!list.length) return null
  return (
    <ul className="cy-marks">
      {list.map((v) => (
        <li key={v.facet} data-bad={v.ok ? undefined : ''}>
          {v.ok ? <Check size={12} /> : <X size={12} />}
          <span>{say(facetName[v.facet], lang)}</span>
          <b>{v.text}</b>
        </li>
      ))}
    </ul>
  )
}
/** All homes of one colour, best first. */
export function HomeList({
  fit,
  turn,
  counts,
  list,
  r,
  want,
  lang,
  order,
  sort,
  picked,
  choose,
  enter,
  hot,
  close,
}: {
  fit: Fit
  turn: (f: Fit) => void
  counts: Record<Fit, number>
  list: number[]
  r: Result
  want: Want
  lang: Lang
  order: Order
  sort: (o: Order) => void
  picked?: number
  choose: (id: number) => void
  enter: (id: number) => void
  hot: (id: number | undefined) => void
  close: () => void
}) {
  const l = pick(lang),
    { homes } = world(),
    box = useRef<HTMLDivElement>(null)
  const [n, more] = useState(30)
  useEffect(() => {
    more(30)
    box.current?.scrollTo?.({ top: 0 })
  }, [list])
  return (
    <section className="cy-list" aria-label={l('房源列表', '物件一覧', 'List of homes')}>
      <header>
        <div role="tablist">
          {([2, 1, 0] as Fit[]).map((f) => (
            <button type="button" role="tab" key={f} aria-selected={f === fit} onClick={() => turn(f)}>
              <i className={dotOf(f)} />
              {say(fitName[f], lang)}
              <b>{counts[f].toLocaleString('en-US')}</b>
            </button>
          ))}
        </div>
        <button type="button" className="cy-x" aria-label={l('收起', '閉じる', 'Close')} onClick={close}>
          <X size={17} />
        </button>
      </header>
      <div className="cy-by" role="group" aria-label={l('排序', '並び替え', 'Sort')}>
        {(Object.keys(orderName) as Order[])
          .filter((o) => o !== 'fast' || want.dests.length)
          .map((o) => (
            <button type="button" key={o} aria-pressed={o === order} onClick={() => sort(o)}>
              {say(orderName[o], lang)}
            </button>
          ))}
      </div>
      <div
        className="cy-rows"
        ref={box}
        onScroll={(e) => {
          const b = e.currentTarget
          if (b.scrollTop + b.clientHeight > b.scrollHeight - 900 && n < list.length) more(n + 30)
        }}
      >
        {list.slice(0, n).map((id) => {
          const h = homes[id]!,
            s = h.stops[r.via[id]!]!,
            cheap = bargain(h)
          return (
            <button
              type="button"
              className="cy-item"
              key={id}
              data-fit={fit}
              aria-pressed={picked === id}
              onClick={(e) => e.detail < 2 && choose(id)}
              onDoubleClick={() => enter(id)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && hot(id)}
              onPointerLeave={() => hot(undefined)}
            >
              <img src={siteAsset(photosOf(id)[0]!.small)} alt="" loading="lazy" />
              <div>
                <p>
                  <b>{shortYen(h.monthly, lang)}</b>
                  <span>
                    {layouts[h.layout]} · {h.sqm}㎡
                  </span>
                  {cheap >= 5 && <em>{l('比同区便宜 ', '区の相場より−', 'Below area by ') + cheap}%</em>}
                </p>
                <p>
                  {stopName(s.stop, lang)}{' '}
                  {l('走 ' + s.walk + ' 分', '徒歩' + s.walk + '分', s.walk + ' min walk')}
                  {want.dests.length > 0 && isFinite(r.trips[0]![id]!) && (
                    <strong>
                      <TrainFront size={13} />
                      {r.trips.map((t) => Math.round(t[id]!)).join(' / ')} {l('分钟', '分', 'min')}
                    </strong>
                  )}
                </p>
                <Marks h={h} r={r} want={want} lang={lang} />
              </div>
            </button>
          )
        })}
        {!list.length && (
          <p className="cy-none">{l('这一类没有房源。', '該当する部屋はありません。', 'None here.')}</p>
        )}
      </div>
    </section>
  )
}
