// Fictional homes that fill the public demo's map. Stations are real points; names, rents and rooms are made up.
import { railNet, walkRadiusMeters } from '@iesora/shared'

// Station, kana, Chinese name, line, ward or city, made-up monthly rent for a 20 m² room.
const places = `新宿|しんじゅく|新宿|山手線|新宿区|89
渋谷|しぶや|涩谷|山手線|涩谷区|97
新大久保|しんおおくぼ|新大久保|山手線|新宿区|76
東中野|ひがしなかの|东中野|中央線|中野区|74
落合|おちあい|落合|東西線|新宿区|72
江古田|えこだ|江古田|西武池袋線|练马区|59
東長崎|ひがしながさき|东长崎|西武池袋線|丰岛区|61
椎名町|しいなまち|椎名町|西武池袋線|丰岛区|63
大塚|おおつか|大塚|山手線|丰岛区|72
巣鴨|すがも|巢鸭|山手線|丰岛区|73
駒込|こまごめ|驹込|山手線|丰岛区|74
王子|おうじ|王子|京浜東北線|北区|66
赤羽|あかばね|赤羽|京浜東北線|北区|67
十条|じゅうじょう|十条|埼京線|北区|63
板橋|いたばし|板桥|埼京線|板桥区|68
大山|おおやま|大山|東武東上線|板桥区|63
成増|なります|成增|東武東上線|板桥区|56
ときわ台|ときわだい|常盘台|東武東上線|板桥区|58
日暮里|にっぽり|日暮里|山手線|荒川区|72
田端|たばた|田端|山手線|北区|70
町屋|まちや|町屋|千代田線|荒川区|65
北千住|きたせんじゅ|北千住|千代田線|足立区|67
綾瀬|あやせ|绫濑|千代田線|足立区|58
上野|うえの|上野|山手線|台东区|81
浅草|あさくさ|浅草|銀座線|台东区|78
錦糸町|きんしちょう|锦糸町|総武線|墨田区|78
両国|りょうごく|两国|総武線|墨田区|77
亀戸|かめいど|龟户|総武線|江东区|72
門前仲町|もんぜんなかちょう|门前仲町|東西線|江东区|84
東陽町|とうようちょう|东阳町|東西線|江东区|77
西葛西|にしかさい|西葛西|東西線|江户川区|66
小岩|こいわ|小岩|総武線|江户川区|58
新小岩|しんこいわ|新小岩|総武線|葛饰区|61
金町|かなまち|金町|常磐線|葛饰区|57
三軒茶屋|さんげんぢゃや|三轩茶屋|田園都市線|世田谷区|82
駒沢大学|こまざわだいがく|驹泽大学|田園都市線|世田谷区|78
下北沢|しもきたざわ|下北泽|小田急線|世田谷区|81
経堂|きょうどう|经堂|小田急線|世田谷区|70
明大前|めいだいまえ|明大前|京王線|世田谷区|71
笹塚|ささづか|笹塚|京王線|涩谷区|78
自由が丘|じゆうがおか|自由之丘|東横線|目黑区|82
学芸大学|がくげいだいがく|学艺大学|東横線|目黑区|82
目黒|めぐろ|目黑|山手線|品川区|92
五反田|ごたんだ|五反田|山手線|品川区|89
大井町|おおいまち|大井町|京浜東北線|品川区|80
大森|おおもり|大森|京浜東北線|大田区|73
蒲田|かまた|蒲田|京浜東北線|大田区|68
品川|しながわ|品川|山手線|港区|96
荻窪|おぎくぼ|荻洼|中央線|杉并区|71
阿佐ケ谷|あさがや|阿佐谷|中央線|杉并区|69
西荻窪|にしおぎくぼ|西荻洼|中央線|杉并区|67
吉祥寺|きちじょうじ|吉祥寺|中央線|武藏野市|75
三鷹|みたか|三鹰|中央線|三鹰市|68
武蔵小金井|むさしこがねい|武藏小金井|中央線|小金井市|58
国分寺|こくぶんじ|国分寺|中央線|国分寺市|58
立川|たちかわ|立川|中央線|立川市|62
八王子|はちおうじ|八王子|中央線|八王子市|48
調布|ちょうふ|调布|京王線|调布市|62
府中|ふちゅう|府中|京王線|府中市|59
神保町|じんぼうちょう|神保町|半蔵門線|千代田区|93
飯田橋|いいだばし|饭田桥|総武線|千代田区|93
後楽園|こうらくえん|后乐园|丸ノ内線|文京区|87
千駄木|せんだぎ|千驮木|千代田線|文京区|78`
  .split('\n')
  .map((row) => row.split('|') as [string, string, string, string, string, string])

const first = '晴川 云栖 竹影 松风 花见 青藤 星野 浅夏 白露 橘色 森下 雨前 南窗 微光 夕颜 鹿鸣'.split(' ')
const last = '公寓 小馆 之家 庭院 寓所 小筑 居 舍 楼 别馆 新居 花园 雅苑 里 台 轩 小屋 公馆 邸'.split(' ')
const rooms = [
  ['1K', 1],
  ['1R', 0.86],
  ['1DK', 1.3],
  ['1K', 1.14],
] as const

export type MoreHome = ReturnType<typeof moreHomes>['homes'][number]
/** Four made-up homes around each station. The same list every time, so shared links keep working. */
export function moreHomes(startAt: number) {
  const stops = railNet().stops
  const stations = places.map(([nameJa, nameKana, nameZh, line, city]) => {
    const stop = stops.find((s) => s.ja === nameJa)
    if (!stop) throw Error('Unknown station ' + nameJa)
    return { nameJa, nameKana, nameZh, alias: stop.en, line, city, lat: stop.lat, lng: stop.lng }
  })
  const homes = Array.from({ length: stations.length * rooms.length }, (_, n) => {
    const at = n % stations.length,
      round = Math.floor(n / stations.length)
    const place = stations[at]!
    const i = startAt + n
    const [layout, scale] = rooms[(round + at) % rooms.length]!
    const walkMin = 2 + ((at * 5 + round * 4) % 13)
    const sizeSqm = Math.round((20 * scale + ((at * 7 + round * 3) % 9) * 0.4) * 10) / 10
    const base = Number(places[at]![5]) * 1000
    const rent =
      Math.round((base * (0.45 + (0.55 * sizeSqm) / 20) - walkMin * 450 + ((i * 37) % 7) * 500) / 1000) *
      1000
    const angle = ((at * 47 + round * 97) % 360) * (Math.PI / 180),
      km = walkRadiusMeters(walkMin - 0.4) / 1000
    return {
      i,
      place,
      station: at,
      title: first[n % first.length]! + last[(n + Math.floor(n / first.length)) % last.length]!,
      layout,
      walkMin,
      sizeSqm,
      rent,
      mgmtFee: 2000 + ((i * 3) % 6) * 1000,
      builtYear: 2003 + ((i * 11) % 22),
      lat: Number((place.lat + (Math.cos(angle) * km) / 111.2).toFixed(5)),
      lng: Number((place.lng + (Math.sin(angle) * km) / 90.4).toFixed(5)),
    }
  })
  return { stations, homes }
}
