// Builds packages/shared/src/railData.ts from Wikidata (CC0). Usage: node scripts/rail/build.mjs [cacheDir]
// cacheDir may hold st.json, adj.json and line.json from an earlier run, so the build can be repeated offline.
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
const cache = process.argv[2]
const box = `SERVICE wikibase:box { ?s wdt:P625 ?c . bd:serviceParam wikibase:cornerSouthWest "Point(139.3 35.52)"^^geo:wktLiteral ; wikibase:cornerNorthEast "Point(139.95 35.85)"^^geo:wktLiteral . }`
// Wikidata records JR track names, not the trains people ride, and misses some links.
// These public station orders replace those lines. Everything else comes from the query.
const services = {
  山手線:
    '東京 神田 秋葉原 御徒町 上野 鶯谷 日暮里 西日暮里 田端 駒込 巣鴨 大塚 池袋 目白 高田馬場 新大久保 新宿 代々木 原宿 渋谷 恵比寿 目黒 五反田 大崎 品川 高輪ゲートウェイ 田町 浜松町 新橋 有楽町 東京',
  京浜東北線:
    '赤羽 東十条 王子 上中里 田端 西日暮里 日暮里 鶯谷 上野 御徒町 秋葉原 神田 東京 有楽町 新橋 浜松町 田町 高輪ゲートウェイ 品川 大井町 大森 蒲田 川崎',
  中央線快速:
    '東京 神田 御茶ノ水 四ツ谷 新宿 中野 高円寺 阿佐ケ谷 荻窪 西荻窪 吉祥寺 三鷹 武蔵境 東小金井 武蔵小金井 国分寺 西国分寺 国立 立川 日野 豊田 八王子 西八王子 高尾',
  '中央・総武線各駅停車':
    '三鷹 吉祥寺 西荻窪 荻窪 阿佐ケ谷 高円寺 中野 東中野 大久保 新宿 代々木 千駄ケ谷 信濃町 四ツ谷 市ケ谷 飯田橋 水道橋 御茶ノ水 秋葉原 浅草橋 両国 錦糸町 亀戸 平井 新小岩 小岩 市川',
  埼京線: '赤羽 十条 板橋 池袋 新宿 渋谷 恵比寿 大崎',
  りんかい線: '新木場 東雲 国際展示場 東京テレポート 天王洲アイル 品川シーサイド 大井町 大崎',
  ゆりかもめ:
    '新橋 汐留 竹芝 日の出 芝浦ふ頭 お台場海浜公園 台場 東京国際クルーズターミナル テレコムセンター 青海 東京ビッグサイト 有明 有明テニスの森 市場前 新豊洲 豊洲',
  多摩モノレール:
    '多摩センター 松が谷 大塚・帝京大学 中央大学・明星大学 多摩動物公園 程久保 高幡不動 万願寺 甲州街道 柴崎体育館 立川南 立川北 高松 立飛 泉体育館 砂川七番 玉川上水 桜街道 上北台',
  東武東上線: '池袋 北池袋 下板橋 大山 中板橋 ときわ台 上板橋 東武練馬 下赤塚 成増 和光市',
  京王相模原線:
    '調布 京王多摩川 京王稲田堤 京王よみうりランド 稲城 若葉台 京王永山 京王多摩センター 京王堀之内 南大沢 多摩境 橋本',
  小田急多摩線: '新百合ヶ丘 五月台 栗平 黒川 はるひ野 小田急永山 小田急多摩センター 唐木田',
  青梅線: '立川 西立川 東中神 中神 昭島 拝島',
  常磐線: '上野 日暮里 三河島 南千住 北千住 綾瀬 亀有 金町 松戸',
}
const hubNames = [...new Set(Object.values(services).flatMap((x) => x.split(' ')))].filter(
  (x) => x.length < 6,
)
const queries = {
  hub: `SELECT DISTINCT ?s ?c ?ja ?en WHERE { VALUES ?ja { ${hubNames.map((x) => `"${x}駅"@ja`).join(' ')} } ?s rdfs:label ?ja ; wdt:P625 ?c . OPTIONAL{?s rdfs:label ?en FILTER(lang(?en)='en')} }`,
  gone: `SELECT DISTINCT ?s WHERE { ${box} ?s wdt:P197 [] . ?s wdt:P3999|wdt:P576|wdt:P582 ?end }`,
  st: `SELECT DISTINCT ?s ?c ?ja ?zh ?en WHERE { ${box} ?s wdt:P197 [] . ?s rdfs:label ?ja FILTER(lang(?ja)='ja') OPTIONAL{?s rdfs:label ?zh FILTER(lang(?zh)='zh')} OPTIONAL{?s rdfs:label ?en FILTER(lang(?en)='en')} }`,
  adj: `SELECT DISTINCT ?s ?adj ?line WHERE { ${box} ?s p:P197 ?st . ?st ps:P197 ?adj . OPTIONAL{?st pq:P81 ?line} }`,
  line: `SELECT DISTINCT ?line ?ja ?en WHERE { ${box} ?s wdt:P81 ?line . ?line rdfs:label ?ja FILTER(lang(?ja)='ja') OPTIONAL{?line rdfs:label ?en FILTER(lang(?en)='en')} }`,
}
async function load(name) {
  const file = cache && path.join(cache, name + '.json')
  if (file && existsSync(file)) return JSON.parse(await readFile(file, 'utf8')).results.bindings
  const r = await fetch('https://query.wikidata.org/sparql?query=' + encodeURIComponent(queries[name]), {
    headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'iesora-dev/1.0' },
  })
  if (!r.ok) throw Error(name + ' ' + r.status)
  const body = await r.json()
  if (file) await writeFile(file, JSON.stringify(body))
  return body.results.bindings
}
const [hub, gone, st, adj, line] = await Promise.all(Object.keys(queries).map(load))
const closed = new Set(gone.map((r) => r.s.value))
const stations = new Map(),
  lines = new Map()
