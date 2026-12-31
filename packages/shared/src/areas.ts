import type { Lang, School } from './domain.js'
import { yen } from './domain.js'
import { pick } from './finderText.js'
import { railNet, railTrip } from './rail.js'

/** 令和5年住宅・土地統計調査 第121-2表：民営借家（専用住宅）1畳当たり家賃、家賃0円を除く平均。 */
export const rentSource =
  'https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040210057&fileKind=0'
const wards: Record<string, [zh: string, en: string, perJo: number]> = {
  千代田区: ['千代田区', 'Chiyoda', 9627],
  新宿区: ['新宿区', 'Shinjuku', 9043],
  文京区: ['文京区', 'Bunkyo', 7774],
  台東区: ['台东区', 'Taito', 7859],
  墨田区: ['墨田区', 'Sumida', 7142],
  江東区: ['江东区', 'Koto', 7301],
  品川区: ['品川区', 'Shinagawa', 7995],
  目黒区: ['目黑区', 'Meguro', 8254],
  大田区: ['大田区', 'Ota', 6556],
  世田谷区: ['世田谷区', 'Setagaya', 6894],
  渋谷区: ['涩谷区', 'Shibuya', 9072],
  中野区: ['中野区', 'Nakano', 7106],
  杉並区: ['杉并区', 'Suginami', 6757],
  豊島区: ['丰岛区', 'Toshima', 7475],
  北区: ['北区', 'Kita', 6512],
  荒川区: ['荒川区', 'Arakawa', 6471],
  板橋区: ['板桥区', 'Itabashi', 5994],
  練馬区: ['练马区', 'Nerima', 5590],
  足立区: ['足立区', 'Adachi', 5235],
  葛飾区: ['葛饰区', 'Katsushika', 5059],
  江戸川区: ['江户川区', 'Edogawa', 5161],
  八王子市: ['八王子市', 'Hachioji', 4490],
  立川市: ['立川市', 'Tachikawa', 5028],
  武蔵野市: ['武藏野市', 'Musashino', 6591],
  三鷹市: ['三鹰市', 'Mitaka', 5867],
  府中市: ['府中市', 'Fuchu', 5234],
  調布市: ['调布市', 'Chofu', 5599],
  国分寺市: ['国分寺市', 'Kokubunji', 5157],
  市川市: ['市川市', 'Ichikawa', 4677],
  松戸市: ['松户市', 'Matsudo', 3797],
  浦安市: ['浦安市', 'Urayasu', 5531],
  和光市: ['和光市', 'Wako', 5135],
  川崎市中原区: ['川崎市中原区', 'Nakahara, Kawasaki', 6219],
  川崎市高津区: ['川崎市高津区', 'Takatsu, Kawasaki', 5495],
  川崎市多摩区: ['川崎市多摩区', 'Tama, Kawasaki', 4859],
  横浜市港北区: ['横滨市港北区', 'Kohoku, Yokohama', 5576],
}
/** Residential stations to choose from, listed under the municipality they stand in. */
const stations: Record<string, string> = {
  新宿区: '高田馬場 早稲田 西早稲田 新大久保 落合 中井 神楽坂 四ツ谷',
  千代田区: '飯田橋',
  中野区: '東中野 中野 新中野 中野坂上',
  杉並区: '高円寺 阿佐ケ谷 荻窪 西荻窪',
  武蔵野市: '吉祥寺 武蔵境',
  三鷹市: '三鷹',
  国分寺市: '国分寺',
  八王子市: '八王子',
  立川市: '立川',
  府中市: '府中',
  調布市: '調布',
  豊島区: '池袋 大塚 巣鴨 駒込',
  板橋区: '板橋 大山 成増 高島平 志村坂上',
  北区: '赤羽 王子 十条 田端',
  練馬区: '江古田 石神井公園 光が丘 大泉学園',
  荒川区: '日暮里 西日暮里 町屋',
  台東区: '三ノ輪 上野 浅草',
  足立区: '北千住 綾瀬 西新井 竹ノ塚',
  葛飾区: '金町 亀有 新小岩',
  江戸川区: '小岩 葛西 西葛西',
  墨田区: '錦糸町 押上',
  江東区: '門前仲町 木場 東陽町 豊洲',
  文京区: '本郷三丁目 白山 茗荷谷',
  世田谷区: '下北沢 明大前 下高井戸 千歳烏山 経堂 祖師ヶ谷大蔵 三軒茶屋 二子玉川',
  渋谷区: '笹塚 代々木上原',
  目黒区: '中目黒 学芸大学 自由が丘',
  品川区: '五反田 大井町 大崎 武蔵小山 戸越銀座',
  大田区: '蒲田 大森',
  川崎市中原区: '武蔵小杉',
  川崎市高津区: '溝の口',
  川崎市多摩区: '登戸',
  横浜市港北区: '日吉',
  和光市: '和光市',
  市川市: '市川 本八幡',
  松戸市: '松戸',
  浦安市: '浦安',
}
export const areaWishes = ['cheap', 'near', 'lines', 'quiet'] as const
export type AreaWish = (typeof areaWishes)[number]
export type AreaAnswer = { school: School; rentMax: number; tripMax: number; wish: AreaWish }
export type AreaPick = {
  name: string
  ward: string
  lat: number
  lng: number
  minutes: number
  transfers: number
  lines: number
  /** An eight-mat room at the municipality's average, to the nearest thousand yen. */
  rent: number
  overBudget: boolean
  overTime: boolean
}
export const ROOM_JO = 8
/**
 * Small homes cost more per mat than the municipal average, which includes family homes.
 * 第120表, private rentals in the 23 wards: 6–11.9 mats against all sizes, from the binned counts.
 */
