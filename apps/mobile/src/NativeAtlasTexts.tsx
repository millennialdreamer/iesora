import type { Lang } from '@iesora/shared'

// Short labels used in the phone-width budget bar and the results sheet.
export function atlasLabels(lang: Lang) {
  const tr = (zh: string, ja: string, en: string) => (lang === 'zh' ? zh : lang === 'ja' ? ja : en)
  return {
    browse: tr('地图找房', '地図で探す', 'Find homes on a map'),
    rentals: tr('找房', '部屋探し', 'Homes'),
    saved: tr('收藏', '保存済み', 'Saved'),
    account: tr('我的', 'マイページ', 'Account'),
    map: tr('地图', '地図', 'Map'),
    monthly: tr('月支出', '月額', 'Monthly'),
    initial: tr('入住', '初期費用', 'Move-in'),
    campus: tr('到校', '学校まで', 'Campus'),
    trip: tr('通学', '通学', 'Commute'),
    moveIn: tr('入住日', '入居日', 'Move-in day'),
    who: tr('我能租的', '申込める物件', 'I can rent'),
    min: tr('分', '分', 'min'),
    monthlyMax: tr(
      '月支出上限（日元，含管理费）',
      '月額上限（円・管理費込み）',
      'Monthly limit incl. fees (¥)',
    ),
    monthlyMin: tr('月支出下限（日元）', '月額下限（円）', 'Monthly minimum (¥)'),
    initialMax: tr(
      '入住预算（日元，含首月）',
      '初期費用の上限（円・初月分込み）',
      'Move-in limit incl. month 1 (¥)',
    ),
    campusMax: tr('步行到校上限（分钟）', '学校までの徒歩時間（分）', 'Max. walk to campus (min)'),
    chooseSchool: tr(
      '先选学校，再设置到校时间',
      '学校を選ぶと通学時間を指定できます',
      'Choose a school to set a walking limit',
    ),
    areaReset: tr('清除地图范围', '地図の範囲を解除', 'Clear map area'),
    keyword: tr('按关键词查找', 'キーワードで探す', 'Search by keyword'),
    limitsError: tr(
      '请检查上下限，步行到站限 1–60 分钟。',
      '上下限を確認してください。駅までは1～60分です。',
      'Check the limits. Station walk must be 1–60 minutes.',
    ),
    initialSum: tr('入住合计', '初期費用', 'Move-in'),
    monthIncluded: tr('含首月', '初月込み', 'incl. mo 1'),
    stationWalk: (n: number) => tr('步行 ' + n + ' 分', '徒歩' + n + '分', n + ' min walk'),
    campusWalk: (n: number) =>
      tr('到校约 ' + n + ' 分', '学校まで約' + n + '分', '~' + n + ' min to campus'),
    fees: tr('查看费用明细', '費用の内訳', 'View costs'),
    remaining: tr('入住预算还剩', '初期費用の残り', 'Left'),
    exceeded: tr('超出入住预算', '初期費用の超過', 'Over'),
    fit: (n: number) => tr(n + ' 套符合预算', '予算内 ' + n + ' 件', n + ' within budget'),
    over: (n: number) =>
      tr('另 ' + n + ' 套超出入住预算', '初期費用オーバー ' + n + ' 件', n + ' over budget'),
    unknown: tr('入住费用待确认', '初期費用は要確認', 'Move-in costs pending'),
    pending: (n: number) => tr(n + ' 套费用待确认', '費用未確定 ' + n + ' 件', n + ' pending'),
    nextBudget: (gap: string, count: number, title: string) => {
      const one = count === 1
      return tr(
        '入住预算加 ' + gap + ' 日元，可多选' + (one ? title : ' ' + count + ' 套'),
        '初期費用を' + gap + '円増やすと' + (one ? title : 'さらに' + count + '件') + 'も対象',
        'Add ¥' + gap + ' to include ' + (one ? title : count + ' more homes'),
      )
    },
    room: tr('室内示意', '室内イメージ', 'Room illustration'),
    building: tr('外观示意', '外観イメージ', 'Exterior illustration'),
    plan: tr('户型示意', '間取りイメージ', 'Sample floor plan'),
    compare: tr('对比', '比較', 'Compare'),
    add: tr('加入对比', '比較に追加', 'Compare'),
    drop: tr('移出对比', '比較から外す', 'Remove'),
    anyInitial: tr('入住预算不限', '初期費用の上限なし', 'No move-in limit'),
    limit: tr(
      '最多对比 3 套，请先移出一套。',
      '最大3件です。先に1件外してください。',
      'Remove a home to compare another. The limit is 3.',
    ),
    compareHint: tr(
      '最多可选 3 套，左右滑动查看。',
      '最大3件を横にスワイプして比較できます。',
      'Compare up to 3 homes. Swipe sideways to see more.',
    ),
    unavailable: tr('房源已下架', '掲載終了', 'Listing unavailable'),
    share: tr('分享给家人', '家族と共有', 'Share with family'),
    copied: tr('已复制对比链接', '比較リンクをコピーしました', 'Comparison link copied'),
    copyByHand: tr('长按复制链接', '長押しでリンクをコピー', 'Select the link to copy it'),
    localLink: tr(
      '当前是本地预览地址，其他设备可能无法访问。',
      'ローカル環境のため、別の端末から開けない場合があります。',
      'Preview address. Other devices may not be able to open it.',
    ),
    mapPin: tr('地图定位', '地図で確認', 'Show on map'),
    estimate: tr(
      '到校时间为步行估算，不作导航。',
      '通学時間は徒歩の目安です。',
      'Campus walking times are estimates.',
    ),
    money: (n: number) => {
      if (lang === 'en')
        return '¥' + (n >= 1000 && n % 100 === 0 ? n / 1000 + 'k' : n.toLocaleString('en-US'))
      return n >= 10000 ? n / 10000 + ' 万' : n.toLocaleString('en-US') + tr(' 日元', ' 円', '')
    },
  }
}
export const green = '#10685e'
export const navy = '#143441'
export const muted = '#5f7677'
export const line = '#dce5e2'
export const danger = '#ae422b'
