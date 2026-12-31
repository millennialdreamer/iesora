/** Kinds of places drawn around a home, in the order they are offered. */
export const kinds = [
  'store',
  'market',
  'drug',
  'gym',
  'hospital',
  'clinic',
  'park',
  'post',
  'bank',
  'police',
  'cafe',
  'food',
  'goods',
  'library',
  'bath',
  'laundry',
  'school',
  'nursery',
] as const
export type Kind = (typeof kinds)[number]
/**
 * Chains people look for by sign: how the map data spells them, and a plain badge in the colours of the shop.
 * The badges are drawn here and are not the companies' artwork.
 */
export type Brand = {
  name: string
  is: RegExp
  /** Colours of the ground (one, or bands from top to bottom), then the letters. */
  ground: string[]
  ink: string
  sign: string
}
const b = (name: string, is: RegExp, ground: string, ink: string, sign: string): Brand => ({
  name,
  is,
  ground: ground.split(' '),
  ink,
  sign,
})
export const brands: Brand[] = [
  b('セブン-イレブン', /7.?eleven|セブン.?イレブン/i, '#f58220 #fff #fff #e60012 #00994d', '#e60012', '7'),
  b('ファミリーマート', /family ?mart|ファミリーマート/i, '#00a040 #fff #fff #0090d0', '#0072bc', 'Family'),
  b('ローソンストア100', /lawson store|ローソンストア/i, '#009a4e', '#fff', '100'),
  b('ナチュラルローソン', /natural lawson|ナチュラルローソン/i, '#a3121f', '#fff', 'L'),
  b('ローソン', /lawson|ローソン/i, '#fff #0072bc #0072bc #0072bc #fff', '#fff', 'LAWSON'),
  b('ミニストップ', /mini ?stop|ミニストップ/i, '#ffd400 #0b4da2 #0b4da2', '#fff', 'MINI'),
  b('NewDays', /new ?days/i, '#fff #fff #6ab82e', '#e5006e', 'ND'),
  b('デイリーヤマザキ', /ヤマザキ|yamazaki/i, '#e60012 #ffd900 #ffd900', '#e60012', 'D'),
  b('まいばすけっと', /まいばすけっと|my basket/i, '#e8380d', '#fff', 'まい'),
  b('マルエツ', /マルエツ|maruetsu/i, '#e60012', '#fff', 'マルエツ'),
  b('ライフ', /^ライフ|^life\b/i, '#fff', '#00a33e', 'LIFE'),
  b('サミット', /サミット|summit/i, '#e60033', '#fff', 'summit'),
  b('西友', /西友|seiyu/i, '#e60012', '#fff', 'SEIYU'),
  b('オーケー', /^オーケー|^ok( |$)|okストア/i, '#fff', '#00873c', 'OK'),
  b('業務スーパー', /業務スーパー/, '#008c45', '#ffe100', '業務'),
  b('いなげや', /いなげや/, '#e95504', '#fff', 'いなげ'),
  b('成城石井', /成城石井/, '#6b1f24', '#fff', '成城'),
  b('Big-A', /big.?a\b|ビッグ.?エー/i, '#ffe200', '#e60012', 'BigA'),
  b('東急ストア', /東急ストア|プレッセ/, '#00933a', '#fff', '東急'),
  b('イトーヨーカドー', /ヨーカドー/, '#fff #fff #1d4f9f', '#e60012', 'IY'),
  b('イオン', /イオン|^aeon/i, '#a5117d', '#fff', 'AEON'),
  b('オオゼキ', /オオゼキ/, '#f6ab00', '#c30d23', 'ゼキ'),
  b('ドン・キホーテ', /ドン.?キホーテ|^ドンキ/, '#ffe100', '#111', 'ドンキ'),
  b('ダイソー', /ダイソー|daiso/i, '#e4007f', '#fff', 'DAISO'),
  b('セリア', /セリア|^seria/i, '#fff', '#3a7d44', 'Seria'),
  b('キャンドゥ', /キャンドゥ|can.?do/i, '#e60012', '#fff', 'Can'),
  b('無印良品', /無印良品|muji/i, '#7f0019', '#fff', '無印'),
  b('マツモトキヨシ', /マツモトキヨシ|matsukiyo/i, '#ffe200', '#003f98', 'マツキヨ'),
  b('ココカラファイン', /ココカラ/, '#fff', '#e4007f', 'ココ'),
  b('サンドラッグ', /サンドラッグ/, '#e60012', '#fff', 'SUN'),
  b('スギ薬局', /スギ薬局|スギドラッグ/, '#e8380d', '#fff', 'スギ'),
  b('ウエルシア', /ウ[エェ]ルシア|welcia/i, '#0068b7', '#fff', 'Wel'),
  b('トモズ', /トモズ|tomod/i, '#00a7a0', '#fff', 'Tomo'),
  b('ツルハドラッグ', /ツルハ/, '#e60012', '#fff', 'ツルハ'),
  b('クリエイト', /クリエイト/, '#f39800', '#fff', 'SD'),
  b('エニタイムフィットネス', /エニタイム|anytime/i, '#5b2d8e', '#fff', '24h'),
  b('chocoZAP', /choco ?zap|ちょこざっぷ/i, '#ffe600', '#111', 'ZAP'),
  b('ジョイフィット', /ジョイフィット|joyfit/i, '#e60012', '#fff', 'JOY'),
  b('カーブス', /カーブス|curves/i, '#6a2c91', '#fff', 'Curves'),
  b('コナミスポーツ', /コナミ/, '#c8102e', '#fff', 'KONA'),
  b('ティップネス', /ティップネス|tipness/i, '#0099d9', '#fff', 'Tip'),
  b('ゴールドジム', /ゴールドジム|gold.?s gym/i, '#111', '#ffcf00', 'GOLD'),
  b('スターバックス', /スターバックス|starbucks/i, '#00704a', '#fff', '★'),
  b('ドトール', /ドトール|doutor/i, '#ffd200 #3b2314 #3b2314', '#fff', 'DOU'),
  b('タリーズ', /タリーズ|tully/i, '#1f6b3b', '#fff', 'Tully'),
  b('コメダ珈琲店', /コメダ/, '#5a2b16', '#fff', 'コメダ'),
  b('マクドナルド', /マクドナルド|mcdonald/i, '#d8121b', '#ffc72c', 'M'),
  b('モスバーガー', /モスバーガー|mos burger/i, '#00813f', '#fff', 'MOS'),
  b('ケンタッキー', /ケンタッキー|^kfc/i, '#c8102e', '#fff', 'KFC'),
  b('松屋', /^松屋/, '#f6b400', '#0b3f91', '松屋'),
  b('すき家', /すき家/, '#d7000f', '#fff', 'すき家'),
  b('吉野家', /吉野家/, '#f08300', '#fff', '吉野家'),
  b('サイゼリヤ', /サイゼリ/, '#00843d', '#fff', 'サイゼ'),
  b('ミスタードーナツ', /ミスタードーナツ/, '#ffcf00', '#9b2242', 'ミスド'),
  b('みずほ銀行', /みずほ銀行/, '#14148c', '#fff', 'みずほ'),
  b('三菱UFJ銀行', /三菱ufj/i, '#d7000f', '#fff', 'MUFG'),
  b('三井住友銀行', /三井住友銀行/, '#00552e', '#c7d300', 'SMBC'),
  b('りそな銀行', /りそな/, '#00a04b', '#f08300', 'りそな'),
]
