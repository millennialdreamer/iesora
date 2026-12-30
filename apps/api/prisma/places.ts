import type { CostInput, Tag } from '@iesora/shared'
// These approximate station points and names are used only for fictional fixtures.
export const transport = [
  '早稲田|わせだ|Waseda|東西線',
  '本郷三丁目|ほんごうさんちょうめ|Hongo-sanchome|丸ノ内線',
  '池袋|いけぶくろ|Ikebukuro|山手線',
  '中野|なかの|Nakano|中央線',
  '高田馬場|たかだのばば|Takadanobaba|山手線',
  '田町|たまち|Tamachi|京浜東北線',
  '大塚・帝京大学|おおつかていきょうだいがく|Otsuka|多摩モノレール',
  '表参道|おもてさんどう|Omotesando|銀座線',
  '東大前|とうだいまえ|Todaimae|南北線',
  '高円寺|こうえんじ|Koenji|中央線',
  '要町|かなめちょう|Kanamecho|有楽町線',
  '月島|つきしま|Tsukishima|有楽町線',
  '西早稲田|にしわせだ|Nishi-waseda|副都心線',
  '茗荷谷|みょうがだに|Myogadani|丸ノ内線',
  '御茶ノ水|おちゃのみず|Ochanomizu|中央線',
  '大岡山|おおおかやま|Ookayama|大井町線',
  '駒場東大前|こまばとうだいまえ|Komaba|井の頭線',
  '国立|くにたち|Kunitachi|中央線',
  '四ツ谷|よつや|Yotsuya|総武線',
  '豊洲|とよす|Toyosu|有楽町線',
]
export const schools: Record<string, string> = {
  早稻田大学:
    '早稲田大学|わせだだいがく|Waseda University|早大,早稻田,Waseda,高田馬場,高田马场,たかだのばば',
  东京大学: '東京大学|とうきょうだいがく|University of Tokyo|东大,東大,UTokyo',
  立教大学: '立教大学|りっきょうだいがく|Rikkyo University|立教',
  明治大学: '明治大学|めいじだいがく|Meiji University|明大',
  庆应义塾大学: '慶應義塾大学|けいおうぎじゅくだいがく|Keio University|庆应,慶應',
  中央大学: '中央大学|ちゅうおうだいがく|Chuo University|中大',
  青山学院大学: '青山学院大学|あおやまがくいんだいがく|Aoyama Gakuin University|青学',
  东京海洋大学:
    '東京海洋大学|とうきょうかいようだいがく|Tokyo University of Marine Science and Technology|海洋大',
  御茶水女子大学: 'お茶の水女子大学|おちゃのみずじょしだいがく|Ochanomizu University|御茶水女子',
  东京科学大学: '東京科学大学|とうきょうかがくだいがく|Institute of Science Tokyo|东工大,東工大',
  一桥大学: '一橋大学|ひとつばしだいがく|Hitotsubashi University|一桥',
  上智大学: '上智大学|じょうちだいがく|Sophia University|上智',
  芝浦工业大学: '芝浦工業大学|しばうらこうぎょうだいがく|Shibaura Institute of Technology|芝浦工大',
}

export function fixtureTags(i: number, walkMin: number) {
  const tags: Tag[] = ['studentOk', 'foreignerOk']
  if (i % 2 === 0) tags.push('noGuarantor')
  if (walkMin <= 5) tags.push('nearStation')
  if (i % 3 !== 1) tags.push('noKeyMoney', 'freeInternet')
  if (i % 4 !== 3) tags.push('overseasScreening')
  if (i % 4 === 2) tags.push('noDeposit')
  return tags
}
export function fixtureFees(i: number, rent: number, mgmtFee: number) {
  const items: CostInput[] = [
    { code: 'firstRent', months: 1 },
    { code: 'mgmtFee', amount: mgmtFee },
    { code: 'deposit', months: i % 4 === 2 ? 0 : 1, refundable: true },
    { code: 'keyMoney', months: i % 3 === 1 ? 1 : 0 },
    { code: 'agencyFee', months: 0.55 },
    { code: 'guarantorFee', amount: Math.round((rent + mgmtFee) / 2) },
    { code: 'fireInsurance', amount: 16000 },
    { code: 'keyExchange', amount: i === 1 ? null : 16500 },
  ]
  if (i % 2) items.push({ code: 'other', label: '清扫费', amount: 22000 })
  return items
}
