import { useMemo, useState } from 'react'
import { ArrowUpRight, TrainFront } from 'lucide-react'
import { innerTokyo, makeFrame, pick, stopOf, yen, type Property } from '@iesora/shared'
import { useShell, go } from './state'
import { SiteLink } from './sitePaths'
import { useDark } from './theme'
import { useCover } from './atlas/Gallery'
import AtlasMap from './atlas/AtlasMap'

/** The real map on the first page: every home, live prices, and a photo of the one being looked at. */
export default function HomeMap({ rows }: { rows: Property[] }) {
  const { lang } = useShell()
  const dark = useDark()
  const l = pick(lang)
  const [id, select] = useState<string>()
  const picked = rows.find((p) => p.id === id) ?? rows[0]
  const frame = useMemo(
    () =>
      Object.assign(
        makeFrame(
          {
            properties: rows,
            selected: picked?.id,
            budget: {},
            mode: 'monthly',
            expanded: false,
            detail: true,
            dark,
          },
          lang,
        ),
        {
          bounds: innerTokyo,
        },
      ),
    [rows, picked?.id, dark, lang],
  )
  return (
    <div className="front-map">
      <AtlasMap
        frame={frame}
        emit={(m) => {
          if (m.action === 'select') select(m.id)
          if (m.action === 'expand') go('/rent?view=map')
        }}
      />
      {picked && <Peek p={picked} />}
      <SiteLink className="front-open" href="/rent?view=map">
        {l('在大地图上找', '大きな地図で探す', 'Open the full map')}
        <ArrowUpRight size={16} />
      </SiteLink>
    </div>
  )
}
function Peek({ p }: { p: Property }) {
  const { lang, t } = useShell()
  const cover = useCover(p)
  return (
    <SiteLink className="front-peek" href={'/rent/' + p.id}>
      <img src={cover.src} onError={cover.onError} alt="" />
      <span>
        <b>
          {yen(p.monthly)} <small>/ {t('month')}</small>
        </b>
        <span>
          {p.title} · {p.layout} · {p.sizeSqm} m²
        </span>
        <small>
          <TrainFront size={13} /> {stopOf(p, lang)} · {t('walk')} {p.walkMin} {t('minUnit')}
        </small>
      </span>
    </SiteLink>
  )
}
