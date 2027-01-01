import { jstDate, localized, yen, type Lang, type Property, type Tag } from './domain.js'
import { cityFacts, builds, views, faces } from './cityStock.js'
import {
  areaEnglish,
  buildName,
  calms,
  distances,
  extraName,
  faceName,
  nearName,
  nears,
  quiet,
  routeLineName,
  say,
  viewName,
} from './cityWords.js'
import { lineColor } from './lineColors.js'
import { v1Labels } from './labels.js'
import { pick } from './finderText.js'
import { foldText, toPinyin } from './placeNames.js'
import type { Catalog } from './inventory.js'
import { selectedValues, tripsOf, type MultiKey, type NumberKey, type Preferences } from './preferences.js'

export type SectionKey = 'cost' | 'travel' | 'rooms' | 'sun' | 'nearby' | 'terms'
export type ChoiceItem = { value: string; label: string; aliases?: string; color?: string }
export type OptionBlock = {
  key: MultiKey
  label: string
  items: ChoiceItem[]
  search?: boolean
  hint?: string
}
export type NumericField = { key: NumberKey; label: string; placeholder: string; max: number; unit: string }
export type FilterSection = {
  id: SectionKey
  title: string
  subtitle: string
  fields: NumericField[]
  groups: OptionBlock[]
}
export function changeLabel(n: number | undefined, lang: Lang) {
  const l = pick(lang)
  if (n === undefined) return l('不限', '指定なし', 'Any')
  return n === 0
    ? l('直达', '直通', 'Direct')
    : l('最多换 ' + n + ' 次', '乗換' + n + '回まで', '≤ ' + n + (n === 1 ? ' change' : ' changes'))
}
const geoKeys = ['areas', 'lines', 'stops'] as const
const inventoryCache = new WeakMap<
  Catalog,
  Partial<Record<Lang, Record<(typeof geoKeys)[number], ChoiceItem[]>>>
