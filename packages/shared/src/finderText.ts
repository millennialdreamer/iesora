import { localized, yen, type Lang, type Property, type School, type Station, type Tag } from './domain.js'
import { confirmedDays, STALE_DAYS, type Profile, type Relaxation } from './find.js'
import { translator } from './strings.js'
import type { RailTrip } from './rail.js'

export const pick = (lang: Lang) => (zh: string, ja: string, en: string) =>
  lang === 'zh' ? zh : lang === 'ja' ? ja : en
const shortDate = (d: string, lang: Lang) => {
  const [, m, day] = d.slice(0, 10).split('-').map(Number)
  return lang === 'en' ? m + '/' + day : m + '月' + day + '日'
}
const homes = (n: number, lang: Lang) => pick(lang)(n + ' 套', n + '件', n + (n === 1 ? ' home' : ' homes'))
export function tripText(trip: Property['trip'], lang: Lang) {
  if (!trip) return ''
  const l = pick(lang)
  if (!trip.rail)
    return l(
      '步行到校 ' + trip.minutes + ' 分',
      '学校まで徒歩' + trip.minutes + '分',
      trip.minutes + ' min walk to campus',
    )
  const n = trip.rail.transfers
  return l(
    '坐车到校 ' + trip.minutes + ' 分 · ' + (n ? '换 ' + n + ' 次' : '不换乘'),
    '学校まで電車' + trip.minutes + '分・' + (n ? '乗換' + n + '回' : '乗換なし'),
    trip.minutes + ' min by train · ' + (n ? n + (n > 1 ? ' changes' : ' change') : 'direct'),
  )
}
export const legText = (rail: RailTrip, lang: Lang) =>
  rail.legs.map((x) => x.line + ' ' + x.from + ' → ' + x.to).join(pick(lang)('，换 ', '、乗換 ', ', then '))
