import { useMemo, useRef, useState } from 'react'
import {
  featureText,
  apartment,
  planDrawing,
  lightHours,
  daylight,
  clockJp,
  type RoomInput,
  type Apartment,
  lineColor,
  lineName,
  localized,
  matchHomes,
  pick,
  sunHours,
  sunText,
  tripParts,
  type Property,
  type School,
} from '@iesora/shared'
import type { ViewStyle } from 'react-native'
import { Text, View, useSkin } from '../native'
import { Button, Chip, Ionicons, ui, useApp } from '../base'
import { Drawing } from './parts'

const now = () => new Date().getMonth() + 1
export function SunTag({
  p,
  corner,
  short,
}: {
  p: Pick<Property, 'orientation'>
  corner?: boolean
  /** On a small photo the sun itself says what the hours are. */
  short?: boolean
}) {
  const { lang } = useApp()
  const { look } = useSkin()
  const text = sunText(p.orientation, lang)
  if (!text) return null
  const flush = look === 'd'
  return (
    <View
      pointerEvents="none"
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          gap: 4,
          paddingHorizontal: 9,
          paddingVertical: 3,
          borderRadius: 14,
          backgroundColor: '--sun',
        },
        corner && { position: 'absolute', left: flush ? 0 : 9, bottom: flush ? 0 : 9 },
      ]}
    >
      <Ionicons name="sunny-outline" size={13} color="--sun-ink" />
      <Text
        numberOfLines={1}
        accessibilityLabel={text}
        style={{ fontSize: 12, lineHeight: 18, fontWeight: '700', color: '--sun-ink' }}
      >
        {short ? text.replace(/^\D+/, '') : text}
      </Text>
    </View>
  )
}
/** A room seen from above, north up. The patch of light follows the real height and side of the sun. */
export function SunRoom({
  p,
  hour,
  model,
  month = now(),
  plain,
  style,
}: {
  p: RoomInput
  hour?: number
  model?: Apartment
  month?: number
  plain?: boolean
  style?: ViewStyle
}) {
  const { lang } = useApp()
  const { dark } = useSkin()
  const day = sunHours(p.orientation, month)
  const xml = planDrawing(model ?? apartment(p), {
    lang,
    month,
    hour: hour ?? (day ? (day.from + day.to) / 2 : 12),
    compact: plain,
    night: dark,
  })
  return <Drawing xml={xml} style={style} />
}
/** Drag along the day and the light moves across the floor. */
export function SunPlan({
  p,
  model,
  onOpen,
}: {
  p: Property
  model?: Apartment
  onOpen?: (hour: number, month: number) => void
}) {
  const { lang } = useApp()
  const l = pick(lang)
  const [month, setMonth] = useState(now)
  const a = useMemo(() => model ?? apartment(p), [model, p])
  const ranges = useMemo(() => lightHours(a, month), [a, month])
  const day = ranges[0]
  const [hour, setHour] = useState(() => (day ? Math.round((day.start + day.end) * 2) / 4 : 12))
  const wide = useRef(1)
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
  const move = (h: number) => setHour(Math.max(5, Math.min(19, Math.round(h * 4) / 4)))
  const touch = (e: { nativeEvent: { locationX: number } }) =>
    move(5 + (e.nativeEvent.locationX / wide.current) * 14)
  const part = (h: number) => (((h - 5) / 14) * 100 + '%') as `${number}%`
  return (
    <View style={ui.stack}>
      <Text style={ui.h2}>{l('几点有太阳', '日の入る時間', 'When the sun comes in')}</Text>
      <View style={[ui.between, { gap: 16 }]}>
        <SunRoom p={p} model={a} hour={hour} month={month} style={{ width: '56%', aspectRatio: 1 }} />
        <View style={ui.flex}>
          <Text style={[ui.price, { fontSize: 42, lineHeight: 50 }]}>{clock}</Text>
          <Text style={ui.label}>
            {lit
              ? projected.every((q) => q.surface === 'wall')
                ? l('阳光照到墙面', '壁に日が入ります', 'Sun on the wall')
                : l('阳光照到地板', '床に日が入ります', 'Sun on the floor')
              : l('照不到', '日は入りません', 'No direct sun')}
          </Text>
        </View>
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={l('几点', '時刻', 'Time of day')}
        accessibilityValue={{ min: 5, max: 19, now: hour, text: clock }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => move(hour + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        onLayout={(e) => {
          wide.current = e.nativeEvent.layout.width || 1
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={touch}
        onResponderMove={touch}
        style={{ height: 44, justifyContent: 'center' }}
      >
        <View pointerEvents="none" style={{ height: 8, borderRadius: 4, backgroundColor: '--line-strong' }}>
          {day && (
            <View
              style={{
                position: 'absolute',
                height: 8,
                borderRadius: 4,
                left: part(Math.max(5, day.start)),
                right: part(24 - Math.min(19, day.end)),
                backgroundColor: '--sun',
              }}
            />
          )}
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: part(hour),
            marginLeft: -13,
            width: 26,
            height: 26,
            borderRadius: 13,
            borderWidth: 3,
            borderColor: '--panel',
            backgroundColor: '--ink',
          }}
        />
      </View>
      <View style={[ui.row, { flexWrap: 'wrap' }]}>
        {months.map((m) => (
          <Chip
            key={m}
            selected={m === month}
            action={() => setMonth(m)}
            label={
              lang === 'en'
                ? new Date(2027, m - 1).toLocaleDateString('en-US', { month: 'short' })
                : m + (lang === 'ja' ? '月' : ' 月')
            }
          />
        ))}
      </View>
      <Text style={ui.muted}>{summary}</Text>
      {onOpen && (
        <Button
          icon="cube-outline"
          label={l('在 3D 里看这个时刻', '3Dでこの時間を見る', 'See this time in 3D')}
          action={() => onOpen(hour, month)}
        />
      )}
    </View>
  )
}
type Trip = NonNullable<Property['trip']>
/** The way to school drawn to scale: dots are walking, a coloured bar is a train. */
export function Belt({ trip, names }: { trip: Trip; names?: boolean }) {
  const { lang } = useApp()
  const { look } = useSkin()
  const l = pick(lang)
  const parts = tripParts(trip)
  const min = (n: number) => l(n + ' 分', n + '分', n + ' min')
  const text = parts.map((x) =>
    x.kind === 'walk'
      ? l('走 ', '徒歩', 'Walk ') + min(x.minutes)
      : lineName(x.line) + ' ' + min(x.minutes),
  )
  const thick = names ? 12 : look === 'd' ? 9 : 6
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={text.join('，')}
      style={{ flexDirection: 'row', gap: 4, marginVertical: 4 }}
    >
      {parts.map((x, i) => (
        <View
          key={i}
          style={{ flexGrow: Math.max(x.minutes, 2), flexBasis: 0, minWidth: names ? 74 : 14, gap: 5 }}
        >
          {x.kind === 'ride' ? (
            <View
              style={{
                height: thick,
                borderRadius: look === 'd' ? 0 : thick / 2,
                backgroundColor: hexToRgb(lineColor(x.line)),
              }}
            />
          ) : (
            <View
              style={{
                height: thick,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                overflow: 'hidden',
              }}
            >
              {Array.from({ length: 80 }, (_, n) => (
                <View
                  key={n}
                  style={{ width: 4, height: 4, flexShrink: 0, borderRadius: 2, backgroundColor: '--ink' }}
                />
              ))}
            </View>
          )}
          {names && <Text style={[ui.muted, { fontSize: 12, lineHeight: 16 }]}>{text[i]}</Text>}
        </View>
      ))}
    </View>
  )
}
/** Railway colours belong to the railways, so they are the same in every appearance. */
export const hexToRgb = (hex: string) =>
  'rgb(' + [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',') + ')'
export const tripTo = (p: Property, school?: School) =>
  school && matchHomes([p], { schools: [school], mode: 'all' })[0]?.trip
export function SchoolWay({ trip, school }: { trip: Trip; school: School }) {
  const { lang } = useApp()
  const l = pick(lang)
  return (
    <View style={ui.tight}>
      <Text style={ui.h3}>
        {l('到', '', 'To ')}
        {localized(school, lang)}
        {l('', 'まで', '')} <Text style={[ui.price, { fontSize: 30, lineHeight: 38 }]}>{trip.minutes}</Text>{' '}
        {l('分钟', '分', 'min')}
      </Text>
      <Belt trip={trip} names />
    </View>
  )
}
