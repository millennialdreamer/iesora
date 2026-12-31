import { useRef, useState } from 'react'
import {
  facingAngle,
  featureText,
  lineColor,
  lineName,
  localized,
  matchHomes,
  pick,
  sunAt,
  sunHours,
  sunIn,
  sunText,
  tripParts,
  type Property,
  type School,
} from '@iesora/shared'
import type { ViewStyle } from 'react-native'
import { Text, View, useSkin } from '../native'
import { Chip, Ionicons, ui, useApp } from '../base'
import { blend, Drawing } from './parts'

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
  orientation,
  hour,
  month = now(),
  plain,
  style,
}: {
  orientation?: string | null
  hour?: number
  month?: number
  plain?: boolean
  style?: ViewStyle
}) {
  const { ink: c, look } = useSkin()
  const wall = facingAngle(orientation) ?? 180
  const day = sunHours(orientation, month)
  const h = hour ?? (day ? (day.from + day.to) / 2 : 12)
  const { azimuth, height } = sunAt(h, month)
  const side = ((azimuth - wall) * Math.PI) / 180
  const long = Math.min(190, (2.1 / Math.tan((Math.max(height, 4) * Math.PI) / 180)) * 29)
  const dx = -Math.sin(side) * long,
    dy = Math.cos(side) * long
  const at = (azimuth * Math.PI) / 180
  const light = height < 16 ? '#ff9d4d' : c.sun
  const box = !plain ? '0 0 200 200' : wall % 90 ? '24 24 152 152' : '40 40 120 120'
  const things = `fill="${blend(c.panel, c.sun, 0.7)}" stroke="${blend(c.ink, c.panel, 0.6)}" stroke-width="1.6"`
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><defs><clipPath id="r"><rect x="48" y="48" width="104" height="104"/></clipPath></defs><g transform="rotate(${wall} 100 100)"><rect x="48" y="48" width="104" height="104" fill="${blend(c.sun, c.panel, 0.09)}"/><g clip-path="url(#r)">${
    sunIn(orientation, h, month)
      ? `<path d="M72 48H128L${128 + dx} ${48 + dy}H${72 + dx}Z" fill="${light}" opacity="${Math.min(0.95, 0.5 + height / 90)}"/>`
      : ''
  }<g ${things} fill-opacity=".55"><rect x="54" y="92" width="34" height="56" rx="3"/><rect x="59" y="97" width="24" height="12" rx="3"/><rect x="122" y="104" width="24" height="38" rx="2"/><circle cx="114" cy="123" r="6"/></g></g><rect x="48" y="48" width="104" height="104" fill="none" stroke="${look === 'a' ? c.link : c.ink}" stroke-width="3.5"/><path d="M72 48h56" stroke="${look === 'a' ? c.sun : c.brand}" stroke-width="5"/></g>${
    plain
      ? ''
      : `<circle cx="100" cy="100" r="88" fill="none" stroke="${c['line-strong']}" stroke-dasharray="2 5"/><text x="100" y="24" fill="${c.muted}" font-size="11" font-weight="600" text-anchor="middle">N</text>${
          height > 0
            ? `<circle cx="${100 + Math.sin(at) * 88}" cy="${100 - Math.cos(at) * 88}" r="9" fill="${light}"/>`
            : ''
        }`
  }</svg>`
  return <Drawing xml={xml} style={style} />
}
/** Drag along the day and the light moves across the floor. */
export function SunPlan({ p }: { p: Property }) {
  const { lang } = useApp()
  const l = pick(lang)
  const [month, setMonth] = useState(now)
  const day = sunHours(p.orientation, month)
  const [hour, setHour] = useState(day ? Math.round((day.from + day.to) / 2) : 12)
  const wide = useRef(1)
  if (facingAngle(p.orientation) === undefined) return null
  const lit = sunIn(p.orientation, hour, month)
  const clock = Math.floor(hour) + ':' + String((hour % 1) * 60).padStart(2, '0')
  const months = [...new Set([now(), 1, 4, 7, 10])].slice(0, 4).sort((a, b) => a - b)
  const move = (h: number) => setHour(Math.max(5, Math.min(19, Math.round(h * 4) / 4)))
  const touch = (e: { nativeEvent: { locationX: number } }) =>
    move(5 + (e.nativeEvent.locationX / wide.current) * 14)
  const part = (h: number) => (((h - 5) / 14) * 100 + '%') as `${number}%`
  const faces = featureText(p.orientation ?? 'S', lang)
  return (
    <View style={ui.stack}>
      <Text style={ui.h2}>{l('几点有太阳', '日の入る時間', 'When the sun comes in')}</Text>
      <View style={[ui.between, { gap: 16 }]}>
        <SunRoom
          orientation={p.orientation}
          hour={hour}
          month={month}
          style={{ width: '54%', aspectRatio: 1 }}
        />
        <View style={ui.flex}>
          <Text style={[ui.price, { fontSize: 42, lineHeight: 50 }]}>{clock}</Text>
          <Text style={ui.label}>
            {lit
              ? l('太阳照进来了', '日が入ります', 'Sun in the room')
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
                left: part(Math.max(5, day.from)),
                right: part(24 - Math.min(19, day.to)),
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
      <View style={ui.row}>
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
      <Text style={ui.muted}>
        {day
          ? l(
              '窗户' + faces + '，这个月大约 ' + day.from + ' 点到 ' + day.to + ' 点有太阳。',
              '窓は' + faces + '向き。この月は' + day.from + '時〜' + day.to + '時ごろ日が入ります。',
              'The window faces ' +
                faces.toLowerCase() +
                '. Sun from about ' +
                day.from +
                ':00 to ' +
                day.to +
                ':00 this month.',
            )
          : l('这个月窗户晒不到太阳。', 'この月は直射日光が入りません。', 'No direct sun this month.')}{' '}
        {l(
          '按窗户朝向算，没算旁边的楼。',
          '窓の向きから計算。周囲の建物は含みません。',
          'From the window direction. Nearby buildings are not included.',
        )}
      </Text>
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
