import { lineColor } from '@iesora/shared'
import { brands, type Kind } from './brands'
import type { Trio } from './words'

/** Letters stations use for each line, and who runs it. */
const marks: Record<string, string> = {
  山手線: 'JY JR',
  京浜東北線: 'JK JR',
  中央線快速: 'JC JR',
  '中央・総武線各駅停車': 'JB JR',
  埼京線: 'JA JR',
  常磐線: 'JJ JR',
  京葉線: 'JE JR',
  南武線: 'JN JR',
  武蔵野線: 'JM JR',
  青梅線: 'JC JR',
  五日市線: 'JC JR',
  相模線: 'JR JR',
  八高線: 'JR JR',
  りんかい線: 'R rinkai',
  ゆりかもめ: 'U yurikamome',
  東京メトロ銀座線: 'G metro',
  東京メトロ丸ノ内線: 'M metro',
  東京メトロ日比谷線: 'H metro',
  東京メトロ東西線: 'T metro',
  東京メトロ千代田線: 'C metro',
  東京メトロ有楽町線: 'Y metro',
  東京メトロ半蔵門線: 'Z metro',
  東京メトロ南北線: 'N metro',
  東京メトロ副都心線: 'F metro',
  都営地下鉄浅草線: 'A toei',
  都営地下鉄三田線: 'I toei',
  都営地下鉄新宿線: 'S toei',
  都営地下鉄大江戸線: 'E toei',
  '日暮里・舎人ライナー': 'NT toei',
  東急東横線: 'TY tokyu',
  東急田園都市線: 'DT tokyu',
  東急目黒線: 'MG tokyu',
  東急大井町線: 'OM tokyu',
  東急池上線: 'IK tokyu',
  東急多摩川線: 'TM tokyu',
  東急世田谷線: 'SG tokyu',
  東急新横浜線: 'SH tokyu',
  東急こどもの国線: 'KD tokyu',
  小田急小田原線: 'OH odakyu',
  小田急多摩線: 'OT odakyu',
  小田急江ノ島線: 'OE odakyu',
  京王線: 'KO keio',
  京王新線: 'KO keio',
  京王相模原線: 'KO keio',
  京王高尾線: 'KO keio',
  京王動物園線: 'KO keio',
  京王競馬場線: 'KO keio',
  京王井の頭線: 'IN keio',
  西武新宿線: 'SS seibu',
  西武拝島線: 'SS seibu',
  西武池袋線: 'SI seibu',
  西武有楽町線: 'SI seibu',
  西武豊島線: 'SI seibu',
  西武狭山線: 'SI seibu',
  西武国分寺線: 'SK seibu',
  西武西武園線: 'SK seibu',
  西武多摩湖線: 'ST seibu',
  西武多摩川線: 'SW seibu',
  西武山口線: 'SY seibu',
  東武東上線: 'TJ tobu',
  東武伊勢崎線: 'TS tobu',
  東武亀戸線: 'TS tobu',
  東武大師線: 'TS tobu',
  京成本線: 'KS keisei',
  京成押上線: 'KS keisei',
  京成金町線: 'KS keisei',
  京成松戸線: 'KS keisei',
  京急本線: 'KK keikyu',
  京急空港線: 'KK keikyu',
  京急大師線: 'KK keikyu',
  つくばエクスプレス: 'TX tx',
  東京モノレール羽田空港線: 'MO monorail',
  多摩モノレール: 'TT tama',
  埼玉高速鉄道線: 'SR saitama',
  北総鉄道北総線: 'HS hokuso',
  横浜市営地下鉄ブルーライン: 'B yokohama',
  横浜市営地下鉄グリーンライン: 'G yokohama',
  流鉄流山線: 'RN ryutetsu',
}
export const codeOf = (line: string) => marks[line]?.split(' ')[0] ?? ''
export const ownerOf = (line: string) => marks[line]?.split(' ')[1] ?? ''
const face = "font-family=\"'Avenir Next','Helvetica Neue','Hiragino Sans','PingFang SC',Arial,sans-serif\""
const letters = (s: string, x: number, y: number, size: number, fill: string, more = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="${fill}" ${face} ${more}>${s}</text>`
const wrap = (inside: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="96" height="96">${inside}</svg>`

/** A line's own symbol: a ring for subways, a rounded square for the railways. */
export function lineSign(line: string) {
  const colour = lineColor(line),
    code = codeOf(line),
    round = /metro|toei|yokohama/.test(ownerOf(line))
  const size = code.length > 1 ? 19 : 26
  return wrap(
    (round
      ? `<circle cx="24" cy="24" r="23" fill="#fff"/><circle cx="24" cy="24" r="18.5" fill="#fff" stroke="${colour}" stroke-width="7"/>`
      : `<rect x="1" y="1" width="46" height="46" rx="11" fill="#fff"/><rect x="5" y="5" width="38" height="38" rx="7" fill="#fff" stroke="${colour}" stroke-width="6"/>`) +
      letters(code || '●', 24, 24.5, code ? size : 20, code ? '#1b1f2a' : colour),
  )
}
const owners: Record<string, [ground: string, sign: string, size: number]> = {
  tokyu: ['#e60012', '東急', 17],
  odakyu: ['#0068b7', '小田急', 13],
  keio: ['#c9006b', 'KEIO', 15],
  seibu: ['#00458c', '西武', 17],
  tobu: ['#0f378e', 'TOBU', 14],
  keisei: ['#0a4a9b', 'K', 27],
  keikyu: ['#d7003a', 'KEIKYU', 10.5],
  tx: ['#1c2c84', 'TX', 21],
  rinkai: ['#00498c', 'R', 27],
  yurikamome: ['#1a7dc4', 'U', 27],
  monorail: ['#203a8f', 'MO', 20],
  tama: ['#e8661a', 'TT', 21],
  saitama: ['#2b3a90', 'SR', 21],
  hokuso: ['#0093d0', 'HS', 20],
  yokohama: ['#0b5fa8', '横浜', 16],
  ryutetsu: ['#d9861a', '流鉄', 16],
}
export function ownerSign(owner: string) {
  if (owner === 'JR')
    return wrap(
      `<rect x="1" y="1" width="46" height="46" rx="11" fill="#fff"/><rect x="3" y="3" width="42" height="42" rx="9" fill="#fff" stroke="#008803" stroke-width="2"/><g fill="none" stroke="#008803" stroke-width="5.4" stroke-linejoin="round"><path d="M10 31h7q4 0 4-4V15"/><path d="M21 35V17.5h12.5q5 0 5 5t-5 5H26l13 7.5"/></g>`,
    )
  if (owner === 'metro')
    return wrap(
      '<circle cx="24" cy="24" r="23" fill="#fff"/><circle cx="24" cy="24" r="21" fill="#149dd3"/><path d="M11 33V19q0-6 5-6 4 0 8 9 4-9 8-9 5 0 5 6v14h-5.6V22.5L26 33h-4l-5.4-10.5V33z" fill="#fff"/>',
    )
  if (owner === 'toei')
    return wrap(
      '<rect x="1" y="1" width="46" height="46" rx="11" fill="#fff"/><path d="M24 42c1-8 .8-11 .3-15 3 5 8 7 13 5 5-2 6.5-7 5-12C40 12 31 8 24.7 8q-.7 5-.7 9-.2-4-.7-9C17 8 8 12 5.7 20c-1.5 5 0 10 5 12 5 2 10 0 13-5-.5 4-1 7-1 15z" fill="#009f40"/>',
    )
  const [ground, sign, size] = owners[owner] ?? ['#5b6880', '駅', 22]
  return wrap(
    `<rect x="1" y="1" width="46" height="46" rx="11" fill="#fff"/><rect x="3" y="3" width="42" height="42" rx="9" fill="${ground}"/>` +
      letters(sign, 24, 24.5, size, '#fff'),
  )
}
export const ownerName: Record<string, Trio> = {
  JR: ['JR', 'JR', 'JR'],
  metro: ['东京地铁', '東京メトロ', 'Tokyo Metro'],
  toei: ['都营', '都営', 'Toei'],
}

/** Name, ground colour and drawing of each kind of place. */
export const kindLook: Record<Kind | 'station', [name: Trio, colour: string, glyph: string]> = {
  station: [
    ['车站', '駅', 'Stations'],
    '#14213a',
    '<rect x="15" y="11" width="18" height="21" rx="5"/><path d="M15 22h18M19 37l3-5M29 37l-3-5"/>',
  ],
  store: [
    ['便利店', 'コンビニ', 'Convenience'],
    '#0a8f5b',
    '<path d="M12 20h24l-2-8H14zM14 20v16h20V20M21 36v-9h6v9"/>',
  ],
  market: [
    ['超市', 'スーパー', 'Supermarkets'],
    '#e2571e',
    '<path d="M10 12h4l4 17h14l4-12H16"/><circle cx="20" cy="35" r="1.8"/><circle cx="31" cy="35" r="1.8"/>',
  ],
  drug: [
    ['药妆店', '薬局・ドラッグ', 'Drugstores'],
    '#d6336c',
    '<rect x="10" y="18" width="28" height="12" rx="6" transform="rotate(-40 24 24)"/><path d="M20 19l8 10"/>',
  ],
  gym: [['健身房', 'ジム', 'Gyms'], '#6741d9', '<path d="M18 24h12M15 16v16M10 20v8M33 16v16M38 20v8"/>'],
  hospital: [['医院', '病院', 'Hospitals'], '#e03131', '<path d="M24 13v22M13 24h22" stroke-width="7"/>'],
  clinic: [
    ['诊所牙科', 'クリニック・歯科', 'Clinics'],
    '#1098ad',
    '<path d="M16 11v8a7 7 0 0014 0v-8M23 26v4a6 6 0 0012 0v-3"/><circle cx="35" cy="24" r="2.5"/>',
  ],
  park: [['公园', '公園', 'Parks'], '#2f9e44', '<path d="M24 10l9 12h-5l7 9H13l7-9h-5zM24 31v7"/>'],
  post: [
    ['邮局', '郵便局', 'Post offices'],
    '#d9230f',
    '<path d="M14 14h20M14 21h20M24 21v15" stroke-width="4"/>',
  ],
  bank: [
    ['银行', '銀行', 'Banks'],
    '#1c4fa0',
    '<path d="M11 19l13-8 13 8zM15 23v9M24 23v9M33 23v9M11 36h26"/>',
  ],
  police: [
    ['派出所', '交番・警察', 'Police'],
    '#1b2f6b',
    '<path d="M24 10l11 4v9q0 10-11 15-11-5-11-15v-9z"/><path d="M19 24l4 4 7-8"/>',
  ],
  cafe: [
    ['咖啡', 'カフェ', 'Cafes'],
    '#8a5a33',
    '<path d="M13 18h18v10a7 7 0 01-7 7h-4a7 7 0 01-7-7zM31 20h3a4 4 0 010 8h-3M19 9v4M25 9v4"/>',
  ],
  food: [
    ['快餐', 'ファストフード', 'Fast food'],
    '#f08c00',
    '<path d="M18 10v9a4 4 0 01-8 0v-9M14 10v28M34 10q-6 3-6 13h6zM34 23v15"/>',
  ],
  goods: [
    ['百元店商场', '100円・商業施設', 'Shops'],
    '#c2255c',
    '<path d="M12 18h24l2 19H10zM18 18v-2a6 6 0 0112 0v2"/>',
  ],
  library: [
    ['图书馆', '図書館', 'Libraries'],
    '#7a5195',
    '<path d="M24 16q-5-4-13-3v20q8-1 13 3 5-4 13-3V13q-8-1-13 3zM24 16v20"/>',
  ],
  bath: [
    ['澡堂', '銭湯', 'Baths'],
    '#0c7bb3',
    '<path d="M11 28q0 9 13 9t13-9M17 26q-3-4 0-7t0-7M24 26q-3-4 0-7t0-7M31 26q-3-4 0-7t0-7"/>',
  ],
  laundry: [
    ['洗衣', 'ランドリー', 'Laundry'],
    '#3b7dd8',
    '<rect x="12" y="10" width="24" height="28" rx="3"/><circle cx="24" cy="26" r="7"/><path d="M17 15h3"/>',
  ],
  school: [
    ['学校', '学校', 'Schools'],
    '#5c7c2f',
    '<path d="M8 19l16-8 16 8-16 8zM15 23v9q9 6 18 0v-9M40 19v9"/>',
  ],
  nursery: [
    ['幼儿园', '保育園・幼稚園', 'Nurseries'],
    '#e8a100',
    '<circle cx="24" cy="24" r="12"/><path d="M19 22v1M29 22v1M19 28q5 4 10 0"/>',
  ],
}
export function kindSign(kind: Kind | 'station') {
  const [, colour, glyph] = kindLook[kind]
  return wrap(
    `<circle cx="24" cy="24" r="23" fill="#fff"/><circle cx="24" cy="24" r="21" fill="${colour}"/><g transform="translate(24 24) scale(.82) translate(-24 -24)" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>`,
  )
}
export function brandSign(i: number) {
  const { ground, ink, sign } = brands[i]!
  const h = 42 / ground.length
  const wide = [...sign].reduce(
    (a, c) => a + (c.charCodeAt(0) > 255 ? 1 : /[MWm]/.test(c) ? 0.82 : 0.62),
    0,
  )
  const size = Math.min(30, 37 / wide)
  return wrap(
    `<clipPath id="r"><rect x="3" y="3" width="42" height="42" rx="10"/></clipPath><rect x="1" y="1" width="46" height="46" rx="12" fill="#fff"/><g clip-path="url(#r)">${ground.map((c, n) => `<rect x="3" y="${3 + n * h}" width="42" height="${h + 0.5}" fill="${c}"/>`).join('')}</g><rect x="3" y="3" width="42" height="42" rx="10" fill="none" stroke="#0002"/>` +
      letters(sign, 24, 24.6, size, ink),
  )
}
export const signOf = (kind: Kind | 'station', brand: number) =>
  brand ? brandSign(brand - 1) : kindSign(kind)
const urls = new Map<string, string>()
export function signUrl(svg: string) {
  let u = urls.get(svg)
  if (!u) urls.set(svg, (u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)))
  return u
}
const pictures = new Map<string, HTMLImageElement>()
/** The sign as a picture for a canvas. Until it has loaded there is nothing, and `ready` is called once. */
export function signImage(key: string, svg: () => string, ready: () => void) {
  let p = pictures.get(key)
  if (!p) {
    p = new Image()
    p.src = signUrl(svg())
    pictures.set(key, p)
    p.addEventListener('load', ready, { once: true })
  }
  return p.complete && p.naturalWidth ? p : undefined
}