const SMALL_HOME = 1.18
export function areaPlaces(): { name: string; ward: string; lat: number; lng: number; lines: number }[] {
  const { stops, links } = railNet()
  return Object.entries(stations).flatMap(([ward, names]) =>
    names.split(' ').flatMap((name) => {
      const i = stops.findIndex((s) => s.ja === name)
      const s = stops[i]
      return s
        ? [{ name, ward, lat: s.lat, lng: s.lng, lines: new Set(links[i]!.map((l) => l.line)).size }]
        : []
    }),
  )
}
/** Three areas in three different municipalities, ordered by what the renter cares about most. */
export function pickAreas({ school, rentMax, tripMax, wish }: AreaAnswer): AreaPick[] {
  const score = (a: AreaPick) =>
    a.minutes * (wish === 'near' ? 2 : 1) +
    (a.rent / 1000) * (wish === 'cheap' ? 2.2 : 0.8) +
    a.transfers * 6 +
    (wish === 'lines' ? -9 * Math.min(a.lines, 6) : wish === 'quiet' ? 14 * (a.lines - 1) : 0) +
    (a.overBudget ? 200 + a.rent / 100 : 0) +
    (a.overTime ? 400 + a.minutes * 10 : 0)
  const all = areaPlaces().map((a): AreaPick => {
    const trip = railTrip(a, school)
    const minutes = trip?.minutes ?? 999
    const rent = Math.round((wards[a.ward]![2] * ROOM_JO * SMALL_HOME) / 1000) * 1000
    return {
      ...a,
      minutes,
      transfers: trip?.transfers ?? 0,
      rent,
      overBudget: rent > rentMax,
      overTime: minutes > tripMax,
    }
  })
  const best: AreaPick[] = []
  for (const a of all.sort((x, y) => score(x) - score(y)))
    if (best.length < 3 && a.minutes < 999 && !best.some((b) => b.ward === a.ward)) best.push(a)
  return best
}
export function areaText(a: AreaPick, answer: AreaAnswer, lang: Lang) {
  const l = pick(lang)
  const ward = wards[a.ward]!
  const spare = answer.rentMax - a.rent
  return {
    title: l(a.name + '一带', a.name + '周辺', a.name + ' area'),
    ward: lang === 'zh' ? ward[0] : lang === 'ja' ? a.ward : ward[1],
    rent: l(
      '大约 ' + yen(a.rent) + ' / 月',
      '約' + yen(a.rent) + ' / 月',
      'About ' + yen(a.rent) + ' a month',
    ),
    reasons: [
      a.transfers
        ? l(
            '到校约 ' + a.minutes + ' 分，换 ' + a.transfers + ' 次车',
            '学校まで約' + a.minutes + '分、乗換' + a.transfers + '回',
            'About ' +
              a.minutes +
              ' min to school, ' +
              a.transfers +
              ' transfer' +
              (a.transfers > 1 ? 's' : ''),
          )
        : l(
            '到校约 ' + a.minutes + ' 分，不用换车',
            '学校まで約' + a.minutes + '分、乗換なし',
            'About ' + a.minutes + ' min to school, no transfer',
          ),
      a.overTime &&
        l(
          '比你要的多 ' + (a.minutes - answer.tripMax) + ' 分钟',
          '希望より' + (a.minutes - answer.tripMax) + '分長い',
          a.minutes - answer.tripMax + ' min over your limit',
        ),
      a.overBudget
        ? l(
            '这一区平均超出预算 ' + yen(-spare),
            '予算を平均で' + yen(-spare) + '超えます',
            yen(-spare) + ' over budget on average',
          )
        : l('比预算少 ' + yen(spare), '予算より' + yen(spare) + '安い', yen(spare) + ' under budget'),
      a.lines > 1
        ? l('有 ' + a.lines + ' 条线，去哪都方便', a.lines + '路線が使えます', a.lines + ' train lines')
        : l('只有 1 条线，车站小', '1路線の小さな駅', 'One line, a smaller station'),
    ].filter((x): x is string => !!x),
  }
}
/** Homes within about 1.2 km of the station, keeping the school so commute times stay visible. */
export const areaPatch = (a: AreaPick, answer: AreaAnswer) => ({
  schoolId: answer.school.id,
  stationId: '',
  to: '',
  q: '',
  area: '',
  poly: '',
  rentMax: answer.rentMax,
  tripMax: '',
  box: [a.lat - 0.011, a.lng - 0.0135, a.lat + 0.011, a.lng + 0.0135].map((n) => n.toFixed(5)).join(','),
})
export const wishText = (w: AreaWish, lang: Lang) => {
  const l = pick(lang)
  return {
    cheap: l('房租便宜', '家賃の安さ', 'Lower rent'),
    near: l('离学校近', '学校への近さ', 'Short commute'),
    lines: l('去哪都方便', '路線の多さ', 'Many train lines'),
    quiet: l('车站小、安静些', '小さめの駅', 'A smaller station'),
  }[w]
}