>()
export function geoOptions(c: Catalog, lang: Lang) {
  let cache = inventoryCache.get(c)
  if (!cache) inventoryCache.set(c, (cache = {}))
  const hit = cache[lang]
  if (hit) return hit
  const areas = new Map<string, ChoiceItem>(),
    lines = new Map<string, ChoiceItem>(),
    stops = new Map<string, ChoiceItem>()
  const option = (value: string, label: string, aliases = '') => ({
    value,
    label,
    aliases: foldText(value + ' ' + label + ' ' + aliases + ' ' + toPinyin(value)),
  })
  const addLine = (key: string) => {
    if (key && !lines.has(key))
      lines.set(key, {
        ...option(key, routeLineName(key, lang), routeLineName(key, 'en')),
        color: lineColor(key),
      })
  }
  const seen = new Set<string>()
  for (const p of c.homes) {
    if (p.city && !areas.has(p.city)) {
      const data = cityFacts(p.id)
      const en = data ? areaEnglish[data.area] : ''
      areas.set(p.city, option(p.city, (lang === 'en' && en) || p.city, en))
    }
    for (const s of p.stations) {
      addLine(s.line)
      if (seen.has(s.stationId)) continue
      seen.add(s.stationId)
      const t = s.station
      for (const key of t.lines) addLine(key)
      if (!stops.has(t.nameJa))
        stops.set(
          t.nameJa,
          option(t.nameJa, localized(t, lang), [t.nameKana, t.nameZh, ...t.aliases].join(' ')),
        )
    }
  }
  const first = (m: Map<string, ChoiceItem>, preferred: string[]) => {
    const rank = (v: ChoiceItem) => {
      const i = preferred.indexOf(v.value)
      return i < 0 ? 100 : i
    }
    return [...m.values()].sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label))
  }
  return (cache[lang] = {
    areas: first(areas, [
      '新宿区',
      '豊島区',
      '丰岛区',
      '文京区',
      '中野区',
      '渋谷区',
      '涩谷区',
      '杉並区',
      '杉并区',
    ]),
    lines: first(lines, [
      '山手線',
      '中央線快速',
      '東京メトロ東西線',
      '中央・総武線各駅停車',
      '東京メトロ丸ノ内線',
      '西武新宿線',
    ]),
    stops: first(stops, ['新宿', '渋谷', '池袋', '東京', '高田馬場', '中野', '上野', '早稲田']),
  })
}
export function visibleOptions(g: OptionBlock, q: string, selected: readonly string[], all = false) {
  if (!g.search) return g.items
  const term = foldText(q)
  if (term)
    return g.items
      .filter((o) => o.aliases?.includes(term) || foldText(o.label).includes(term))
      .slice(0, all ? undefined : 12)
  if (all) return g.items
  return g.items.filter((o, i) => i < 6 || selected.includes(o.value))
}
export function filterSections(c: Catalog, lang: Lang): FilterSection[] {
  const l = pick(lang),
    { areas, lines, stops } = geoOptions(c, lang)
  const money = l('日元', '円', 'JPY'),
    min = l('分钟', '分', 'min')
  const any = l('任选其一', 'いずれか', 'Any of these')
  const all = l('同时满足', 'すべて必須', 'All selected')
  const tags = (label: string, keys: Tag[]): OptionBlock => ({
    key: 'tags',
    label,
    items: keys.map((value) => ({ value, label: v1Labels[value][lang] })),
    hint: all,
  })
  const layouts = [...new Set(c.homes.map((p) => p.layout).filter(Boolean))].sort()
  return [
    {
      id: 'cost',
      title: l('预算与入住', '予算と入居', 'Budget & move-in'),
      subtitle: l('月支出、初期费用、入住日', '月額・初期費用・入居日', 'Monthly, upfront costs and dates'),
      fields: [
        {
          key: 'monthly',
          label: l('月支出上限', '月額上限', 'Monthly cap'),
          placeholder: '80000',
          max: 100000000,
          unit: money,
        },
        {
          key: 'initial',
          label: l('入住总额上限', '初期費用上限', 'Move-in cap'),
          placeholder: '350000',
          max: 1000000000,
          unit: money,
        },
        {
          key: 'least',
          label: l('月支出下限', '月額下限', 'Monthly minimum'),
          placeholder: '45000',
          max: 100000000,
          unit: money,
        },
      ],
      groups: [tags(l('费用偏好', '費用条件', 'Fees'), ['noKeyMoney', 'noDeposit', 'freeInternet'])],
    },
    {
      id: 'travel',
      title: l('位置与通勤', 'エリアと通勤', 'Location & travel'),
      subtitle: l(
        '区域、线路、车站、多个目的地',
        'エリア・路線・駅・複数の目的地',
        'Areas, lines, stations and destinations',
      ),
      fields: [
        {
          key: 'walk',
          label: l('到站步行', '駅まで徒歩', 'Walk to station'),
          placeholder: '10',
          max: 240,
          unit: min,
        },
      ],
      groups: [
        { key: 'areas', label: l('区域', 'エリア', 'Area'), items: areas, search: true, hint: any },
        { key: 'lines', label: l('沿线', '沿線', 'Rail line'), items: lines, search: true, hint: any },
        {
          key: 'stops',
          label: l('出发车站', '最寄り駅', 'Departure station'),
          items: stops,
          search: true,
          hint: any,
        },
        tags(l('车站距离', '駅からの距離', 'Station access'), ['nearStation']),
      ],
    },
    {
      id: 'rooms',
      title: l('户型与楼栋', '間取りと建物', 'Home & building'),
      subtitle: l(
        '户型、面积、楼龄、楼层、结构',
        '間取り・広さ・築年数・階・構造',
        'Layout, size, age, floor and structure',
      ),
      fields: [
        {
          key: 'size',
          label: l('最小面积', '専有面積', 'Min. size'),
          placeholder: '20',
          max: 9999,
          unit: 'm²',
        },
        {
          key: 'age',
          label: l('楼龄上限', '築年数上限', 'Max. age'),
          placeholder: '10',
          max: 200,
          unit: l('年', '年', 'yr'),
        },
        {
          key: 'floor',
          label: l('最低楼层', '最低階', 'Min. floor'),
          placeholder: '2',
          max: 200,
          unit: l('层', '階', 'F'),
        },
      ],
      groups: [
        {
          key: 'layouts',
          label: l('户型', '間取り', 'Layout'),
          items: layouts.map((value) => ({ value, label: value })),
          hint: any,
        },
        {
          key: 'builds',
          label: l('房屋结构', '構造', 'Construction'),
          items: builds.map((value) => ({ value, label: say(buildName[value], lang) })),
          hint: any,
        },
      ],
    },
    {
      id: 'sun',
      title: l('朝向与景观', '向きと眺望', 'Facing & views'),
      subtitle: l(
        '采光方向、窗外能看到什么',
        '日当たり・窓からの景色',
        'Orientation and views from the window',
      ),
      fields: [],
      groups: [
        {
          key: 'faces',
          label: l('朝向', '向き', 'Facing'),
          items: faces.map((value) => ({ value, label: say(faceName[value], lang) })),
          hint: any,
        },
        {
          key: 'views',
          label: l('窗外可见', '窓から見える景色', 'View of'),
          items: views.map((value) => ({ value, label: say(viewName[value], lang) })),
          hint: any,
        },
      ],
    },
    {
      id: 'nearby',
      title: l('周边与环境', '周辺と環境', 'Neighbourhood'),
      subtitle: l(
        '超市、公园、医院、远离噪声源',
        'お店・公園・病院・線路との距離',
        'Shops, parks, hospitals and quieter areas',
      ),
      fields: [],
      groups: [
        {
          key: 'near',
          label: l('附近有', '近くの施設', 'Nearby'),
          items: nears.map((value) => ({
            value,
            label: say(nearName[value], lang) + (distances[value] ? ' ≤' + distances[value] + 'm' : ''),
          })),
          hint: all,
        },
        {
          key: 'calm',
          label: l('远离噪声源', '線路や道路から離れる', 'Distance from noise'),
          items: calms.map((value) => ({
            value,
            label:
              (value === 'rail' ? l('铁路', '線路', 'Rail') : l('主干道', '幹線道路', 'Main road')) +
              ' ≥' +
              quiet[value] +
              'm',
          })),
          hint: all,
        },
      ],
    },
    {
      id: 'terms',
      title: l('租住条件与设备', '入居条件と設備', 'Eligibility & amenities'),
      subtitle: l(
        '留学生、海外审查、家具、卫浴',
        '留学生・海外審査・家具・水回り',
        'Students, screening, furniture and fittings',
      ),
      fields: [],
      groups: [
        tags(l('申请条件', '入居条件', 'Eligibility'), [
          'studentOk',
          'overseasScreening',
          'noGuarantor',
          'petsOk',
        ]),
        tags(l('室内与楼内', '室内・共用設備', 'Inside the building'), [
          'separateBath',
          'furnished',
          'autoLock',
          'elevator',
        ]),
        {
          key: 'extras',
          label: l('更多设备', 'その他の設備', 'More features'),
          items: (['aircon', 'balcony', 'bike'] as const).map((value) => ({
            value,
            label: say(extraName[value], lang),
          })),
          hint: all,
        },
      ],
    },
  ]
}
export function fieldLabel(key: NumberKey, v: number, lang: Lang) {
  const l = pick(lang)
  switch (key) {
    case 'monthly':
      return l('每月', '月額', 'Monthly') + ' ≤' + yen(v)
    case 'least':
      return l('每月', '月額', 'Monthly') + ' ≥' + yen(v)
    case 'initial':
      return l('入住', '初期', 'Move-in') + ' ≤' + yen(v)
    case 'walk':
      return l('步行', '徒歩', 'Walk') + ' ≤' + v + l('分', '分', ' min')
    case 'floor':
      return v + l('层及以上', '階以上', 'F+')
    case 'age':
      return l('楼龄', '築', 'Age') + ' ≤' + v + l('年', '年', 'y')
    case 'size':
      return '≥' + v + ' m²'
  }
}
export function sectionSummary(section: FilterSection, f: Preferences, lang: Lang) {
  const l = pick(lang),
    out: string[] = []
  if (section.id === 'travel') {
    if (f.text) out.push(f.text)
    for (const r of tripsOf(f))
      out.push(
        [
          r.target.name,
          r.commute ? r.commute + l('分', '分', ' min') : '',
          r.changes !== undefined ? changeLabel(r.changes, lang) : '',
        ]
          .filter(Boolean)
          .join(' '),
      )
  }
  for (const field of section.fields) {
    const v = f[field.key]
    if (v) out.push(fieldLabel(field.key, v, lang))
  }
  if (section.id === 'cost' && f.date) out.push(l('入住 ', '入居 ', 'Move by ') + f.date)
  for (const g of section.groups) {
    const values = selectedValues(f, g.key)
    if (!values.length) continue
    for (const o of g.items)
      if (values.includes(o.value)) {
        const prefix =
          g.key === 'views'
            ? l('看见', '眺望 ', 'View · ')
            : g.key === 'near'
              ? l('近', '近く ', 'Near ')
              : g.key === 'faces'
                ? l('朝', '', 'Facing ')
                : ''
        out.push(prefix + o.label)
      }
  }
  return out
}
export function filterSummary(sections: FilterSection[], f: Preferences, lang: Lang) {
  return sections.flatMap((s) => sectionSummary(s, f, lang))
}
export function fieldError(f: Preferences, lang: Lang) {
  const l = pick(lang)
  if (f.least && f.monthly && f.least > f.monthly)
    return l('月支出下限不能高于上限', '下限は上限以下にしてください', 'Monthly minimum exceeds the cap')
  if (f.date && f.date < jstDate())
    return l('入住日请选择今天或以后', '入居日は本日以降です', 'Choose today or later')
  return ''
}
export function tripLine(
  p: Property & { routes?: NonNullable<Property['trip']>[] },
  f: Preferences,
  lang: Lang,
) {
  const l = pick(lang)
  return tripsOf(f)
    .map(({ target }, i) => {
      const t = p.routes?.[i] ?? (i === 0 ? p.trip : i === 1 ? p.trip2 : undefined)
      if (!t) return ''
      const mode = t.rail
        ? t.rail.transfers
          ? l('换' + t.rail.transfers + '次', '乗換' + t.rail.transfers + '回', t.rail.transfers + '×')
          : changeLabel(0, lang)
        : l('步行', '徒歩', 'Walk')
      return target.name + ' ' + t.minutes + l('分', '分', ' min') + ' ' + mode
    })
    .filter(Boolean)
    .join(' · ')
}

