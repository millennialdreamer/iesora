import {
  lineColor,
  lineName,
  localized,
  matchHomes,
  pick,
  tripParts,
  type Property,
  type School,
} from '@iesora/shared'
import { useShell } from '../state'

type Trip = NonNullable<Property['trip']>
/** The way to school drawn to scale: dots are walking, a coloured bar is a train. */
export function Belt({ trip, names }: { trip: Trip; names?: boolean }) {
  const { lang } = useShell()
  const l = pick(lang)
  const parts = tripParts(trip)
  const min = (n: number) => l(n + ' 分', n + '分', n + ' min')
  const text = parts.map((x) =>
    x.kind === 'walk'
      ? l('走 ', '徒歩', 'Walk ') + min(x.minutes)
      : lineName(x.line) + ' ' + min(x.minutes),
  )
  return (
    <span className={'lk-belt' + (names ? ' named' : '')} role="img" aria-label={text.join('，')}>
      {parts.map((x, i) => (
        <span
          key={i}
          className={x.kind}
          style={{
            flexGrow: Math.max(x.minutes, 2),
            color: x.kind === 'ride' ? lineColor(x.line) : undefined,
          }}
        >
          <i />
          {names && <small>{text[i]}</small>}
        </span>
      ))}
    </span>
  )
}
export function SchoolWay({ p, school }: { p: Property; school?: School }) {
  const { lang } = useShell()
  if (!school) return null
  const trip = matchHomes([p], { schools: [school], mode: 'all' })[0]?.trip
  if (!trip) return null
  const l = pick(lang)
  return (
    <div className="lk-way">
      <b>
        {l('到', '', 'To ')}
        {localized(school, lang)}
        {l('', 'まで', '')} <strong>{trip.minutes}</strong> {l('分钟', '分', 'min')}
      </b>
      <Belt trip={trip} names />
    </div>
  )
}
