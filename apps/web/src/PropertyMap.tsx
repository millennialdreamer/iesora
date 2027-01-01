import { tabStorage } from './tabStorage'
import { useEffect, useState } from 'react'
import {
  withTrip,
  tripWaypoints,
  routeSummary,
  type DestinationPin,
  commute,
  makeFrame,
  localized,
  type School,
  type Property,
} from '@iesora/shared'
import { useShell, useData } from './state'
import { useDark } from './theme'
import AtlasMap from './atlas/AtlasMap'
import { comparison } from './atlas/query'
import { atlasCopy } from './atlas/copy'
import { Footprints } from 'lucide-react'

function previousSchool() {
  const back = tabStorage.getItem('iesora.browse') || '/rent'
  if (!/^\/(schools|rent)(?:$|[/?])/.test(back)) return undefined
  const url = new URL(back, location.origin)
  const [, path, id] = url.pathname.split('/')
  return comparison(path === 'schools' && id ? id : url.searchParams.get('schoolId'))[0]
}
export default function PropertyMap({
  properties,
  embedded = false,
  pin,
}: {
  properties: Property[]
  embedded?: boolean
  pin?: DestinationPin
}) {
  const { lang } = useShell()
  const dark = useDark()
  const c = atlasCopy(lang)
  const [expanded, expand] = useState(false)
  const [picked, select] = useState<string>()
  const [mode, choose] = useState<'monthly' | 'initial'>('monthly')
  const home = properties[0]
  const schoolId = pin
    ? undefined
    : embedded
      ? new URLSearchParams(location.search).get('schoolId')
      : previousSchool()
  const schoolQuery = useData('detailSchool:' + schoolId, (api) =>
    schoolId ? api.get<School>('/schools/' + encodeURIComponent(schoolId)) : Promise.resolve(null),
  )
  const school = pin ? undefined : schoolQuery.data || home?.firstSchool || undefined
  const list = school
    ? properties.map((p) => ({ ...p, commute: commute(p, school) }))
    : pin
      ? properties.map((p) => withTrip(p, pin))
      : properties
  const frame = makeFrame(
    {
      properties: list,
      school: pin ? { ...pin, nameJa: pin.name } : school,
      route: tripWaypoints(list[0], pin),
      selected: picked || home?.id,
      budget: {},
      mode,
      expanded,
      detail: list.length === 1,
      dark,
    },
    lang,
  )
  const [box, bounds] = useState<typeof frame.bounds>()
  frame.bounds = box
  if (box)
    frame.homes = frame.homes.filter(
      (p) => p.lat >= box.south && p.lat <= box.north && p.lng >= box.west && p.lng <= box.east,
    )
  useEffect(() => {
    if (!expanded) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const esc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') expand(false)
    }
    window.addEventListener('keydown', esc)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', esc)
    }
  }, [expanded])
  return (
    <>
      {pin && list[0] && (
        <div className="at-destination">
          <Footprints size={15} />
          {pin.name} · {routeSummary(list[0], lang)}
        </div>
      )}
      {!embedded && school && list.length === 1 && (
        <div className="at-destination">
          <Footprints size={15} />
          {localized(school, lang)} · {c.l('步行估算', '徒歩の目安', 'Estimated walk')}{' '}
          {list[0]?.commute?.walkMin}
          {c.min}
        </div>
      )}
      <div className={'mapbox' + (embedded ? ' embedded' : '') + (expanded ? ' am-big' : '')}>
        <AtlasMap
          frame={frame}
          emit={(m) => {
            if (m.action === 'expand') expand(!expanded)
            if (m.action === 'select') select(m.id)
            if (m.action === 'mode') choose(m.mode)
            if (m.action === 'area') bounds(m.bounds)
          }}
        />
      </div>
    </>
  )
}
