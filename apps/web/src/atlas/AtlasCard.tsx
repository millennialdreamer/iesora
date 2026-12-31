import { SiteLink } from '../sitePaths'
import {
  ChevronRight,
  CircleCheck,
  CircleAlert,
  CircleHelp,
  Star,
  CirclePlus,
  Clock3,
  EyeOff,
  Footprints,
  MapPin,
  TrainFront,
  CheckCircle2,
  Undo2,
} from 'lucide-react'
import {
  budgetGap,
  confirmedText,
  eligibility,
  eligibleText,
  knownInitial,
  legText,
  localized,
  pick,
  tripText,
  yen,
  type Lang,
  type Property,
  type Offer,
  replyText,
} from '@iesora/shared'
import { useShell, useData, Dialog, Loading } from '../state'
import { FavoriteButton } from '../Home'
import { Costs } from '../Detail'
import { saveDevice, useDeviceStore, type HideReason } from '../device'
import { Gallery, useCover } from './Gallery'
import { atlasCopy } from './copy'
import { SunRoom, SunTag } from '../looks/Sun'
import { Belt } from '../looks/Belt'
import { useLook } from '../looks/look'
export function PreviewArt({ p }: { p: Property }) {
  const cover = useCover(p)
  return (
    <div className="at-art">
      <img
        alt={p.title}
        loading="lazy"
        onError={cover.onError}
        style={cover.plan ? { objectFit: 'contain' } : undefined}
        src={cover.src}
      />
      {cover.sample && <span>{cover.label}</span>}
    </div>
  )
}
type CardProps = {
  p: Property
  active: boolean
  preview: boolean
  ceiling?: number
  stationId?: string
  compare: boolean
  choose: () => void
  hover: (id?: string) => void
  add: () => void
  showFees: () => void
  list: boolean
}
const reasons: HideReason[] = ['price', 'far', 'old', 'small', 'other']
export const reasonText = (r: HideReason, lang: Lang) => {
  const l = pick(lang)
  return {
    price: l('太贵', '高い', 'Too expensive'),
    far: l('太远', '遠い', 'Too far'),
    old: l('太旧', '古い', 'Too old'),
    small: l('太小', '狭い', 'Too small'),
    other: l('就是不喜欢', 'その他', 'Not for me'),
  }[r]
}
/** One tap hides the home. The reason is optional and can be added while the undo bar is showing. */
export function HideButton({ p }: { p: Property }) {
  const { lang } = useShell()
  const text = pick(lang)('不要这套', '表示しない', 'Hide this home')
  return (
    <button
      type="button"
      className="at-add at-hide"
      title={text}
      aria-label={text + ' · ' + p.title}
      onClick={() => saveDevice((d) => ({ hidden: { ...d.hidden, [p.id]: 'other' } }))}
    >
      <EyeOff />
    </button>
  )
}
export function HiddenBar({ p, close }: { p: Property; close: () => void }) {
  const { lang } = useShell()
  const l = pick(lang)
  const { hidden } = useDeviceStore()
  return (
    <div className="at-hidden" role="status">
      <p>
        {l('已隐藏', '非表示にしました', 'Hidden')} <b>{p.title}</b>
      </p>
      <div>
        {reasons.map((r) => (
          <button
            type="button"
            key={r}
            aria-pressed={hidden[p.id] === r && r !== 'other'}
            onClick={() => {
              saveDevice((d) => ({ hidden: { ...d.hidden, [p.id]: r } }))
              close()
            }}
          >
            {reasonText(r, lang)}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="at-undo"
        onClick={() => {
          saveDevice((d) => {
            const next = { ...d.hidden }
            delete next[p.id]
            return { hidden: next }
          })
          close()
        }}
      >
        <Undo2 size={15} /> {l('撤回', '元に戻す', 'Undo')}
      </button>
    </div>
  )
}
export function StatusPills({ p }: { p: Property & { offers?: Offer[] } }) {
  const { lang } = useShell()
  const { profile } = useDeviceStore()
  const seen = confirmedText(p, lang)
  const can = profile && eligibility(profile, p)
  return (
    <div className="at-pills">
      {can && (
        <span className={can.ok ? 'good' : 'ask'} title={eligibleText(can, lang)}>
          {can.ok ? <CircleCheck /> : <CircleHelp />}
          {eligibleText(can, lang)}
        </span>
      )}
      <span className={seen.old ? 'old' : ''}>
        <Clock3 />
        {seen.text}
      </span>
      {(p.savings ?? 0) > 1 && (
        <span className="good">
          <Star />
          {pick(lang)('省钱 ' + p.savings + ' 星', '節約度' + p.savings, 'Savings ' + p.savings + '/3')}
        </span>
      )}
      {replyText(p.agent, lang) && <span>{replyText(p.agent, lang)}</span>}
      {p.offers && (
        <details className="at-offers">
          <summary>
            {pick(lang)(
              p.offers.length + ' 家中介都有',
              p.offers.length + '社が掲載',
              p.offers.length + ' agencies',
            )}
          </summary>
          {p.offers.map((o) => (
            <SiteLink key={o.id} href={'/rent/' + o.id}>
              {o.company}
              <b>
                {o.initial === undefined
                  ? yen(o.monthly)
                  : pick(lang)('入住 ', '初期 ', 'Move-in ') + yen(o.initial)}
              </b>
              <small>{replyText(o, lang)}</small>
            </SiteLink>
          ))}
        </details>
      )}
    </div>
  )
}
export function AtlasCard({
  p,
  active,
  preview,
  ceiling,
  stationId,
  compare,
  choose,
  hover,
  add,
  showFees,
  list,
}: CardProps) {
  const { lang, t } = useShell()
  const { seen } = useDeviceStore(),
    look = useLook()
  const c = atlasCopy(lang),
    total = knownInitial(p),
    gap = budgetGap(p, ceiling)
  const wanted = stationId?.split(',') ?? []
  const station = p.stations.find((s) => wanted.includes(s.stationId)) ?? p.stations[0]
  const minutes = station?.walkMin ?? p.walkMin
  const stop = station?.station ? localized(station.station, lang) : p.nearestStation
  const walk = c.l(
    stop + '站步行 ' + minutes + ' 分',
    stop + '駅 徒歩' + minutes + '分',
    stop + ' · ' + minutes + ' min',
  )
  const href = '/rent/' + p.id
  const buttonTitle = compare ? c.compareOff : c.compareOn
  const viewed = seen.includes(p.id)
  return (
    <article
      className={
        'at-card' + (active ? ' chosen' : '') + (preview ? ' preview' : '') + (viewed ? ' viewed' : '')
      }
      data-card={p.id}
      onMouseEnter={() => {
        if (!list) hover(p.id)
      }}
      onMouseLeave={() => hover()}
      onClick={(e) => {
        if (!(e.target as Element).closest('button,a')) choose()
      }}
    >
      <div className="at-card-body">
        {look === 'd' && (
          <b className="lk-min">
            {p.trip?.minutes ?? minutes}
            <small>{c.l('分', '分', 'min')}</small>
          </b>
        )}
        <div className="lk-shot">
          <Gallery p={p} href={href} />
          <SunTag p={p} />
        </div>
        {look === 'a' && <SunRoom orientation={p.orientation} plain />}
        <div className="at-card-content">
          <div className="at-card-head">
            <h3>
              <SiteLink href={href} aria-label={c.more + ' · ' + p.title}>
                {p.title}
              </SiteLink>
            </h3>
            <button
              type="button"
              className="at-add"
              aria-label={buttonTitle + ' · ' + p.title}
              title={buttonTitle}
              aria-pressed={compare}
              onClick={add}
            >
              {compare ? <CheckCircle2 /> : <CirclePlus />}
            </button>
            <HideButton p={p} />
            <FavoriteButton p={p} />
          </div>
          <div className="at-rent">
            <strong>{yen(p.monthly)}</strong> / {t('month')} <span>{c.mgmt}</span>
          </div>
          <button
            type="button"
            className="at-first"
            aria-label={c.details + ' · ' + p.title}
            onClick={showFees}
          >
            {total === undefined ? (
              <b className="at-pending">{c.pending}</b>
            ) : (
              <>
                <span>{c.total}</span>
                <b>{yen(total)}</b>
                {gap !== undefined && gap < 0 ? (
                  <em>
                    {c.over} {yen(-gap)}
                  </em>
                ) : (
                  <small>{c.first}</small>
                )}
              </>
            )}
            <ChevronRight className="at-first-go" size={14} />
          </button>
          <div className="at-transport">
            {p.trip && (
              <b title={p.trip.rail ? legText(p.trip.rail, lang) : undefined}>
                {p.trip.rail ? <TrainFront /> : <Footprints />}
                {tripText(p.trip, lang)}
              </b>
            )}
            {p.trip2 && (
              <b title={p.trip2.rail ? legText(p.trip2.rail, lang) : undefined}>
                <TrainFront />
                {c.l('第二所 ', '2校目 ', '2nd: ') + tripText(p.trip2, lang)}
              </b>
            )}
            <span>
              {walk} · {p.layout} · {p.sizeSqm} m²
            </span>
          </div>
          {p.trip && <Belt trip={p.trip} />}
          <StatusPills p={p} />
        </div>
      </div>
      {(active || list) && (
        <div className="at-card-actions">
          {list ? (
            <button type="button" className="at-gap" onClick={choose}>
              <MapPin />
              {c.recentre}
            </button>
          ) : gap !== undefined ? (
            <span className={'at-gap' + (gap < 0 ? ' at-danger' : '')}>
              {gap < 0 ? <CircleAlert /> : <CircleCheck />}
              {gap < 0 ? c.extra : c.left} <b>{yen(Math.abs(gap))}</b>
            </span>
          ) : (
            <SiteLink className="at-gap" href={href}>
              {c.more}
              <ChevronRight />
            </SiteLink>
          )}
          <button type="button" className="at-cta" onClick={showFees}>
            {c.see}
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </article>
  )
}

export function FeesPreview({ p, close }: { p: Property; close: () => void }) {
  const { lang } = useShell()
  const c = atlasCopy(lang)
  const costs = useData('atlasFees/' + p.id, (api) => api.costs(p.id))
  return (
    <Dialog title={c.details + ' · ' + p.title} close={close}>
      <div className="at-fee-dialog">
        <p>{c.readOnly}</p>
        {costs.data ? <Costs fees={costs.data} /> : <Loading {...costs} />}
        <SiteLink className="at-cta" href={'/rent/' + p.id}>
          {c.more}
          <ChevronRight size={15} />
        </SiteLink>
      </div>
    </Dialog>
  )
}
