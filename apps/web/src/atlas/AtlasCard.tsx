import { SiteLink } from '../sitePaths'
import { useMemo, useState } from 'react'
import {
  ChevronRight,
  CircleCheck,
  CircleAlert,
  CirclePlus,
  Footprints,
  MapPin,
  TrainFront,
  CheckCircle2,
} from 'lucide-react'
import {
  atlasArt,
  budgetGap,
  featureText,
  knownInitial,
  localized,
  yen,
  type Property,
} from '@iesora/shared'
import { useShell, useData, Dialog, Loading } from '../state'
import { FavoriteButton } from '../Home'
import { Costs } from '../Detail'
import { atlasCopy } from './copy'
export function PreviewArt({ p }: { p: Property }) {
  const { lang, api } = useShell()
  const [failed, setFailed] = useState<string>()
  const image = p.photos[0]
  const src = image && api.asset(image.thumbnailUrl || image.url)
  const art = useMemo(() => (src && failed !== src ? undefined : atlasArt(p)), [p, src, failed])
  const c = atlasCopy(lang)
  return (
    <div className="at-art">
      <img
        alt={p.title}
        loading="lazy"
        onError={art ? undefined : () => setFailed(src)}
        style={art?.kind === 'plan' ? { objectFit: 'contain' } : undefined}
        src={art ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(art.svg) : src}
      />
      {art && <span>{c[art.kind]}</span>}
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
  const c = atlasCopy(lang),
    total = knownInitial(p),
    gap = budgetGap(p, ceiling)
  const station = p.stations.find((s) => s.stationId === stationId) ?? p.stations[0]
  const minutes = station?.walkMin ?? p.walkMin
  const stop = station?.station ? localized(station.station, lang) : p.nearestStation
  const walk = c.l(
    stop + '站步行 ' + minutes + ' 分',
    stop + '駅 徒歩' + minutes + '分',
    stop + ' · ' + minutes + ' min',
  )
  const commute = p.commute?.walkMin
  const href = '/rent/' + p.id
  const buttonTitle = compare ? c.compareOff : c.compareOn
  const floor = lang === 'zh' ? p.floor + ' 楼' : p.floor + (lang === 'ja' ? '階' : 'F')
  const facts = [
    p.layout,
    p.sizeSqm + ' m²',
    floor,
    p.orientation ? featureText(p.orientation, lang) : null,
  ].filter(Boolean)
  return (
    <article
      className={'at-card' + (active ? ' chosen' : '') + (preview ? ' preview' : '')}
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
        <SiteLink href={href} aria-label={c.more + ' · ' + p.title} className="at-photo">
          <PreviewArt p={p} />
        </SiteLink>
        <div className="at-card-content">
          <div className="at-card-head">
            <h3>
              <SiteLink href={href}>{p.title}</SiteLink>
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
              <span>{c.compare}</span>
            </button>
            <FavoriteButton p={p} />
          </div>
          <div className="at-facts">
            {facts.map((s, i) => (
              <span key={i}>{s}</span>
            ))}
          </div>
          <div className="at-transport">
            <span>
              <TrainFront />
              {walk}
            </span>
            {commute !== undefined && (
              <b>
                <Footprints />
                {c.l(
                  '到校约 ' + commute + ' 分',
                  '学校まで約' + commute + '分',
                  '~' + commute + ' min to campus',
                )}
              </b>
            )}
          </div>
          <div className="at-rent">
            <strong>{yen(p.monthly)}</strong> / {t('month')} <span>{c.mgmt}</span>
          </div>
          <div className="at-first">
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
          </div>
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
      {!active && !list && (
        <button
          className="at-locate"
          type="button"
          onClick={choose}
          aria-label={c.recentre + ' · ' + p.title}
          title={c.recentre}
        >
          <MapPin size={15} />
        </button>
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