export function confirmedText(p: Pick<Property, 'availabilityConfirmedAt'>, lang: Lang, now = Date.now()) {
  const d = confirmedDays(p, now),
    l = pick(lang)
  const old = d > STALE_DAYS
  return {
    old,
    text: old
      ? l(d + ' 天没确认空房', d + '日間 空室未確認', 'Not reconfirmed for ' + d + ' days')
      : d === 0
        ? l('今天确认还空着', '本日 空室確認済み', 'Confirmed vacant today')
        : l(d + ' 天前确认还空着', d + '日前に空室確認', 'Confirmed vacant ' + d + 'd ago'),
  }
}
export function availableText(p: Pick<Property, 'availableFrom'>, lang: Lang, now = Date.now()) {
  const l = pick(lang),
    d = p.availableFrom?.slice(0, 10)
  return !d || d <= new Date(now + 9 * 3600000).toISOString().slice(0, 10)
    ? l('随时可入住', '即入居可', 'Available now')
    : l(shortDate(d, lang) + '起可入住', shortDate(d, lang) + 'から入居可', 'From ' + shortDate(d, lang))
}
export const askText = (tag: Tag, lang: Lang) => {
  const l = pick(lang)
  const all: Partial<Record<Tag, string>> = {
    foreignerOk: l('是否接受外国籍', '外国籍の受け入れ', 'whether foreign tenants are accepted'),
    studentOk: l('是否接受留学生', '留学生の受け入れ', 'whether students are accepted'),
    overseasScreening: l('人在海外能不能审查', '海外からの審査可否', 'whether you can apply from abroad'),
    noGuarantor: l('没有日本保证人行不行', '保証人なしでの契約可否', 'whether a guarantor is required'),
  }
  return all[tag] ?? translator(lang)(tag)
}
export function eligibleText(result: { ok: boolean; ask: Tag[] }, lang: Lang) {
  const l = pick(lang)
  return result.ok
    ? l('你可以申请', '申し込めます', 'You can apply')
    : l('要先问：', '要確認：', 'Ask first: ') +
        result.ask.map((t) => askText(t, lang)).join(l('、', '・', ', '))
}
export const profileWords = (lang: Lang) => {
  const l = pick(lang)
  return {
    title: l('我能不能租', '申し込める物件', 'Can I rent it?'),
    lead: l(
      '填一次，之后每套房都会写明你能不能直接申请。只存在这台设备上。',
      '一度入力すると、各物件に申し込み可否を表示します。この端末にのみ保存されます。',
      'Fill this in once and every home shows whether you can apply. Stored on this device only.',
    ),
    visa: l('签证', '在留資格', 'Visa'),
    visas: {
      student: l('留学', '留学', 'Student'),
      work: l('工作', '就労', 'Work'),
      other: l('其他或还没有', 'その他・未取得', 'Other or none yet'),
    },
    where: l('现在人在哪', '現在の居住地', 'Where are you now?'),
    abroad: l('还在海外', '海外', 'Abroad'),
    japan: l('已在日本', '日本国内', 'In Japan'),
    guarantor: l('有没有日本的保证人', '日本在住の保証人', 'Guarantor in Japan'),
    yes: l('有', 'あり', 'Yes'),
    no: l('没有', 'なし', 'No'),
    japanese: l('日语', '日本語', 'Japanese'),
    levels: [
      l('不会', '不可', 'None'),
      l('简单对话', '日常会話', 'Basic'),
      l('能办手续', '手続き可', 'Working'),
      l('流利', '流暢', 'Fluent'),
    ],
    only: l('只看我能直接申请的', '申し込める物件のみ', 'Only homes I can apply for'),
    language: l(
      '签约和电话多用日语。可以先在聊天里请中介用中文，消息会附翻译。',
      '契約や電話は日本語が中心です。チャットは翻訳付きで利用できます。',
      'Contracts and calls are mostly in Japanese. Chat messages can be translated.',
    ),
  }
}
export type ProfileWords = ReturnType<typeof profileWords>
export const emptyProfile: Profile = { visa: 'student', overseas: true, guarantor: false, japanese: 1 }
type Places = { schools: School[]; stations: Station[] }
export type Chip = { key: string; label: string; clear: Record<string, string> }
/** Every active condition as one removable label. Nothing narrows the list without showing up here. */
export function filterChips(
  p: { get(k: string): string | null },
  places: Places,
  lang: Lang,
  route?: string,
): Chip[] {
  const l = pick(lang),
    t = translator(lang),
    out: Chip[] = []
  const add = (key: string, label: string, clear: Record<string, string> = { [key]: '' }) =>
    out.push({ key, label, clear })
  const n = (k: string) => Number(p.get(k)).toLocaleString('en-US')
  const school = places.schools.find((s) => s.id === (route ?? p.get('schoolId'))),
    second = places.schools.find((s) => s.id === p.get('school2'))
  if (school) add('schoolId', localized(school, lang), { schoolId: second?.id ?? '', school2: '' })
  if (second) add('school2', localized(second, lang))
  if (p.get('to'))
    add('to', l('到 ' + p.get('to') + ' 站', p.get('to') + '駅まで', 'To ' + p.get('to')), {
      to: '',
      ...(!school ? { tripMax: '', transferMax: '' } : {}),
    })
  const stations = (p.get('stationId') ?? '').split(',').filter(Boolean)
  for (const id of stations) {
    const s = places.stations.find((x) => x.id === id)
    if (s)
      add('stationId:' + id, localized(s, lang) + l('站', '駅', ' Sta.'), {
        stationId: stations.filter((x) => x !== id).join(','),
      })
  }
  if (p.get('agentId')) add('agentId', l('只看这家中介', 'この不動産会社のみ', 'This agency only'))
  if (p.get('q')) add('q', '“' + p.get('q') + '”')
  if (p.get('area')) add('area', p.get('area')!)
  if (p.get('tripMax'))
    add(
      'tripMax',
      l(
        '通学 ' + n('tripMax') + ' 分内',
        '通学' + n('tripMax') + '分以内',
        '≤ ' + n('tripMax') + ' min commute',
      ),
    )
  if (p.get('transferMax'))
    add(
      'transferMax',
      p.get('transferMax') === '0'
        ? l('不换乘', '乗換なし', 'Direct train')
        : l(
            '最多换 ' + n('transferMax') + ' 次',
            '乗換' + n('transferMax') + '回まで',
            '≤ ' + n('transferMax') + ' changes',
          ),
    )
  if (school && p.get('campusMax'))
    add(
      'campusMax',
      l(
        '步行到校 ' + n('campusMax') + ' 分内',
        '学校まで徒歩' + n('campusMax') + '分',
        'Walk ≤ ' + n('campusMax') + ' min',
      ),
    )
  if (p.get('walkMax'))
    add(
      'walkMax',
      l(
        '离车站 ' + n('walkMax') + ' 分内',
        '駅徒歩' + n('walkMax') + '分以内',
        'Station ≤ ' + n('walkMax') + ' min',
      ),
    )
  if (p.get('rentMin') || p.get('rentMax')) {
    const a = p.get('rentMin'),
      b = p.get('rentMax')
    const range =
      a && b ? '¥' + n('rentMin') + '–' + n('rentMax') : a ? '≥ ¥' + n('rentMin') : '≤ ¥' + n('rentMax')
    add('rentMax', l('月付 ', '月額 ', 'Monthly ') + range, { rentMin: '', rentMax: '' })
  }
  if (p.get('initialMax')) add('initialMax', l('入住 ', '初期 ', 'Move-in ') + '≤ ¥' + n('initialMax'))
  if (p.get('moveIn'))
    add(
      'moveIn',
      l(
        shortDate(p.get('moveIn')!, lang) + '能入住',
        shortDate(p.get('moveIn')!, lang) + 'に入居可',
        'Free by ' + shortDate(p.get('moveIn')!, lang),
      ),
    )
  if (p.get('need')) add('need', profileWords(lang).only)
  for (const x of (p.get('layouts') ?? '').split(',').filter(Boolean))
    add('layouts:' + x, x === 'other' ? l('其他户型', 'その他', 'Other') : x, {
      layouts: p
        .get('layouts')!
        .split(',')
        .filter((y) => y !== x)
        .join(','),
    })
  if (p.get('sizeMin') || p.get('sizeMax'))
    add('sizeMin', (p.get('sizeMin') ?? '0') + '–' + (p.get('sizeMax') ?? '') + ' m²', {
      sizeMin: '',
      sizeMax: '',
    })
  for (const key of ['tags', 'prefer'] as const)
    for (const x of (p.get(key) ?? '').split(',').filter(Boolean))
      add(key + ':' + x, (key === 'prefer' ? l('最好：', '希望：', 'Nice: ') : '') + t(x as Tag), {
        [key]: p
          .get(key)!
          .split(',')
          .filter((y) => y !== x)
          .join(','),
      })
  if (p.get('saveMin')) add('saveMin', saveText(Number(p.get('saveMin')), lang))
  if (p.get('freshDays'))
    add(
      'freshDays',
      l(
        n('freshDays') + ' 天内确认过空房',
        n('freshDays') + '日以内に空室確認',
        'Confirmed within ' + n('freshDays') + 'd',
      ),
    )
  if (p.get('saved')) add('saved', l('只看收藏', '保存した物件のみ', 'Saved only'))
  if (p.get('poly')) add('poly', l('我画的范围', '描いた範囲', 'My drawn area'))
  else if (p.get('box')) add('box', l('当前地图范围', '地図の範囲', 'Map area'))
  return out
}
export const saveText = (stars: number, lang: Lang) =>
  pick(lang)(
    '省钱 ' + '★'.repeat(stars) + (stars < 3 ? ' 以上' : ''),
    'お得度 ' + '★'.repeat(stars) + (stars < 3 ? '以上' : ''),
    'Savings ' + '★'.repeat(stars) + (stars < 3 ? '+' : ''),
  )
