import type { Lang } from './domain.js'
import { lineName } from './lineColors.js'
import { foldText } from './placeNames.js'
import type { Build, Face, Extra, View } from './cityStock.js'
export const nears = ['sea', 'river', 'park', 'campus', 'hospital', 'store', 'market'] as const
export const calms = ['rail', 'road'] as const
export type Near = (typeof nears)[number]
export type Calm = (typeof calms)[number]
export type Changes = 0 | 1 | 2 | 3
export const distances: Partial<Record<Near, number>> = {
  sea: 1000,
  river: 400,
  park: 400,
  campus: 800,
  hospital: 800,
}
export const quiet: Record<Calm, number> = { rail: 100, road: 80 }
export type Trio = readonly [zh: string, ja: string, en: string]
export const say = (t: Trio, lang: Lang) => t[lang === 'zh' ? 0 : lang === 'ja' ? 1 : 2]
export const buildName: Record<Build, Trio> = {
  wood: ['木造', '木造', 'Wood'],
  light: ['轻钢', '軽量鉄骨', 'Light steel'],
  steel: ['重钢', '重量鉄骨', 'Steel'],
  rc: ['钢筋混凝土', '鉄筋コンクリート', 'Concrete'],
  src: ['钢骨混凝土', '鉄骨鉄筋コンクリート', 'Steel + concrete'],
}
export const buildNote: Record<Build, Trio> = {
  wood: ['便宜，隔音弱', '安い・音は響く', 'Cheap, thin walls'],
  light: ['两三层公寓常见', '2〜3階建てに多い', 'Low-rise blocks'],
  steel: ['中层，结实', '中層・丈夫', 'Mid-rise, solid'],
  rc: ['隔音好，抗震', '遮音・耐震', 'Quiet, quake-proof'],
  src: ['高层塔楼', '高層マンション', 'Towers'],
}
export const faceName: Record<Face, Trio> = {
  N: ['北', '北', 'N'],
  NE: ['东北', '北東', 'NE'],
  E: ['东', '東', 'E'],
  SE: ['东南', '南東', 'SE'],
  S: ['南', '南', 'S'],
  SW: ['西南', '南西', 'SW'],
  W: ['西', '西', 'W'],
  NW: ['西北', '北西', 'NW'],
}
export const viewName: Record<View, Trio> = {
  sea: ['海', '海', 'Sea'],
  river: ['河', '川', 'River'],
  park: ['公园绿地', '公園の緑', 'Park'],
  tower: ['东京塔', '東京タワー', 'Tokyo Tower'],
  skytree: ['晴空塔', 'スカイツリー', 'Skytree'],
  fuji: ['富士山', '富士山', 'Mt Fuji'],
}
export const nearName: Record<Near, Trio> = {
  sea: ['海边', '海辺', 'Seaside'],
  river: ['河边', '川沿い', 'Riverside'],
  park: ['公园', '公園', 'Park'],
  campus: ['大学', '大学', 'University'],
  hospital: ['医院', '病院', 'Hospital'],
  store: ['便利店', 'コンビニ', 'Convenience store'],
  market: ['超市', 'スーパー', 'Supermarket'],
}
export const calmName: Record<Calm, Trio> = {
  rail: ['听不到电车', '線路から離れる', 'Away from trains'],
  road: ['不靠大马路', '大通りから離れる', 'Off main roads'],
}
export const extraName: Record<Extra, Trio> = {
  bath: ['独立卫浴', 'バストイレ別', 'Separate bath'],
  balcony: ['阳台', 'バルコニー', 'Balcony'],
  pets: ['可养宠物', 'ペット可', 'Pets OK'],
  lift: ['电梯', 'エレベーター', 'Lift'],
  aircon: ['空调', 'エアコン', 'Air con'],
  autolock: ['自动门锁', 'オートロック', 'Auto-lock'],
  net: ['免费网络', 'ネット無料', 'Free Wi-Fi'],
  nokey: ['免礼金', '礼金なし', 'No key money'],
  furnished: ['带家具', '家具付き', 'Furnished'],
  store: ['便利店', 'コンビニ近く', 'Store nearby'],
  market: ['超市', 'スーパー近く', 'Market nearby'],
  bike: ['自行车停放', '駐輪場', 'Bike parking'],
}
export const changesName: Record<Changes, Trio> = {
  0: ['直达', '直通', 'Direct'],
  1: ['换 1 次', '乗換1回', '1 change'],
  2: ['换 2 次', '乗換2回', '2 changes'],
  3: ['不限', '指定なし', 'Any'],
}
export const hans = (s: string) => s.replace(/[\u4e00-\u9fff]/g, (c) => foldText(c))
const lineEnglish: Record<string, string> = Object.fromEntries(
  '山手線:Yamanote|中央線快速:Chuo Rapid|中央・総武線各駅停車:Chuo-Sobu|京浜東北線:Keihin-Tohoku|埼京線:Saikyo|りんかい線:Rinkai|ゆりかもめ:Yurikamome|東京メトロ銀座線:Ginza|東京メトロ丸ノ内線:Marunouchi|東京メトロ日比谷線:Hibiya|東京メトロ東西線:Tozai|東京メトロ千代田線:Chiyoda|東京メトロ有楽町線:Yurakucho|東京メトロ半蔵門線:Hanzomon|東京メトロ南北線:Namboku|東京メトロ副都心線:Fukutoshin|都営地下鉄浅草線:Asakusa|都営地下鉄三田線:Mita|都営地下鉄新宿線:Toei Shinjuku|都営地下鉄大江戸線:Oedo|京王線:Keio|京王新線:Keio New|京王井の頭線:Keio Inokashira|京王相模原線:Keio Sagamihara|小田急小田原線:Odakyu Odawara|小田急多摩線:Odakyu Tama|東急東横線:Toyoko|東急田園都市線:Den-en-toshi|東急目黒線:Meguro|東急大井町線:Oimachi|東急池上線:Ikegami|東急多摩川線:Tokyu Tamagawa|東急世田谷線:Setagaya|西武新宿線:Seibu Shinjuku|西武池袋線:Seibu Ikebukuro|東武東上線:Tobu Tojo|東武伊勢崎線:Tobu Skytree|京成本線:Keisei|京成押上線:Keisei Oshiage|京急本線:Keikyu|京急空港線:Keikyu Airport|東京モノレール羽田空港線:Tokyo Monorail|つくばエクスプレス:Tsukuba Express|日暮里・舎人ライナー:Nippori-Toneri|多摩モノレール:Tama Monorail|京葉線:Keiyo|武蔵野線:Musashino|南武線:Nambu|常磐線:Joban|青梅線:Ome|埼玉高速鉄道線:Saitama Railway'
    .split('|')
    .map((p) => p.split(':') as [string, string]),
)
export const routeLineName = (name: string, lang: Lang) => {
  return lang === 'en'
    ? (lineEnglish[name] ?? lineName(name))
    : lang === 'zh'
      ? hans(lineName(name))
      : lineName(name)
}

