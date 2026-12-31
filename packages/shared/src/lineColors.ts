import type { RailTrip } from './rail.js'
import { railStop } from './find.js'

/** Colours the railways themselves use on their maps. Lines not listed get a quiet grey. */
const colours: Record<string, string> = {
  山手線: '#8dc21f',
  京浜東北線: '#00a7db',
  中央線快速: '#f15a22',
  '中央・総武線各駅停車': '#f2c400',
  埼京線: '#00a27a',
  常磐線: '#00a583',
  京葉線: '#c9252f',
  りんかい線: '#00498c',
  南武線: '#f2c400',
  武蔵野線: '#f15a22',
  青梅線: '#f15a22',
  ゆりかもめ: '#27404e',
  東京メトロ銀座線: '#ff9500',
  東京メトロ丸ノ内線: '#f62e36',
  東京メトロ日比谷線: '#9caeb7',
  東京メトロ東西線: '#009bbf',
  東京メトロ千代田線: '#00a650',
  東京メトロ有楽町線: '#c1a470',
  東京メトロ半蔵門線: '#8f76d6',
  東京メトロ南北線: '#00ac9b',
  東京メトロ副都心線: '#9c5e31',
  都営地下鉄浅草線: '#ec6e65',
  都営地下鉄三田線: '#006ab8',
  都営地下鉄新宿線: '#6cbb5a',
  都営地下鉄大江戸線: '#ce045b',
  東急東横線: '#da0442',
  東急田園都市線: '#20a288',
  東急目黒線: '#009cd2',
  東急大井町線: '#f18c43',
  東急池上線: '#ee86a7',
  東急多摩川線: '#ae0378',
  東急世田谷線: '#fcc70d',
  小田急小田原線: '#2288cc',
  小田急多摩線: '#2288cc',
  小田急江ノ島線: '#2288cc',
  京王線: '#dd0077',
  京王新線: '#dd0077',
  京王相模原線: '#dd0077',
  京王井の頭線: '#3a5fae',
  西武新宿線: '#00a0e9',
  西武池袋線: '#f37e1f',
  西武有楽町線: '#f37e1f',
  東武東上線: '#004098',
  東武伊勢崎線: '#0f6cc3',
  京成本線: '#005aaa',
  京成押上線: '#005aaa',
  京急本線: '#00a0d8',
  つくばエクスプレス: '#2e3192',
  多摩モノレール: '#f07f23',
  '日暮里・舎人ライナー': '#d142a4',
  京急空港線: '#00a0d8',
  京急大師線: '#00a0d8',
  西武拝島線: '#00a0e9',
  西武国分寺線: '#22ac38',
  西武西武園線: '#22ac38',
  西武多摩湖線: '#f5a200',
  西武多摩川線: '#f37e1f',
  西武狭山線: '#f37e1f',
  西武山口線: '#ef454a',
  西武豊島線: '#f37e1f',
  京成金町線: '#005aaa',
  京成松戸線: '#ef59a1',
  東武亀戸線: '#0f6cc3',
  東武大師線: '#0f6cc3',
  東急新横浜線: '#8d2f8e',
  東急こどもの国線: '#0068b7',
  埼玉高速鉄道線: '#345cad',
  東京モノレール羽田空港線: '#3b5bb5',
  北総鉄道北総線: '#00a3dc',
  横浜市営地下鉄ブルーライン: '#0070c0',
  横浜市営地下鉄グリーンライン: '#009b4d',
  京王高尾線: '#dd0077',
  京王動物園線: '#dd0077',
  京王競馬場線: '#dd0077',
  相模線: '#009793',
  八高線: '#a8a39d',
  五日市線: '#f15a22',
  流鉄流山線: '#f7931d',
}
export const lineColor = (name: string) => colours[name] ?? '#8a95a3'
/** The short name people say: 東京メトロ東西線 → 東西線. */
export const lineName = (name: string) =>
  name
    .replace(/^(東京メトロ|都営地下鉄)/, '')
    .replace('中央線快速', '中央線')
    .replace('中央・総武線各駅停車', '総武線')

export type TripPart = { kind: 'walk'; minutes: number } | { kind: 'ride'; minutes: number; line: string }
/** A trip in the order it happens. Riding time is shared between trains by distance. */
export function tripParts(trip: { minutes: number; rail?: RailTrip }): TripPart[] {
  const { rail, minutes } = trip
  if (!rail || !rail.legs.length) return [{ kind: 'walk', minutes }]
  const ride = Math.max(rail.legs.length, minutes - rail.walkMin)
  const far = rail.legs.map(({ from, to }) => {
    const a = railStop(from),
      b = railStop(to)
    return a && b ? Math.max(0.4, Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 90)) : 2
  })
  const all = far.reduce((a, b) => a + b, 0)
  return [
    { kind: 'walk', minutes: rail.walkMin },
    ...rail.legs.map((l, i): TripPart => ({
      kind: 'ride',
      line: l.line,
      minutes: Math.max(1, Math.round((ride * far[i]!) / all)),
    })),
  ]
}
