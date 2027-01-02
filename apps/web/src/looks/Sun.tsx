import { useMemo, useState } from 'react'
import { Sun } from 'lucide-react'
import {
  featureText,
  apartment,
  planDrawing,
  lightHours,
  daylight,
  clockJp,
  type RoomInput,
  type Apartment,
  pick,
  sunHours,
  sunText,
  type Property,
} from '@iesora/shared'
import { useDark } from '../theme'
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
export function SunRoom({
  p,
  hour,
  model,
  month = now(),
  plain,
}: {
  p: RoomInput
  hour?: number
  model?: Apartment
  month?: number
  plain?: boolean
}) {
  const { lang } = useShell()
  const dark = useDark()
  const day = sunHours(p.orientation, month)
  const xml = planDrawing(model ?? apartment(p), {
    lang,
    month,
    hour: hour ?? (day ? (day.from + day.to) / 2 : 12),
    compact: plain,
    night: dark,
  })
  return (
    <img
      className="lk-room"
      src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml)}
      alt={
        plain
          ? ''
          : pick(lang)(
              '按这套房的窗户和隔墙估算的日照平面图',
              '間取りと窓に基づく日当たり予測',
              'Estimated light by room and window',
            )
      }
    />
  )
}
export function SunPlan({
  p,
  model,
  onOpen,
}: {
  p: Property
  model?: Apartment
  onOpen?: (hour: number, month: number) => void
}) {
  const { lang } = useShell()
  const l = pick(lang)
  const [month, setMonth] = useState(now)
  const a = useMemo(() => model ?? apartment(p), [model, p])
  const ranges = useMemo(() => lightHours(a, month), [a, month])
  const day = ranges[0]
  const [hour, setHour] = useState(() => (day ? Math.round((day.start + day.end) * 2) / 4 : 12))
  const projected = daylight(a, hour, month)
  const lit = projected.length > 0
  const clock = clockJp(hour)
  const when = ranges.map((r) => clockJp(r.start) + '–' + clockJp(r.end)).join(' · ')
  const faces = featureText(p.orientation ?? '—', lang)
  const summary =
    (a.direction === undefined
      ? l('朝向待确认', '方位不明', 'Orientation unknown')
      : l(
          '主窗' + faces + ' · 预计直射 ',
          '主窓 ' + faces + ' · 直射予測 ',
          'Main window ' + faces + ' · Estimated sun ',
        ) + (when || l('无', 'なし', 'none'))) +
    ' · ' +
    l(
      '每月 21 日日本时间，未计邻楼遮挡。',
      '各月21日の日本時間。隣棟の影を除く。',
      '21st of the month, JST. Nearby buildings excluded.',
    )
  const months = Array.from({ length: 12 }, (_, i) => i + 1)
  return (
    <div className="lk-sunplan">
      <SunRoom p={p} model={a} hour={hour} month={month} />
      <div>
        <p className="lk-clock">
          <b>{clock}</b>
          <span>
            {lit
              ? projected.every((q) => q.surface === 'wall')
                ? l('阳光照到墙面', '壁に日が入ります', 'Sun on the wall')
                : l('阳光照到地板', '床に日が入ります', 'Sun on the floor')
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
        <small>{summary}</small>
        {onOpen && (
          <button type="button" className="btn studio-now" onClick={() => onOpen(hour, month)}>
            {l('在 3D 里看这个时刻', '3Dでこの時間を見る', 'See this time in 3D')}
          </button>
        )}
      </div>
    </div>
  )
}