export type TravelPanel = 'dest' | 'areas' | 'lines' | 'stops'
export function travelTabs(f: Preferences, lang: Lang) {
  const l = pick(lang)
  return [
    { key: 'dest', name: l('通勤', '通勤', 'Trips'), count: tripsOf(f).length },
    { key: 'areas', name: l('区域', 'エリア', 'Area'), count: f.areas?.length },
    { key: 'lines', name: l('沿线', '沿線', 'Lines'), count: f.lines?.length },
    {
      key: 'stops',
      name: l('车站', '駅', 'Stops'),
      count: (f.stops?.length ?? 0) + Number(!!f.tags?.includes('nearStation')),
    },
  ] as const
}
export function travelTab(f: Preferences): TravelPanel {
  return f.target
    ? 'dest'
    : f.areas?.length
      ? 'areas'
      : f.lines?.length
        ? 'lines'
        : f.stops?.length || f.tags?.includes('nearStation')
          ? 'stops'
          : 'dest'
}
export function inTravelTab(g: OptionBlock, tab: TravelPanel) {
  return g.key === tab || (tab === 'stops' && g.key === 'tags')
}
export function quickHighlights(sections: FilterSection[], lang: Lang) {
  const quick: Preferences[] = [
    { tags: ['noKeyMoney'] },
    { walk: 5 },
    { faces: ['S'] },
    { tags: ['overseasScreening'] },
  ]
  return quick.map((f) => ({ rule: f, label: filterSummary(sections, f, lang)[0]! }))
}
