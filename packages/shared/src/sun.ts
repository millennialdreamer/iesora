import type { Lang } from './domain.js'
import { pick } from './finderText.js'

/** Where a window faces, in degrees from north. */
const facing: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 }
const rad = Math.PI / 180
export const facingAngle = (orientation?: string | null) => facing[orientation ?? '']

/** NOAA fractional-year approximation. JST on the 21st of the selected month, no DST. */
export function sunAt(hour: number, month: number, latitude = 35.68, longitude = 139.7) {
  const day = Date.UTC(2027, month - 1, 21) / 86400000 - Date.UTC(2027, 0, 1) / 86400000
  const g = ((2 * Math.PI) / 365) * (day + (hour - 12) / 24)
  const correction =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g))
  const tilt =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g)
  const turn = (hour * 15 + correction / 4 + longitude - 135 - 180) * rad,
    lat = latitude * rad
  const height = Math.asin(Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(turn))
  const side = Math.atan2(Math.sin(turn), Math.cos(turn) * Math.sin(lat) - Math.tan(tilt) * Math.cos(lat))
  return { azimuth: side / rad + 180, height: height / rad }
}
/** Direct light needs the sun up and at least 12° in front of the glass. Buildings nearby are unknown. */
export function sunIn(orientation: string | null | undefined, hour: number, month: number) {
  const wall = facingAngle(orientation)
  if (wall === undefined) return false
  const { azimuth, height } = sunAt(hour, month)
  const gap = Math.abs(((azimuth - wall + 540) % 360) - 180)
  return height > 4 && gap < 78
}
/** First and last whole hour with direct light, or nothing when the window never gets it. */
export function sunHours(orientation: string | null | undefined, month = new Date().getMonth() + 1) {
  let from: number | undefined,
    to = 0
  for (let h = 4; h <= 20; h += 0.25)
    if (sunIn(orientation, h, month)) {
      from ??= h
      to = h + 0.25
    }
  return from === undefined ? undefined : { from: Math.round(from), to: Math.round(to) }
}
export function sunText(orientation: string | null | undefined, lang: Lang, month?: number) {
  const s = sunHours(orientation, month)
  return (
    s &&
    pick(lang)(
      '太阳 ' + s.from + '–' + s.to + ' 点',
      '日当たり ' + s.from + '–' + s.to + '時',
      'Sun ' + s.from + '–' + s.to,
    )
  )
}
