import { useId, useState } from 'react'
import { Sun } from 'lucide-react'
import {
  facingAngle,
  featureText,
  pick,
  sunAt,
  sunHours,
  sunIn,
  sunText,
  type Property,
} from '@iesora/shared'
import { useShell } from '../state'

const now = () => new Date().getMonth() + 1
export function SunTag({ p }: { p: Pick<Property, 'orientation'> }) {
  const { lang } = useShell()
  const text = sunText(p.orientation, lang)
  return text ? (
    <span className="lk-sun">
      <Sun size={13} />
      {text}
    </span>
  ) : null
}
/** A room seen from above, north up. The patch of light follows the real height and side of the sun. */
export function SunRoom({
  orientation,
  hour,
  month = now(),
  plain,
}: {
  orientation?: string | null
  hour?: number
  month?: number
  plain?: boolean
}) {
  const id = useId(),
    wall = facingAngle(orientation) ?? 180
  const day = sunHours(orientation, month)
  const h = hour ?? (day ? (day.from + day.to) / 2 : 12)
  const { azimuth, height } = sunAt(h, month),
    lit = sunIn(orientation, h, month)
  const side = ((azimuth - wall) * Math.PI) / 180
  const long = Math.min(190, (2.1 / Math.tan((Math.max(height, 4) * Math.PI) / 180)) * 29)
  const dx = -Math.sin(side) * long,
    dy = Math.cos(side) * long
  const at = (azimuth * Math.PI) / 180
  const low = height < 16
  return (
    <svg
      className="lk-room"
      viewBox={!plain ? '0 0 200 200' : wall % 90 ? '24 24 152 152' : '40 40 120 120'}
      aria-hidden="true"
    >
      <g transform={'rotate(' + wall + ' 100 100)'}>
        <clipPath id={id}>
          <rect x="48" y="48" width="104" height="104" />
        </clipPath>
        <rect className="floor" x="48" y="48" width="104" height="104" />
        <g clipPath={'url(#' + id + ')'}>
          {lit && (
            <path
              className={'beam' + (low ? ' low' : '')}
              d={`M72 48H128L${128 + dx} ${48 + dy}H${72 + dx}Z`}
              opacity={Math.min(0.95, 0.5 + height / 90)}
            />
          )}
          <g className="things">
            <rect x="54" y="92" width="34" height="56" rx="3" />
            <rect x="59" y="97" width="24" height="12" rx="3" />
            <rect x="122" y="104" width="24" height="38" rx="2" />
            <circle cx="114" cy="123" r="6" />
          </g>
        </g>
        <rect className="walls" x="48" y="48" width="104" height="104" />
        <path className="glass" d="M72 48h56" />
      </g>
      {!plain && (
        <>
          <circle className="path" cx="100" cy="100" r="88" />
          <text x="100" y="24">
            N
          </text>
          {height > 0 && (
            <circle
              className={'ball' + (low ? ' low' : '')}
              cx={100 + Math.sin(at) * 88}
              cy={100 - Math.cos(at) * 88}
              r="9"
            />
          )}
        </>
      )}
    </svg>
  )
}
export function SunPlan({ p }: { p: Property }) {
  const { lang } = useShell()
  const l = pick(lang)
  const [month, setMonth] = useState(now)
  const day = sunHours(p.orientation, month)
  const [hour, setHour] = useState(day ? Math.round((day.from + day.to) / 2) : 12)
  if (facingAngle(p.orientation) === undefined) return null
  const lit = sunIn(p.orientation, hour, month)
  const clock = Math.floor(hour) + ':' + String((hour % 1) * 60).padStart(2, '0')
  const months = [...new Set([now(), 1, 4, 7, 10])].slice(0, 4).sort((a, b) => a - b)
  return (
    <div className="lk-sunplan">
      <SunRoom orientation={p.orientation} hour={hour} month={month} />
      <div>
        <p className="lk-clock">
          <b>{clock}</b>
          <span>
            {lit
              ? l('太阳照进来了', '日が入ります', 'Sun in the room')
              : l('照不到', '日は入りません', 'No direct sun')}
          </span>
        </p>
        <input
          type="range"
          min={5}
          max={19}
          step={0.25}
          value={hour}
          aria-label={l('几点', '時刻', 'Time of day')}
          aria-valuetext={clock}
          onChange={(e) => setHour(Number(e.target.value))}
        />
        <div className="lk-days">
          {months.map((m) => (
            <button
              type="button"
              className="chip"
              key={m}
              aria-pressed={m === month}
              onClick={() => setMonth(m)}
            >
              {lang === 'en'
                ? new Date(2027, m - 1).toLocaleDateString('en-US', { month: 'short' })
                : m + (lang === 'ja' ? '月' : ' 月')}
            </button>
          ))}
        </div>
        <p>
          {day
            ? l(
                '窗户' +
                  featureText(p.orientation ?? 'S', lang) +
                  '，这个月大约 ' +
                  day.from +
                  ' 点到 ' +
                  day.to +
                  ' 点有太阳。',
                '窓は' +
                  featureText(p.orientation ?? 'S', lang) +
                  '向き。この月は' +
                  day.from +
                  '時〜' +
                  day.to +
                  '時ごろ日が入ります。',
                'The window faces ' +
                  featureText(p.orientation ?? 'S', lang).toLowerCase() +
                  '. Sun from about ' +
                  day.from +
                  ':00 to ' +
                  day.to +
                  ':00 this month.',
              )
            : l('这个月窗户晒不到太阳。', 'この月は直射日光が入りません。', 'No direct sun this month.')}
        </p>
        <small>
          {l(
            '按窗户朝向算，没算旁边的楼。',
            '窓の向きから計算。周囲の建物は含みません。',
            'From the window direction. Nearby buildings are not included.',
          )}
        </small>
      </div>
    </div>
  )
}