for (const r of line) if (!/新幹線|貨物/.test(r.ja.value)) lines.set(r.line.value, r.ja.value)
for (const r of [...hub, ...st]) {
  if (stations.has(r.s.value)) continue
  const [lng, lat] = r.c.value.slice(6, -1).split(' ').map(Number)
  if (closed.has(r.s.value)) continue
  if (lat < 35.52 || lat > 35.85 || lng < 139.28 || lng > 139.95) continue
  if (r.s.value.endsWith('Q117461211')) continue // unrelated place with the same label as Shinjuku Station
  stations.set(r.s.value, {
    ja: r.ja.value
      .replace(/\s*\(.*?\)|（.*?）/g, '')
      .replace(/(駅|停留場|停留所)$/, '')
      .replace(/^(小田急電鉄|京浜急行電鉄|東京モノレール)(?=町田|羽田)/, ''),
    en: (r.en?.value ?? '').replace(/\s*\(.*?\)/g, '').replace(/ (Station|station|Stop)$/, ''),
    lat,
    lng,
  })
}
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111.2, (a.lng - b.lng) * 90.4)
// Large hubs have one entity per operator ("東京メトロ池袋駅"). Fold them into one station.
const same = new Map(),
  list = [...stations]
const operator = /(メトロ|都営|都営地下鉄|電鉄|急行|鉄道|線|JR|東日本|旅客)$/
for (const [id, v] of list) {
  const target = list.find(
    ([other, o]) =>
      other !== id &&
      !same.has(other) &&
      km(v, o) < 0.9 &&
      (o.ja === v.ja || (v.ja.endsWith(o.ja) && operator.test(v.ja.slice(0, -o.ja.length)))),
  )
  if (target) (same.set(id, target[0]), stations.delete(id))
}
const real = (id) => {
  while (same.has(id)) id = same.get(id)
  return id
}
for (const r of adj) {
  r.s.value = real(r.s.value)
  r.adj.value = real(r.adj.value)
}
const edges = new Map(),
  served = new Map()