export type Spot = { name: Trio; lat: number; lng: number; words: string; kind: 'mark' | 'school' }
const mark = (zh: string, ja: string, en: string, lat: number, lng: number, words = ''): Spot => ({
  name: [zh, ja, en],
  lat,
  lng,
  words,
  kind: 'mark',
})
export const landmarks: Spot[] = [
  mark('大手町·丸之内', '大手町・丸の内', 'Otemachi / Marunouchi', 35.6848, 139.7645, '东京站 金融街 办公'),
  mark('西新宿办公区', '西新宿オフィス街', 'West Shinjuku offices', 35.6905, 139.6925, '都厅'),
  mark('涩谷十字路口', '渋谷スクランブル', 'Shibuya Crossing', 35.6595, 139.7005, ''),
  mark('六本木之丘', '六本木ヒルズ', 'Roppongi Hills', 35.6604, 139.7292, '六本木'),
  mark('秋叶原电器街', '秋葉原電気街', 'Akihabara', 35.6997, 139.7715, ''),
  mark('银座', '銀座', 'Ginza', 35.6717, 139.765, ''),
  mark('台场', 'お台場', 'Odaiba', 35.6271, 139.7766, '海滨'),
  mark('羽田机场', '羽田空港', 'Haneda Airport', 35.5494, 139.7798, '飞机 airport'),
  mark(
    '品川入管局',
    '東京出入国在留管理局',
    'Immigration Bureau',
    35.6309,
    139.7514,
    '签证 visa 在留 入国管理',
  ),
  mark('上野公园', '上野公園', 'Ueno Park', 35.7148, 139.7734, '樱花 博物馆'),
  mark('浅草寺', '浅草寺', 'Senso-ji', 35.7148, 139.7967, '雷门'),
  mark('东京塔', '東京タワー', 'Tokyo Tower', 35.6586, 139.7454, ''),
  mark('晴空塔', '東京スカイツリー', 'Tokyo Skytree', 35.7101, 139.8107, ''),
  mark('下北泽', '下北沢', 'Shimokitazawa', 35.6614, 139.6681, 'live 二手店'),
  mark('吉祥寺·井之头公园', '吉祥寺・井の頭公園', 'Kichijoji', 35.7003, 139.5746, ''),
  mark('东京迪士尼', '東京ディズニーランド', 'Tokyo Disneyland', 35.6329, 139.8804, 'disney 舞浜'),
  mark('丰洲', '豊洲', 'Toyosu', 35.6549, 139.7966, '市场'),
  mark('中野百老汇', '中野ブロードウェイ', 'Nakano Broadway', 35.7093, 139.6657, ''),
]

export const areaEnglish =
  'Tokorozawa Kodaira Nishitokyo Tachikawa Mitaka Niiza Higashimurayama Musashino Kokubunji Koganei Higashikurume Higashiyamato Kiyose Kunitachi Fuchu Chofu Hino Tama Inagi Machida Nerima Suginami Asaka Wako Setagaya Komae Kawaguchi Itabashi Kita Shinjuku Nakano Toshima Shinagawa Meguro Shibuya Ota Kawasaki Adachi Sumida Bunkyo Arakawa Taito Chiyoda Koto Minato Chuo Edogawa Matsudo Katsushika Urayasu Ichikawa'.split(
    ' ',
  )