/** "步行放宽到 15 分，多 4 套" */
/** The address change for one suggestion. */
export const relaxPatch = (r: Relaxation): Record<string, string> => ({
  [r.key]: r.value,
  ...(r.also ? { [r.also.key]: r.also.value } : {}),
})
export function relaxText(r: Relaxation, lang: Lang): { name: string; more: string } {
  const l = pick(lang),
    t = translator(lang),
    more = l('多 ' + homes(r.add, lang), '+' + homes(r.add, lang), '+' + homes(r.add, lang))
  const v = r.value,
    money = v && yen(Number(v))
  const drop = (zh: string, ja: string, en: string) => l('不限' + zh, ja + 'の条件なし', 'Any ' + en)
  const name =
    r.key === 'tags' && r.tag
      ? l('不要求「' + t(r.tag) + '」', '「' + t(r.tag) + '」を外す', 'Without “' + t(r.tag) + '”')
      : r.key === 'walkMax'
        ? v
          ? l('离车站放宽到 ' + v + ' 分', '駅徒歩' + v + '分まで', 'Station within ' + v + ' min')
          : drop('车站距离', '駅徒歩', 'station walk')
        : r.key === 'campusMax'
          ? v
            ? l(
                '步行到校放宽到 ' + v + ' 分',
                '学校まで徒歩' + v + '分まで',
                'Campus walk within ' + v + ' min',
              )
            : drop('步行时间', '徒歩時間', 'campus walk')
          : r.key === 'tripMax'
            ? v
              ? l('通学放宽到 ' + v + ' 分', '通学' + v + '分まで', 'Commute within ' + v + ' min')
              : drop('通学时间', '通学時間', 'commute')
            : r.key === 'transferMax'
              ? v
                ? l('接受换乘 ' + v + ' 次', '乗換' + v + '回まで', 'Allow ' + v + ' change(s)')
                : drop('换乘', '乗換', 'transfers')
              : r.key === 'rentMax'
                ? v
                  ? l('月付加到 ' + money, '月額' + money + 'まで', 'Monthly up to ' + money)
                  : drop('月付', '月額', 'monthly cost')
                : r.key === 'initialMax'
                  ? v
                    ? l('入住预算加到 ' + money, '初期予算' + money + 'まで', 'Move-in up to ' + money)
                    : drop('入住费', '初期費用', 'move-in cost')
                  : r.key === 'sizeMin'
                    ? v
                      ? l('面积放宽到 ' + v + ' m²', v + 'm²以上に', 'From ' + v + ' m²')
                      : drop('面积', '広さ', 'size')
                    : r.key === 'layouts'
                      ? drop('户型', '間取り', 'layout')
                      : r.key === 'moveIn'
                        ? drop('入住日期', '入居日', 'move-in date')
                        : r.key === 'poly' || r.key === 'box'
                          ? drop('地图范围', '地図範囲', 'map area')
                          : r.key === 'school2'
                            ? l('只算第一所学校', '1校目のみ', 'First school only')
                            : r.key === 'freshDays'
                              ? drop('空房确认时间', '空室確認日', 'confirmation date')
                              : r.key === 'saveMin'
                                ? drop('省钱程度', 'お得度', 'savings')
                                : r.key === 'stationId'
                                  ? drop('车站', '駅', 'station')
                                  : drop('这一条', 'この条件', 'of this')
  if (r.also) {
    const second = relaxText({ ...r, ...r.also, tag: r.also.tag, also: undefined }, lang).name
    return { name: name + l('，并且', '、さらに', ' and ') + second, more }
  }
  return { name, more }
}