const add = (id, a, b) => {
  const key = [a, b].sort().join('>')
  if (!edges.has(id)) edges.set(id, new Set())
  edges.get(id).add(key)
  for (const s of [a, b]) (served.get(s) ?? served.set(s, new Set()).get(s)).add(id)
}
const usable = adj.filter(
  (r) =>
    r.s.value !== r.adj.value &&
    stations.has(r.s.value) &&
    stations.has(r.adj.value) &&
    km(stations.get(r.s.value), stations.get(r.adj.value)) < 7,
)
for (const r of usable) if (r.line && lines.has(r.line.value)) add(r.line.value, r.s.value, r.adj.value)
// A statement without a line is kept only when both ends share exactly one known line.
for (const r of usable) {
  if (r.line) continue
  const common = [...(served.get(r.s.value) ?? [])].filter((x) => served.get(r.adj.value)?.has(x))
  if (common.length === 1) add(common[0], r.s.value, r.adj.value)
}
// Drop shortcut edges (express or terminal pairs) when the same line already links both ends in short hops.
for (const set of edges.values())
  for (const key of [...set]) {
    const [a, b] = key.split('>'),
      direct = km(stations.get(a), stations.get(b))
    if (direct < 1.6) continue
    set.delete(key)
    const best = new Map([[a, 0]]),
      todo = [a]
    while (todo.length) {
      const at = todo.shift()
      for (const other of set) {
        const [x, y] = other.split('>'),
          to = x === at ? y : y === at ? x : null
        if (!to) continue
        const d = best.get(at) + km(stations.get(at), stations.get(to))
        if (d < direct * 1.25 && d < (best.get(to) ?? Infinity)) (best.set(to, d), todo.push(to))
      }
    }
    if (!best.has(b)) set.add(key)
  }
const replaced =
  /^(山手線|赤羽線|東北本線|東海道本線|大崎支線|中央本線|総武本線|品鶴線|横浜線|東京臨海高速鉄道りんかい線|ゆりかもめ東京臨海新交通臨海線|多摩都市モノレール線|東武東上本線|京王相模原線|小田急多摩線|青梅線|常磐線|都電荒川線|下河原線|武蔵野競技場線|東武啓志線|京成白鬚線|飛鳥山公園モノレール|都心部・臨海地域地下鉄構想|神奈川臨海鉄道浮島線|越中島支線|小田急向ヶ丘遊園モノレール線)$/
for (const [id, name] of lines) if (replaced.test(name)) edges.delete(id)
const missing = []
for (const [name, order] of Object.entries(services)) {
  const id = 'service:' + name
  lines.set(id, name)
  let last
  for (const label of order.split(' ')) {
    const options = [...stations].filter(
      ([, v]) => v.ja === label || v.ja.replace(/ヶ/g, 'ケ') === label.replace(/ヶ/g, 'ケ'),
    )
    const near = last
      ? options.sort((a, b) => km(a[1], stations.get(last)) - km(b[1], stations.get(last)))
      : options
    if (!near.length || (last && km(near[0][1], stations.get(last)) > 9)) {
      missing.push(name + ':' + label)
      continue
    }
    if (last) add(id, last, near[0][0])
    last = near[0][0]
  }
}
if (missing.length) console.log('missing', missing.join(' '))
served.clear()
for (const [id, set] of edges)
  for (const k of set)
    for (const s of k.split('>')) (served.get(s) ?? served.set(s, new Set()).get(s)).add(id)
const used = [...stations.keys()]
  .filter((k) => served.has(k))
  .sort((a, b) => stations.get(a).lng - stations.get(b).lng)
const at = new Map(used.map((k, i) => [k, i]))
const odd = used.map((k) => stations.get(k).ja).filter((x) => /線|メトロ|電鉄|鉄道/.test(x))
if (odd.length) console.log('check names', odd.join(' '))
const rows = used.map((k) => {
  const s = stations.get(k)
  return [s.ja, s.en, s.lat.toFixed(4), s.lng.toFixed(4)].join('|')
})
const lineRows = [...edges]
  .filter(([, v]) => v.size)
  .map(
    ([id, set]) =>
      lines.get(id) +
      '|' +
      [...set]
        .map((k) =>
          k
            .split('>')
            .map((x) => at.get(x))
            .join('-'),
        )
        .join(','),
  )
await writeFile(
  new URL('../../packages/shared/src/railData.ts', import.meta.url),
  `// Generated by scripts/rail/build.mjs from Wikidata (CC0 1.0). Do not edit by hand.\nexport const railStations =\n  ${JSON.stringify(rows.join('\n'))}\nexport const railLines =\n  ${JSON.stringify(lineRows.join('\n'))}\n`,
)
console.log(
  'stations',
  rows.length,
  'lines',
  lineRows.length,
  'edges',
  [...edges.values()].reduce((n, s) => n + s.size, 0),
)
