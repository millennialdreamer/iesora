// Links out to a listing site's own search page. Nothing is fetched or copied from it.
const wards: Record<string, string> = {
  千代田区: '13101',
  中央区: '13102',
  港区: '13103',
  新宿区: '13104',
  文京区: '13105',
  台东区: '13106',
  墨田区: '13107',
  江东区: '13108',
  品川区: '13109',
  目黑区: '13110',
  大田区: '13111',
  世田谷区: '13112',
  涩谷区: '13113',
  中野区: '13114',
  杉并区: '13115',
  丰岛区: '13116',
  北区: '13117',
  荒川区: '13118',
  板桥区: '13119',
  练马区: '13120',
  足立区: '13121',
  葛饰区: '13122',
  江户川区: '13123',
  八王子市: '13201',
  立川市: '13202',
  武藏野市: '13203',
  三鹰市: '13204',
  府中市: '13206',
  调布市: '13208',
  小金井市: '13210',
  国分寺市: '13214',
  国立市: '13215',
}
// The same places as written in Japanese by agents.
const simple: Record<string, string> = {
  東: '东',
  黒: '黑',
  渋: '涩',
  並: '并',
  豊: '丰',
  橋: '桥',
  練: '练',
  馬: '马',
  飾: '饰',
  戸: '户',
  蔵: '藏',
  鷹: '鹰',
  島: '岛',
  調: '调',
}
export function suumoSearch(city?: string | null, monthlyMax?: number) {
  const name = city?.replace(/./g, (c) => simple[c] ?? c)
  const code = name ? wards[name] : undefined
  const q = new URLSearchParams({ ar: '030', bs: '040', ta: '13' })
  if (code) q.set('sc', code)
  // Their form offers half-steps of 10,000 yen up to 150,000.
  const cap = monthlyMax ? Math.max(3, Math.ceil(monthlyMax / 5000) / 2) : Infinity
  if (cap <= 15) {
    q.set('cb', '0.0')
    q.set('ct', cap.toFixed(1))
  }
  return {
    city: code ? name : undefined,
    url: code ? 'https://suumo.jp/jj/chintai/ichiran/FR301FC001/?' + q : 'https://suumo.jp/chintai/tokyo/',
  }
}
