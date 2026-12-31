import type { Lang } from '@iesora/shared'
export const atlasCopy = (lang: Lang) => {
  const l = (zh: string, ja: string, en: string) => (lang === 'zh' ? zh : lang === 'ja' ? ja : en)
  return {
    l,
    find: l('地图找房', '地図で探す', 'Map search'),
    rent: l('找房', '探す', 'Search'),
    guide: l('租房指南', '部屋探しガイド', 'Renting guide'),
    save: l('收藏', '保存', 'Saved'),
    schools: l('学校', '学校', 'Schools'),
    both: l('地图 + 列表', '地図 ＋ 一覧', 'Map + list'),
    monthly: l('月支出', '月額', 'Monthly'),
    initial: l('入住费用', '初期費用', 'Move-in'),
    shortInitial: l('入住', '初期', 'Move-in'),
    campus: l('到校步行', '学校まで徒歩', 'Walk to campus'),
    trip: l('通学时间', '通学時間', 'Commute'),
    moveIn: l('入住日', '入居日', 'Move-in date'),
    second: l('第二所学校（合租或两个校区）', '2校目（ルームシェア・別キャンパス）', 'Second campus'),
    keyword: l('房名或地址', '物件名・住所', 'Listing or address'),
    freshness: l('多久内确认过空房', '空室確認日', 'Vacancy confirmed'),
    wish: l(
      '学校、车站，或者直接说想找什么样的',
      '学校・駅、または希望を文章で',
      'A campus, a station or a full sentence',
    ),
    wishShort: l('学校、车站，或一句话', '学校・駅・希望条件', 'Campus, station or a sentence'),
    to: l('到校', '通学', 'Campus'),
    advanced: l('更多筛选', '条件を追加', 'Filters'),
    pending: l('入住费待确认', '初期費用未確認', 'Move-in pending'),
    search: l('搜索学校、车站或房源', '学校・駅・物件を検索', 'School, station or listing'),
    recentre: l('在地图上查看', '地図で見る', 'Locate on map'),
    all: l('全部房源', 'すべての物件', 'All homes'),
    total: l('入住合计', '初期費用', 'Move-in'),
    first: l('含首月', '初月込み', 'Incl. month 1'),
    mgmt: l('含管理费', '管理費込み', 'Incl. fees'),
    fits: l('符合预算', '予算内', 'in budget'),
    over: l('超', '超過', 'Over'),
    left: l('入住预算还剩', '初期予算の残り', 'Move-in left'),
    extra: l('入住费超出', '初期費用超過', 'Over by'),
    compare: l('对比', '比較', 'Compare'),
    compareOn: l('加入对比', '比較に追加', 'Add to comparison'),
    compareOff: l('移出对比', '比較から外す', 'Remove from comparison'),
    compareTitle: l('房源对比', '物件を比較', 'Compare homes'),
    max3: l('最多对比 3 套，请先移除一套', '比較は3件までです', 'Remove a home to compare another'),
    see: l('查看费用明细', '費用の内訳', 'View costs'),
    more: l('查看房源详情', '物件の詳細', 'View home'),
    raise: l('放宽入住预算', '初期費用が予算を超える物件', 'Over move-in budget'),
    order: l('按超出金额排序', '超過額が少ない順', 'Smallest gap first'),
    room: l('室内示意', '室内イメージ', 'Room illustration'),
    building: l('外观示意', '外観イメージ', 'Exterior illustration'),
    plan: l('户型示意', '間取り例', 'Sample plan'),
    min: l('分', '分', ' min'),
    cap: l('以内', 'まで', ' max'),
    details: l('费用明细', '内訳', 'Breakdown'),
    copied: l('已复制对比链接', 'リンクをコピーしました', 'Link copied'),
    share: l('复制链接给家人', '比較リンクをコピー', 'Copy link for family'),
    shareNote: l(
      '链接只包含房源与学校编号，价格以打开时为准。',
      'リンクに含まれるのは物件と学校のIDだけです。金額は閲覧時点のものです。',
      'Only listing and school IDs are shared. Prices update when viewed.',
    ),
    back: l('返回找房', '部屋探しへ', 'Back to homes'),
    clear: l('清除', '解除', 'Clear'),
    selectSchool: l('先选择学校', '学校を選択', 'Choose a school'),
    readOnly: l(
      '这里只查看费用，不会提交申请。',
      '費用の確認のみで、申し込みは送信されません。',
      'Review only. No application is submitted.',
    ),
    feeNote: l(
      '按日元计算，入住费含首月房租和管理费。',
      '単位は円。初期費用に初月家賃と管理費を含みます。',
      'JPY. Move-in includes first rent and management fee.',
    ),
    sw: l('切换到列表', '一覧を表示', 'Show list'),
    map: l('返回地图', '地図に戻る', 'Show map'),
    budgetError: l('最低值不能超过最高值', '下限は上限以下にしてください', 'Minimum cannot exceed maximum'),
    unlisted: l('房源暂不可用', '現在掲載されていません', 'Listing unavailable'),
    feeUnknown: l(
      '有费用待确认，尚未计入符合预算的房源。',
      '未確認の費用があり、予算内には含まれていません。',
      'Unconfirmed charges. Excluded from budget matches.',
    ),
  }
}
export type AtlasCopy = ReturnType<typeof atlasCopy>
export const shortYen = (n: number, lang: Lang) =>
  lang !== 'en' && n >= 10000 && n % 100 === 0
    ? n / 10000 + (lang === 'zh' ? ' 万' : ' 万円')
    : '¥' + n.toLocaleString('en-US')
export const countLabel = (n: number, lang: Lang) =>
  lang === 'zh' ? n + ' 套' : lang === 'ja' ? n + '件' : n + (n === 1 ? ' home' : ' homes')
